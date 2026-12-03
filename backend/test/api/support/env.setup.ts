import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { config as loadDotenv } from 'dotenv';

// Runs before any app code: point the app at the dedicated _test database and refuse anything else
// (constitution §V). Cookies are not Secure because supertest talks plain HTTP.
loadDotenv({
  path: [
    resolve(import.meta.dirname, '../../../.env'),
    resolve(import.meta.dirname, '../../../../.env'),
  ],
  quiet: true,
});

const testUrl = process.env['DATABASE_URL_TEST'];
if (!testUrl || !new URL(testUrl).pathname.replace(/^\//, '').endsWith('_test')) {
  throw new Error(
    'API tests need DATABASE_URL_TEST pointing at a database whose name ends in _test',
  );
}
process.env['DATABASE_URL'] = testUrl;
process.env['NODE_ENV'] = 'test';
process.env['COOKIE_SECURE'] = 'false';
process.env['CLAMD_HOST'] = '';
// Uploaded test files go to a throwaway directory, never the developer's UPLOAD_DIR.
process.env['UPLOAD_DIR'] = mkdtempSync(join(tmpdir(), 'isupport-api-'));
