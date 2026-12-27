import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import request from 'supertest';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS, ROLES, type RoleCode } from '@firstgear/shared';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createDatabase } from '../src/db/index.js';
import {
  branches,
  permissions,
  rolePermissions,
  roles,
  userBranchMemberships,
  userRoles,
  users,
} from '../src/db/schema/index.js';
import { createLogger } from '../src/lib/logger.js';
import { hashPassword } from '../src/lib/security.js';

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

const TEST_PASSWORD = 'TheoryTestPassword123!';

interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('Instructor theory question authoring (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-theory-inst-uploads-'));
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
  let branchId: string;
  let instructor: AuthedAgent;
  let receptionist: AuthedAgent;
  let learner: AuthedAgent;
  let parent: AuthedAgent;

  async function loginAs(email: string): Promise<AuthedAgent> {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/login').send({ email, password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    return { agent, csrfToken: res.body.csrfToken as string };
  }

  beforeAll(async () => {
    const dbCheck = await db.execute(sql`SELECT current_database() AS db`);
    const activeDb = (dbCheck.rows[0] as { db?: string } | undefined)?.db ?? '';
    if (!activeDb.endsWith('_test')) {
      throw new Error(`Refusing to run test against non-test database: ${activeDb}`);
    }

    const [branch] = await db
      .insert(branches)
      .values({ code: `TH-BR-${runTag}`, name: 'Theory Test Branch', isActive: true })
      .returning();
    branchId = branch!.id;

    for (const code of Object.values(PERMISSIONS)) {
      await db.insert(permissions).values({ code, description: code }).onConflictDoNothing();
    }
    const permRows = await db.select().from(permissions);
    const permIdByCode = new Map(permRows.map((p) => [p.code, p.id]));
    for (const roleCode of Object.values(ROLES) as RoleCode[]) {
      await db.insert(roles).values({ code: roleCode, name: roleCode }).onConflictDoNothing();
      const [roleRow] = await db.select().from(roles).where(eq(roles.code, roleCode)).limit(1);
      if (!roleRow) continue;
      for (const permCode of DEFAULT_ROLE_PERMISSIONS[roleCode]) {
        const permId = permIdByCode.get(permCode);
        if (permId) {
          await db
            .insert(rolePermissions)
            .values({ roleId: roleRow.id, permissionId: permId })
            .onConflictDoNothing();
        }
      }
    }

    const passwordHash = await hashPassword(TEST_PASSWORD);
    async function mkUser(email: string, fullName: string, roleCode: RoleCode) {
      const [u] = await db
        .insert(users)
        .values({ email, fullName, passwordHash, isActive: true })
        .returning();
      const [r] = await db.select().from(roles).where(eq(roles.code, roleCode)).limit(1);
      await db.insert(userRoles).values({ userId: u!.id, roleId: r!.id });
      await db.insert(userBranchMemberships).values({ userId: u!.id, branchId, isDefault: true });
      return u!;
    }

    const instEmail = `inst-${runTag}@th.test`;
    const deskEmail = `desk-${runTag}@th.test`;
    const lrnEmail = `lrn-${runTag}@th.test`;
    const parEmail = `par-${runTag}@th.test`;

    await mkUser(instEmail, 'Theory Instructor', ROLES.INSTRUCTOR);
    await mkUser(deskEmail, 'Theory Receptionist', ROLES.RECEPTIONIST);
    await mkUser(lrnEmail, 'Theory Learner', ROLES.LEARNER);
    await mkUser(parEmail, 'Theory Parent', ROLES.PARENT);

    instructor = await loginAs(instEmail);
    receptionist = await loginAs(deskEmail);
    learner = await loginAs(lrnEmail);
    parent = await loginAs(parEmail);
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('allows Instructor to add theory questions visible to learners without exposing answer keys or granting COURSE_MANAGE', async () => {
    const createRes = await instructor.agent
      .post('/api/v1/theory/questions')
      .set('X-CSRF-Token', instructor.csrfToken)
      .send({
        category: 'TRAFFIC_RULES',
        prompt: 'What must you do at a flashing red traffic signal?',
        options: ['Speed up', 'Come to a complete stop and proceed when safe', 'Honk and drive'],
        correctOptionIndex: 1,
        explanation: 'A flashing red signal requires a full stop before proceeding safely.',
      });
    expect(createRes.status).toBe(201);
    const questionId = createRes.body.data.id as string;

    // Instructor sees answer key
    const instList = await instructor.agent.get('/api/v1/theory/questions');
    expect(instList.status).toBe(200);
    const instQ = instList.body.data.find((q: { id: string }) => q.id === questionId);
    expect(instQ?.correctOptionIndex).toBe(1);

    // Learner sees the new question in practice quiz WITHOUT answer key
    const lrnList = await learner.agent.get('/api/v1/theory/questions');
    expect(lrnList.status).toBe(200);
    const lrnQ = lrnList.body.data.find((q: { id: string }) => q.id === questionId);
    expect(lrnQ).toBeTruthy();
    expect(lrnQ.correctOptionIndex).toBeUndefined();
    expect(lrnQ.explanation).toBeUndefined();

    // Instructor still CANNOT edit/deactivate existing questions (Admin COURSE_MANAGE only)
    const instPatch = await instructor.agent
      .patch(`/api/v1/theory/questions/${questionId}`)
      .set('X-CSRF-Token', instructor.csrfToken)
      .send({ isActive: false });
    expect(instPatch.status).toBe(403);

    // Learner and Parent CANNOT create theory questions
    const lrnCreate = await learner.agent
      .post('/api/v1/theory/questions')
      .set('X-CSRF-Token', learner.csrfToken)
      .send({
        category: 'ROAD_SIGNS',
        prompt: 'Fake learner question?',
        options: ['A', 'B'],
        correctOptionIndex: 0,
      });
    expect(lrnCreate.status).toBe(403);

    const parCreate = await parent.agent
      .post('/api/v1/theory/questions')
      .set('X-CSRF-Token', parent.csrfToken)
      .send({
        category: 'ROAD_SIGNS',
        prompt: 'Fake parent question?',
        options: ['A', 'B'],
        correctOptionIndex: 0,
      });
    expect(parCreate.status).toBe(403);

    // Receptionist is denied all Theory endpoints (keeps COURSE_READ for enrolments/invoices)
    expect((await receptionist.agent.get('/api/v1/theory/questions')).status).toBe(403);
    expect((await receptionist.agent.get('/api/v1/theory/attempts')).status).toBe(403);
    expect(
      (
        await receptionist.agent
          .post('/api/v1/theory/attempts')
          .set('X-CSRF-Token', receptionist.csrfToken)
          .send({ answers: [{ questionId, selectedOptionIndex: 1 }] })
      ).status,
    ).toBe(403);
  });
});
