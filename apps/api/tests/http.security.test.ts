import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@firstgear/shared';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/lib/logger.js';
import type { DbClient } from '../src/db/index.js';

const testEnv = loadEnv({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgresql://postgres:placeholder@localhost:5432/firstgear_test',
  CORS_ORIGIN: 'http://localhost:5173',
});

// Minimal mock DB client for tests that never hit SQL (unauthenticated & validation boundaries)
const unusedDb = {} as DbClient;

describe('API HTTP security baseline', () => {
  const app = createApp({
    env: testEnv,
    db: unusedDb,
    logger: createLogger('silent'),
    healthCheck: async () => true,
  });

  it('returns ok on /api/v1/health with security headers and requestId', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected' });
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('returns non-erroring unauthenticated state on /api/v1/auth/session with no-store', async () => {
    const res = await request(app).get('/api/v1/auth/session');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({ authenticated: false, session: null });
  });

  it('denies unauthenticated access to protected endpoints', async () => {
    const endpoints = [
      { method: 'get' as const, path: '/api/v1/auth/me' },
      { method: 'get' as const, path: '/api/v1/users' },
      { method: 'get' as const, path: '/api/v1/audit-logs' },
      { method: 'get' as const, path: '/api/v1/branches' },
      { method: 'post' as const, path: '/api/v1/users' },
    ];

    for (const ep of endpoints) {
      const res = await request(app)[ep.method](ep.path);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe(ERROR_CODES.UNAUTHENTICATED);
      expect(res.body.error.requestId).toBeTruthy();
    }
  });

  it('validates login input strictly and rejects unknown fields', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'not-an-email',
      password: '',
      role: 'ADMIN',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(res.body.error.fieldErrors).toBeTruthy();
  });

  it('returns standard 404 envelope for unknown routes without leaking internals', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe(ERROR_CODES.NOT_FOUND);
    expect(JSON.stringify(res.body)).not.toMatch(/stack|express|node_modules/i);
  });

  it('does not echo disallowed CORS origins', async () => {
    const res = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example.com');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows configured CORS origin with credentials', async () => {
    const res = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('rejects malformed JSON safely with 400 envelope', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });
});
