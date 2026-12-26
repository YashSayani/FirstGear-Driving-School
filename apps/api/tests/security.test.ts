import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  redactSummary,
  safeEqualHex,
  verifyPassword,
} from '../src/lib/security.js';
import { deriveCsrfToken } from '../src/modules/auth/auth.service.js';

describe('env validation', () => {
  const baseEnv = {
    NODE_ENV: 'development',
    DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/firstgear_dev',
    CORS_ORIGIN: 'http://localhost:5173',
  };

  it('loads valid configuration safely', () => {
    const env = loadEnv(baseEnv);
    expect(env.PORT).toBe(4000);
    expect(env.COOKIE_SECURE).toBe(false);
    expect(env.corsOrigins).toEqual(['http://localhost:5173']);
  });

  it('rejects wildcard CORS origin', () => {
    expect(() => loadEnv({ ...baseEnv, CORS_ORIGIN: '*' })).toThrow(/CORS_ORIGIN/);
  });

  it('enforces COOKIE_SECURE=true in production', () => {
    expect(() =>
      loadEnv({ ...baseEnv, NODE_ENV: 'production', COOKIE_SECURE: 'false' }),
    ).toThrow(/COOKIE_SECURE/);
  });
});

describe('security primitives', () => {
  it('hashes and verifies passwords using Argon2id', async () => {
    const password = 'CorrectHorseBattery99';
    const digest = await hashPassword(password);
    expect(digest.startsWith('$argon2id$')).toBe(true);
    expect(digest).not.toContain(password);
    expect(await verifyPassword(digest, password)).toBe(true);
    expect(await verifyPassword(digest, 'WrongPassword99')).toBe(false);
  });

  it('generates opaque tokens and stable SHA-256 hashes', () => {
    const token = generateOpaqueToken(32);
    expect(token.length).toBeGreaterThanOrEqual(40);
    const h1 = hashToken(token);
    const h2 = hashToken(token);
    expect(h1).toHaveLength(64);
    expect(safeEqualHex(h1, h2)).toBe(true);
    expect(safeEqualHex(h1, hashToken(`${token}x`))).toBe(false);
  });

  it('derives deterministic session-bound CSRF tokens', () => {
    const sessionA = generateOpaqueToken(32);
    const sessionB = generateOpaqueToken(32);
    expect(deriveCsrfToken(sessionA)).toBe(deriveCsrfToken(sessionA));
    expect(deriveCsrfToken(sessionA)).not.toBe(deriveCsrfToken(sessionB));
  });

  it('redacts sensitive fields from audit summaries', () => {
    const redacted = redactSummary({
      email: 'a@b.com',
      password: 'plaintextPassword',
      nested: { tokenHash: 'abc', fullName: 'Asha' },
    });
    expect(redacted).toEqual({
      email: 'a@b.com',
      password: '[REDACTED]',
      nested: { tokenHash: '[REDACTED]', fullName: 'Asha' },
    });
  });
});
