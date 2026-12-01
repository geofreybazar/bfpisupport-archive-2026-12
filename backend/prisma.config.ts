import { resolve } from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { defineConfig } from 'prisma/config';

// .env lives at the repository root (quickstart §2).
loadDotenv({
  path: [resolve(import.meta.dirname, '.env'), resolve(import.meta.dirname, '../.env')],
  quiet: true,
});

export default defineConfig({
  schema: 'prisma/',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
