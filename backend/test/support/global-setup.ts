import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { testDatabaseUrl } from './test-database';

// Once per run: the real migrations, the same way the migrate container applies them.
export default function globalSetup(): void {
  const root = path.resolve(__dirname, '../..');
  const result = spawnSync(
    process.execPath,
    [path.join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
    { cwd: root, encoding: 'utf8', env: { ...process.env, DATABASE_URL: testDatabaseUrl() } },
  );

  if (result.status !== 0) {
    throw new Error(
      'The migrations could not be applied to the test database. Is it running ' +
        `(npm run test:db:up)?\n${result.stdout}\n${result.stderr}`,
    );
  }
}
