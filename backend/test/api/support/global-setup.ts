import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { config as loadDotenv } from 'dotenv';

/** Migrates the _test database once per run. */
export default function setup(): void {
  loadDotenv({
    path: [
      resolve(import.meta.dirname, '../../../.env'),
      resolve(import.meta.dirname, '../../../../.env'),
    ],
    quiet: true,
  });
  const url = process.env['DATABASE_URL_TEST'];
  if (!url || !new URL(url).pathname.endsWith('_test')) {
    throw new Error('Refusing to migrate: DATABASE_URL_TEST must name a _test database');
  }
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: resolve(import.meta.dirname, '../../..'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'ignore',
  });
}
