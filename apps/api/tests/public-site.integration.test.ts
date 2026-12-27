import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import request from 'supertest';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createDatabase } from '../src/db/index.js';
import { auditLogs, branches, courses, enquiries } from '../src/db/schema/index.js';
import { createLogger } from '../src/lib/logger.js';

function getTestDbUrl(): string {
  const repoRoot = resolve(process.cwd(), '../..');
  try {
    process.loadEnvFile(resolve(repoRoot, '.env'));
  } catch {
    process.loadEnvFile(resolve(process.cwd(), '.env'));
  }
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is required.');
  const u = new URL(base);
  u.pathname = '/firstgear_test';
  return u.toString();
}

describe('Public landing page API (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-public-site-uploads-'));
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: dbUrl,
    CORS_ORIGIN: 'http://localhost:5173',
    UPLOAD_DIR: tempUploadDir,
  });
  const { pool, db } = createDatabase(dbUrl);
  const app = createApp({ env, db, logger: createLogger('silent') });

  const runTag = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  let testBranchId: string | null = null;
  let createdCourseCode = `PUB-TEST-${runTag}`;
  const submittedPhones: string[] = [];

  beforeAll(async () => {
    const dbCheck = await db.execute(sql`SELECT current_database() AS db`);
    const activeDb = (dbCheck.rows[0] as { db?: string } | undefined)?.db ?? '';
    if (!activeDb.endsWith('_test')) {
      throw new Error(`Refusing to run test against non-test database: ${activeDb}`);
    }

    const [existingBranch] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.isActive, true))
      .limit(1);

    if (existingBranch) {
      testBranchId = existingBranch.id;
    } else {
      const [created] = await db
        .insert(branches)
        .values({ code: `PUB-BR-${runTag}`, name: 'FirstGear Test Branch', isActive: true })
        .returning({ id: branches.id });
      testBranchId = created!.id;
    }

    const [existingCourse] = await db
      .select({ code: courses.code })
      .from(courses)
      .where(eq(courses.branchId, testBranchId))
      .limit(1);

    if (existingCourse) {
      createdCourseCode = existingCourse.code;
    } else {
      await db.insert(courses).values({
        branchId: testBranchId,
        code: createdCourseCode,
        name: 'Car Learner',
        description: 'Structured car lessons.',
        vehicleCategory: 'CAR',
        basePricePaise: 750000,
        lessonDurationMinutes: 45,
        isActive: true,
      });
    }
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('GET /api/v1/public/site-info returns public-safe data without internal IDs or auth', async () => {
    const res = await request(app).get('/api/v1/public/site-info').expect(200);
    expect(res.body.data).toBeDefined();
    expect(typeof res.body.data.branchName).toBe('string');
    expect(res.body.data.operatingHours).toMatchObject({
      timezone: expect.any(String),
      start: expect.any(String),
      end: expect.any(String),
    });
    expect(Array.isArray(res.body.data.courses)).toBe(true);
    expect(res.body.data.courses.length).toBeGreaterThan(0);

    // Must not expose internal IDs, entitlements, or user records
    expect(res.body.data).not.toHaveProperty('id');
    expect(res.body.data).not.toHaveProperty('branchId');
    for (const c of res.body.data.courses as Array<Record<string, unknown>>) {
      expect(c).not.toHaveProperty('id');
      expect(c).not.toHaveProperty('branchId');
      expect(c).not.toHaveProperty('entitlements');
      expect(typeof c.code).toBe('string');
      expect(typeof c.name).toBe('string');
      expect(typeof c.basePricePaise).toBe('number');
    }
  });

  it('POST /api/v1/public/enquiries rejects invalid Indian mobile numbers and missing consent', async () => {
    const badPhone = await request(app)
      .post('/api/v1/public/enquiries')
      .send({
        fullName: 'Asha Kulkarni',
        phone: '12345',
        consentGiven: true,
      })
      .expect(400);
    expect(badPhone.body.error.code).toBe('VALIDATION_ERROR');

    const noConsent = await request(app)
      .post('/api/v1/public/enquiries')
      .send({
        fullName: 'Asha Kulkarni',
        phone: '9876543210',
        consentGiven: false,
      })
      .expect(400);
    expect(noConsent.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('POST /api/v1/public/enquiries stores WEB enquiry, audits it, and avoids duplicate phone oracle', async () => {
    const uniqueSuffix = String(Math.floor(10000 + Math.random() * 89999));
    const phone = `98765${uniqueSuffix}`;
    submittedPhones.push(phone);

    const first = await request(app)
      .post('/api/v1/public/enquiries')
      .send({
        fullName: `Public Visitor ${runTag}`,
        phone,
        email: `visitor-${runTag}@example.com`,
        interestedCourseCode: createdCourseCode,
        preferredContactTime: 'Morning 9-11 AM',
        message: 'Interested in weekend batch.',
        consentGiven: true,
        website: '',
      })
      .expect(201);

    expect(first.body.message).toBe(
      'Thank you! Your enquiry has been received. Our team will contact you shortly.',
    );

    const rows = await db.select().from(enquiries).where(eq(enquiries.phone, phone));
    expect(rows.length).toBe(1);
    expect(rows[0]!.source).toBe('WEB');
    expect(rows[0]!.status).toBe('NEW');
    expect(rows[0]!.notes).toContain('Contact consent recorded');

    const [audit] = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.targetId, rows[0]!.id))
      .limit(1);
    expect(audit?.action).toBe('enquiry.public_submitted');

    // Duplicate phone submission returns the exact same generic message (no enumeration leak)
    const second = await request(app)
      .post('/api/v1/public/enquiries')
      .send({
        fullName: `Second Visitor ${runTag}`,
        phone,
        consentGiven: true,
        website: '',
      })
      .expect(201);
    expect(second.body.message).toBe(first.body.message);
  });

  it('POST /api/v1/public/enquiries silently drops honeypot submissions without storing a lead', async () => {
    const botPhone = `91234${String(Math.floor(10000 + Math.random() * 89999))}`;
    const res = await request(app)
      .post('/api/v1/public/enquiries')
      .send({
        fullName: 'Spam Bot',
        phone: botPhone,
        consentGiven: true,
        website: 'https://spam.example.invalid',
      })
      .expect(202);

    expect(res.body.message).toBe(
      'Thank you! Your enquiry has been received. Our team will contact you shortly.',
    );

    const rows = await db.select().from(enquiries).where(eq(enquiries.phone, botPhone));
    expect(rows.length).toBe(0);
  });

  it('keeps protected staff enquiry routes requiring authentication', async () => {
    await request(app).get('/api/v1/enquiries').expect(401);
    await request(app)
      .post('/api/v1/enquiries')
      .send({ fullName: 'Unauth', phone: '9876543210' })
      .expect(401);
  });
});
