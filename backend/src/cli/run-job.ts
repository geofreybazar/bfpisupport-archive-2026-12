import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { JobRunner, parseNow } from '../modules/jobs/job-runner.js';

// Usage: npm run jobs:run -- <job> [--now=+8d]   (quickstart V7)
async function main(): Promise<void> {
  const [name, ...flags] = process.argv.slice(2);
  const now = parseNow(flags.find((f) => f.startsWith('--now='))?.slice('--now='.length));
  process.env['JOBS_DISABLED'] = '1';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const runner = app.get(JobRunner);
    if (!name)
      throw new Error(`Name a job: ${runner.names().join(', ') || '(none registered yet)'}`);
    const ran = await runner.run(name, now);
    process.stdout.write(
      ran ? `ran ${name} at ${now.toISOString()}\n` : `${name} is running elsewhere; skipped\n`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
