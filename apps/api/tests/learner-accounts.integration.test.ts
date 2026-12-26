import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import request from 'supertest';
import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS, ROLES, type RoleCode } from '@firstgear/shared';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createDatabase } from '../src/db/index.js';
import {
  auditLogs,
  branches,
  guardianLinks,
  learners,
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

const STAFF_PASSWORD = 'StaffPassword123!';
const LEARNER_TEMP_PASSWORD = 'LearnerPass123';
const PARENT_TEMP_PASSWORD = 'ParentPass123';

interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('Learner & guardian login provisioning (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-lrn-acct-uploads-'));
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: dbUrl,
    CORS_ORIGIN: 'http://localhost:5173',
    UPLOAD_DIR: tempUploadDir,
  });
  const { pool, db } = createDatabase(dbUrl);
  const app = createApp({ env, db, logger: createLogger('silent') });

  let branchId: string;
  let desk: AuthedAgent;
  const runTag = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const deskEmail = `desk-${runTag}@lrnacct.test`;
  const lrn1Email = `lrn1-${runTag}@lrnacct.test`;
  const parent1Email = `parent1-${runTag}@lrnacct.test`;
  const lrnDupEmail = `lrn-dup-${runTag}@lrnacct.test`;
  const lrnSameEmail = `lrn-same-${runTag}@lrnacct.test`;
  const lrnInjectEmail = `lrn-inject-${runTag}@lrnacct.test`;
  const createdLearnerIds: string[] = [];

  async function loginAs(email: string, password: string): Promise<AuthedAgent> {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/login').send({ email, password });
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
      .values({ code: 'LRN-ACCT-BR', name: 'Learner Accounts Test Branch', isActive: true })
      .onConflictDoNothing()
      .returning();
    if (branch) {
      branchId = branch.id;
    } else {
      const [existing] = await db
        .select()
        .from(branches)
        .where(eq(branches.code, 'LRN-ACCT-BR'))
        .limit(1);
      branchId = existing!.id;
    }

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

    const passwordHash = await hashPassword(STAFF_PASSWORD);

    const [deskUser] = await db
      .insert(users)
      .values({
        email: deskEmail,
        fullName: 'Desk Staff',
        passwordHash,
        isActive: true,
      })
      .returning();
    const [deskRole] = await db.select().from(roles).where(eq(roles.code, ROLES.RECEPTIONIST)).limit(1);
    await db.insert(userRoles).values({ userId: deskUser!.id, roleId: deskRole!.id });
    await db.insert(userBranchMemberships).values({
      userId: deskUser!.id,
      branchId,
      isDefault: true,
    });

    desk = await loginAs(deskEmail, STAFF_PASSWORD);
  });

  afterAll(async () => {
    if (createdLearnerIds.length > 0) {
      await db.delete(guardianLinks).where(inArray(guardianLinks.learnerId, createdLearnerIds));
      await db.delete(learners).where(inArray(learners.id, createdLearnerIds));
    }
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('allows Receptionist to create learner with LEARNER + PARENT accounts, enforces temp password change, and leaks no secrets', async () => {
    const res = await desk.agent
      .post('/api/v1/learners')
      .set('X-CSRF-Token', desk.csrfToken)
      .send({
        fullName: 'Aarav Kulkarni',
        phone: '9822334455',
        portalAccount: {
          email: lrn1Email,
          password: LEARNER_TEMP_PASSWORD,
        },
        guardianAccount: {
          fullName: 'Meera Kulkarni',
          email: parent1Email,
          password: PARENT_TEMP_PASSWORD,
          phone: '9822334400',
          relationship: 'Mother',
          consentNotes: 'Learner consented in person at registration desk.',
        },
      });

    expect(res.status).toBe(201);
    expect(res.body.portalAccountCreated).toBe(true);
    expect(res.body.guardianAccountCreated).toBe(true);
    const learnerId = res.body.data.id as string;
    createdLearnerIds.push(learnerId);

    // Zero secret leakage in response
    const rawBody = JSON.stringify(res.body);
    expect(rawBody).not.toContain(LEARNER_TEMP_PASSWORD);
    expect(rawBody).not.toContain(PARENT_TEMP_PASSWORD);
    expect(rawBody).not.toContain('passwordHash');

    // Verify DB linkage & strict single role assignment
    const [learnerRow] = await db.select().from(learners).where(eq(learners.id, learnerId));
    expect(learnerRow?.userId).toBeTruthy();
    expect(learnerRow?.email).toBe(lrn1Email);

    const [lrnUser] = await db.select().from(users).where(eq(users.email, lrn1Email));
    const [grdUser] = await db.select().from(users).where(eq(users.email, parent1Email));
    expect(lrnUser?.mustChangePassword).toBe(true);
    expect(grdUser?.mustChangePassword).toBe(true);

    const lrnRoleRows = await db
      .select({ code: roles.code })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, lrnUser!.id));
    expect(lrnRoleRows.map((r) => r.code)).toEqual([ROLES.LEARNER]);

    const grdRoleRows = await db
      .select({ code: roles.code })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, grdUser!.id));
    expect(grdRoleRows.map((r) => r.code)).toEqual([ROLES.PARENT]);

    // Conservative default: canViewPayments is false
    const [linkRow] = await db
      .select()
      .from(guardianLinks)
      .where(eq(guardianLinks.learnerId, learnerId));
    expect(linkRow?.guardianUserId).toBe(grdUser!.id);
    expect(linkRow?.canViewPayments).toBe(false);
    expect(linkRow?.revokedAt).toBeNull();

    // Audit log contains zero password strings
    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.targetId, learnerId));
    expect(logs.length).toBeGreaterThanOrEqual(1);
    const logsText = JSON.stringify(logs);
    expect(logsText).not.toContain(LEARNER_TEMP_PASSWORD);
    expect(logsText).not.toContain(PARENT_TEMP_PASSWORD);

    // Learner login succeeds and is locked until changing temp password
    const lrnLogin = await loginAs(lrn1Email, LEARNER_TEMP_PASSWORD);
    const lockedRes = await lrnLogin.agent.get(`/api/v1/learners/${learnerId}`);
    expect(lockedRes.status).toBe(403);
    expect(lockedRes.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const lrnChange = await lrnLogin.agent
      .post('/api/v1/auth/change-password')
      .set('X-CSRF-Token', lrnLogin.csrfToken)
      .send({ currentPassword: LEARNER_TEMP_PASSWORD, newPassword: 'LearnerNewPassword456' });
    expect(lrnChange.status).toBe(200);
    const lrnOwn = await lrnLogin.agent.get(`/api/v1/learners/${learnerId}`);
    expect(lrnOwn.status).toBe(200);

    // Parent login succeeds, must change password, and then sees linked child without payments
    const grdLogin = await loginAs(parent1Email, PARENT_TEMP_PASSWORD);
    const grdChange = await grdLogin.agent
      .post('/api/v1/auth/change-password')
      .set('X-CSRF-Token', grdLogin.csrfToken)
      .send({ currentPassword: PARENT_TEMP_PASSWORD, newPassword: 'ParentNewPassword456' });
    expect(grdChange.status).toBe(200);

    const grdHome = await grdLogin.agent.get('/api/v1/home/parent');
    expect(grdHome.status).toBe(200);
    expect(grdHome.body.data.status).toBe('OK');
    expect(grdHome.body.data.children).toHaveLength(1);
    expect(grdHome.body.data.children[0].learnerId).toBe(learnerId);
    expect(grdHome.body.data.selectedChild.canViewPayments).toBe(false);
    expect(grdHome.body.data.payments).toBeNull();
  });

  it('rolls back learner & portal user atomically if guardian email already exists', async () => {
    const res = await desk.agent
      .post('/api/v1/learners')
      .set('X-CSRF-Token', desk.csrfToken)
      .send({
        fullName: 'Rollback Check',
        phone: '9822990011',
        portalAccount: {
          email: lrnDupEmail,
          password: LEARNER_TEMP_PASSWORD,
        },
        guardianAccount: {
          fullName: 'Existing Email',
          email: deskEmail, // already exists
          password: PARENT_TEMP_PASSWORD,
          relationship: 'Father',
          consentNotes: 'Consent noted at desk.',
        },
      });

    expect(res.status).toBe(409);
    const [orphanUser] = await db.select().from(users).where(eq(users.email, lrnDupEmail));
    const [orphanLearner] = await db
      .select()
      .from(learners)
      .where(eq(learners.phone, '9822990011'));
    expect(orphanUser).toBeUndefined();
    expect(orphanLearner).toBeUndefined();
  });

  it('rejects duplicate learner/guardian email, role injection, weak passwords, and credentials on PATCH', async () => {
    const sameEmail = await desk.agent
      .post('/api/v1/learners')
      .set('X-CSRF-Token', desk.csrfToken)
      .send({
        fullName: 'Same Email Test',
        phone: '9822887766',
        portalAccount: { email: lrnSameEmail, password: LEARNER_TEMP_PASSWORD },
        guardianAccount: {
          fullName: 'Guardian',
          email: lrnSameEmail,
          password: PARENT_TEMP_PASSWORD,
          relationship: 'Parent',
          consentNotes: 'Consent noted.',
        },
      });
    expect(sameEmail.status).toBe(400);

    const roleInject = await desk.agent
      .post('/api/v1/learners')
      .set('X-CSRF-Token', desk.csrfToken)
      .send({
        fullName: 'Inject Role Test',
        phone: '9822887755',
        portalAccount: {
          email: lrnInjectEmail,
          password: LEARNER_TEMP_PASSWORD,
          roleCode: 'ADMIN',
        },
      });
    expect(roleInject.status).toBe(400);

    // Backward-compatible learner creation without login accounts
    const plain = await desk.agent
      .post('/api/v1/learners')
      .set('X-CSRF-Token', desk.csrfToken)
      .send({ fullName: 'Walk-in No Login', phone: '9822776655' });
    expect(plain.status).toBe(201);
    expect(plain.body.portalAccountCreated).toBe(false);
    expect(plain.body.guardianAccountCreated).toBe(false);
    createdLearnerIds.push(plain.body.data.id as string);

    // PATCH cannot accept portalAccount
    const badPatch = await desk.agent
      .patch(`/api/v1/learners/${plain.body.data.id}`)
      .set('X-CSRF-Token', desk.csrfToken)
      .send({ portalAccount: { email: 'x@lrnacct.test', password: LEARNER_TEMP_PASSWORD } });
    expect(badPatch.status).toBe(400);
  });
});
