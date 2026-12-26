import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { z } from 'zod';

// Load root .env if present (never overrides already-set process env vars)
loadDotenv({ path: resolve(process.cwd(), '.env') });
loadDotenv({ path: resolve(process.cwd(), '../../.env') });

const booleanString = z
  .enum(['true', 'false'])
  .transform((val) => val === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required.')
    .refine((val) => val.startsWith('postgres://') || val.startsWith('postgresql://'), {
      message: 'DATABASE_URL must be a valid PostgreSQL connection string.',
    }),
  CORS_ORIGIN: z
    .string()
    .min(1)
    .default('http://localhost:5173')
    .refine((val) => !val.split(',').map((o) => o.trim()).includes('*'), {
      message: 'CORS_ORIGIN must not contain wildcard "*" when credentials are enabled.',
    }),
  SESSION_COOKIE_NAME: z
    .string()
    .regex(/^[A-Za-z0-9_-]{3,40}$/)
    .default('fg_session'),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(12),
  COOKIE_SECURE: booleanString.optional(),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  API_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
  API_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
  SEED_BRANCH_CODE: z.string().trim().min(2).max(40).default('PUNE-MAIN'),
  SEED_BRANCH_NAME: z.string().trim().min(2).max(120).default('FirstGear Pune Main'),
  SEED_ADMIN_EMAIL: z.string().trim().optional(),
  SEED_ADMIN_NAME: z.string().trim().optional(),
  SEED_ADMIN_PASSWORD: z.string().optional(),
  UPLOAD_DIR: z.string().trim().min(1).default('./uploads'),
});

export type AppEnv = Omit<z.infer<typeof envSchema>, 'COOKIE_SECURE'> & {
  COOKIE_SECURE: boolean;
  corsOrigins: string[];
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    // Log variable names and validation issues ONLY — never log env values.
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const data = parsed.data;
  const isProdLike = data.NODE_ENV === 'production' || data.NODE_ENV === 'staging';
  const cookieSecure = data.COOKIE_SECURE ?? isProdLike;

  if (isProdLike && !cookieSecure) {
    throw new Error('COOKIE_SECURE must be true in staging and production environments.');
  }

  return {
    ...data,
    COOKIE_SECURE: cookieSecure,
    corsOrigins: data.CORS_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}
