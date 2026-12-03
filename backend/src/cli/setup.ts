import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { AppModule } from '../app.module.js';
import { createFirstAdmin } from './first-admin.js';

// Usage (once, on a new production database; docs/ops/runbook.md):
//   npm run setup -w backend -- --email juan.cruz@bfp.gov.ph --first Juan --last "Dela Cruz" --rank "FO3, ICT"
const input = z.strictObject({
  email: z.email().max(254),
  first: z.string().trim().min(1).max(100),
  last: z.string().trim().min(1).max(100),
  rank: z.string().trim().min(1).max(100),
});

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      first: { type: 'string' },
      last: { type: 'string' },
      rank: { type: 'string' },
    },
  });
  const parsed = input.safeParse(values);
  if (!parsed.success)
    throw new Error('Give --email, --first, --last and --rank (see docs/ops/runbook.md).');
  process.env['JOBS_DISABLED'] = '1';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const { link } = await createFirstAdmin(app, {
      email: parsed.data.email,
      firstName: parsed.data.first,
      lastName: parsed.data.last,
      rankOrPosition: parsed.data.rank,
    });
    process.stdout.write(
      `Administrator created. A password-set email is queued; it is sent once the app runs.\n` +
        `If email is not working yet, give them this link (valid 72 hours, single use):\n${link}\n`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
