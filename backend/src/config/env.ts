import { resolve } from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

const secret = z.string().min(32, 'must be at least 32 characters');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    APP_ORIGIN: z.url(),
    DATABASE_URL: z.string().startsWith('postgresql://'),
    DATABASE_URL_TEST: z.string().startsWith('postgresql://').optional(),
    JWT_SECRET: secret,
    REFRESH_SECRET: secret,
    MFA_ENCRYPTION_KEY: z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes, base64-encoded'),
    COOKIE_SECURE: z.stringbool().default(true),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(25),
    SMTP_FROM: z.string().default('iSUPPORT <no-reply@isupport.local>'),
    UPLOAD_DIR: z.string().min(1),
    CLAMD_HOST: z.string().optional(),
    CLAMD_PORT: z.coerce.number().int().positive().default(3310),
  })
  // Production fail-fast rules (constitution §II, quickstart §2).
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    if (!env.CLAMD_HOST) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLAMD_HOST'],
        message: 'a malware scanner is required in production',
      });
    }
    if (!env.COOKIE_SECURE) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'cookies must be Secure in production',
      });
    }
    if (databaseName(env.DATABASE_URL).endsWith('_test')) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'production must not use a _test database',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function databaseName(url: string): string {
  return new URL(url).pathname.replace(/^\//, '');
}

/** Validates an environment object. Throws with variable names only, never values (no secrets in logs). */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${problems}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Loads `.env` from the workspace or the repository root, then validates once. */
export function env(): Env {
  if (!cached) {
    loadDotenv({
      path: [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../.env')],
      quiet: true,
    });
    cached = parseEnv(process.env);
  }
  return cached;
}
