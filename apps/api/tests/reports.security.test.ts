import { describe, expect, it } from 'vitest';
import request from 'supertest';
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

describe('Reports API security gates', () => {
  const app = createApp({
    env: testEnv,
    db: {} as DbClient,
    logger: createLogger('silent'),
  });

  it('denies unauthenticated access to /reports/overview and /reports/export', async () => {
    const overview = await request(app).get('/api/v1/reports/overview');
    expect(overview.status).toBe(401);

    const exp = await request(app).get('/api/v1/reports/export?type=payments');
    expect(exp.status).toBe(401);
  });

  it('fails closed on unconfigured payment gateway webhook endpoint', async () => {
    const res = await request(app)
      .post('/api/v1/webhooks/payments/razorpay')
      .send({ event: 'payment.captured' });
    expect(res.status).toBe(503);
  });
});
