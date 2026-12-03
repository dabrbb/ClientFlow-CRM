import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Guards over the seed's source code, in the style of logged-routes.spec.ts: they fail when
// someone later adds something the seed must never do. They read the files, no database.

const SEED_DIR = __dirname;

const sourceFiles = readdirSync(SEED_DIR).filter(
  (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'),
);

function code(file: string): string {
  return readFileSync(join(SEED_DIR, file), 'utf8');
}

describe('seed source files', () => {
  it('finds the seven seed files (so this guard cannot pass on an empty list)', () => {
    expect(sourceFiles.sort()).toEqual([
      'seed-admin.ts',
      'seed-config.ts',
      'seed-demo-plan.ts',
      'seed-demo.ts',
      'seed-logging.ts',
      'seed-runner.ts',
      'seed.ts',
    ]);
  });

  it.each([
    ['deleteMany', /deleteMany/],
    ['a delete call', /\.delete\(/],
    ['an update call', /\.update\(|\.updateMany\(/],
    ['an upsert call', /\.upsert\(/],
    ['TRUNCATE', /truncate/i],
    ['raw SQL', /\$executeRaw|\$queryRaw|\$transaction/],
    ['a database reset', /migrate\s+reset|db\s+push/i],
    ['the activity log', /activityLog/i],
  ])('never uses %s', (_label, pattern) => {
    for (const file of sourceFiles) {
      expect({ file, hit: pattern.test(code(file)) }).toEqual({ file, hit: false });
    }
  });

  it('contains no hardcoded password, secret or credential URL', () => {
    for (const file of sourceFiles) {
      const text = code(file);

      expect({
        file,
        literal: /(password|secret|token)\s*[:=]\s*['"`][^'"`$]{3,}/i.test(text),
      }).toEqual({
        file,
        literal: false,
      });
      expect({ file, url: /postgres(ql)?:\/\/[^\s'"`]*:[^\s'"`@]+@/.test(text) }).toEqual({
        file,
        url: false,
      });
    }
  });

  it('only seed.ts has side effects: no other file starts the seed on import', () => {
    for (const file of sourceFiles.filter((name) => name !== 'seed.ts')) {
      expect({ file, runs: /^runSeed\(/m.test(code(file)) }).toEqual({ file, runs: false });
    }
  });

  it('the Prisma client is only ever created in the entry point', () => {
    for (const file of sourceFiles.filter((name) => name !== 'seed.ts')) {
      expect({ file, creates: /new PrismaClient\(/.test(code(file)) }).toEqual({
        file,
        creates: false,
      });
    }
  });
});

describe('the demo data files', () => {
  const demoFiles = sourceFiles.filter((file) => file.startsWith('seed-demo'));

  it('are found (the guard below cannot pass on an empty list)', () => {
    expect(demoFiles.sort()).toEqual(['seed-demo-plan.ts', 'seed-demo.ts']);
  });

  it('never write to the user table: users are only read', () => {
    for (const file of demoFiles) {
      expect({
        file,
        writes:
          /\buser\s*\.\s*(create|createMany|update|updateMany|upsert|delete|deleteMany)\b/.test(
            code(file),
          ),
      }).toEqual({ file, writes: false });
    }
  });

  it('never write through any other model than client and task', () => {
    for (const file of demoFiles) {
      const models = [...code(file).matchAll(/\bprisma\s*\.\s*(\w+)\s*\./g)].map(
        (match) => match[1],
      );

      for (const model of models) {
        expect({ file, model, allowed: ['user', 'client', 'task'].includes(model) }).toEqual({
          file,
          model,
          allowed: true,
        });
      }
    }
  });

  it('repeat the production check at the top of seedDemo, before anything is read or written', () => {
    const text = code('seed-demo.ts');
    const body = text.slice(text.indexOf('export async function seedDemo('));
    const check = body.indexOf('isProductionEnv(options.nodeEnv)');
    const firstUse = body.search(/findAdminId\(|prisma\./);

    expect(check).toBeGreaterThan(-1);
    expect(firstUse).toBeGreaterThan(-1);
    expect(check).toBeLessThan(firstUse);
  });

  it('are started by the runner only when SEED_DEMO is on, with the real NODE_ENV', () => {
    const runner = code('seed-runner.ts');

    expect(runner).toMatch(/if \(config\.demo\) \{[\s\S]*seedDemo\(connection\.prisma,/);
    expect(runner).toMatch(/nodeEnv: env\.NODE_ENV/);
  });
});
