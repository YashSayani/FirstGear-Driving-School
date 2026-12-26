import { eq } from 'drizzle-orm';
import { ROLES } from '@firstgear/shared';
import { loadEnv } from '../config/env.js';
import { hashPassword } from '../lib/security.js';
import { createDatabase } from './index.js';
import {
  branches,
  guardianLinks,
  learners,
  roles,
  userBranchMemberships,
  userRoles,
  users,
} from './schema/index.js';

/**
 * Standalone non-production seed script creating linked Learner & Parent test accounts (AUTH-01).
 * Reads SEED_TEST_PASSWORD from environment — never stores hardcoded secrets in source control.
 */
async function seedTestAccounts() {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed test learner/parent accounts in production.');
  }
  const password = process.env.SEED_TEST_PASSWORD;
  if (!password || password.length < 10) {
    throw new Error('Set SEED_TEST_PASSWORD (min 10 chars) in your environment before running.');
  }

  const { pool, db } = createDatabase(env.DATABASE_URL);
  try {
    await db.transaction(async (tx) => {
      const [branch] = await tx
        .select()
        .from(branches)
        .where(eq(branches.code, env.SEED_BRANCH_CODE))
        .limit(1);
      if (!branch) throw new Error('Main branch not found. Run npm run db:seed first.');

      const roleRows = await tx.select().from(roles);
      const roleId = (code: string) => roleRows.find((r) => r.code === code)?.id;
      const learnerRoleId = roleId(ROLES.LEARNER);
      const parentRoleId = roleId(ROLES.PARENT);
      if (!learnerRoleId || !parentRoleId) {
        throw new Error('Roles not seeded. Run npm run db:seed first.');
      }

      const pwHash = await hashPassword(password);

      async function ensureUser(email: string, fullName: string, rId: string) {
        const [existing] = await tx.select().from(users).where(eq(users.email, email)).limit(1);
        if (existing) return existing;
        const [created] = await tx
          .insert(users)
          .values({ email, fullName, passwordHash: pwHash, isActive: true })
          .returning();
        await tx.insert(userRoles).values({ userId: created!.id, roleId: rId }).onConflictDoNothing();
        await tx
          .insert(userBranchMemberships)
          .values({ userId: created!.id, branchId: branch!.id, isDefault: true })
          .onConflictDoNothing();
        return created!;
      }

      const learnerUser = await ensureUser('learner.demo@firstgear.local', 'Demo Learner', learnerRoleId);
      const parentUser = await ensureUser('parent.demo@firstgear.local', 'Demo Parent', parentRoleId);

      const [existingLearner] = await tx
        .select()
        .from(learners)
        .where(eq(learners.userId, learnerUser.id))
        .limit(1);

      const learnerRecord =
        existingLearner ??
        (
          await tx
            .insert(learners)
            .values({
              branchId: branch.id,
              userId: learnerUser.id,
              learnerCode: 'FG-DEMO-LRN',
              fullName: 'Demo Learner',
              phone: '9000009999',
              email: learnerUser.email,
              isActive: true,
            })
            .returning()
        )[0]!;

      const [existingLink] = await tx
        .select()
        .from(guardianLinks)
        .where(eq(guardianLinks.guardianUserId, parentUser.id))
        .limit(1);

      if (!existingLink) {
        await tx.insert(guardianLinks).values({
          branchId: branch.id,
          learnerId: learnerRecord.id,
          guardianUserId: parentUser.id,
          relationship: 'Parent',
          canViewSchedule: true,
          canViewProgress: true,
          canViewPayments: false,
          consentNotes: 'Demo test consent (read-only, payments hidden by default)',
        });
      }

      console.log('Seeded linked test accounts: learner.demo@firstgear.local & parent.demo@firstgear.local');
    });
  } finally {
    await pool.end();
  }
}

seedTestAccounts().catch((err) => {
  console.error('Test account seed failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
