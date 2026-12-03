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
  it('finds the five seed files (so this guard cannot pass on an empty list)', () => {
    expect(sourceFiles.sort()).toEqual([
      'seed-admin.ts',
      'seed-config.ts',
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
