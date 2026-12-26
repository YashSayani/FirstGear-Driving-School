import { and, eq } from 'drizzle-orm';
import {
  DEFAULT_ROLE_PERMISSIONS,
  emailSchema,
  passwordPolicySchema,
  PERMISSIONS,
  ROLE_DISPLAY_NAMES,
  ROLES,
  type RoleCode,
} from '@firstgear/shared';
import { loadEnv } from '../config/env.js';
import { hashPassword } from '../lib/security.js';
import { createDatabase } from './index.js';
import {
  branches,
  courseEntitlements,
  courses,
  permissions,
  rolePermissions,
  roles,
  schoolSettings,
  userBranchMemberships,
  userRoles,
  users,
} from './schema/index.js';

const PENDING_POLICY_DEFAULTS: Array<{ key: string; value: Record<string, unknown> }> = [
  { key: 'operating_hours', value: { start: '06:00', end: '20:00', timezone: 'Asia/Kolkata' } },
  { key: 'cancellation_threshold_hours', value: { hours: 3, confirmedByOwner: false } },
  { key: 'trial_lesson_policy', value: { pricingMode: 'POLICY_PENDING' } },
  { key: 'no_show_policy', value: { consumeSession: null, status: 'POLICY_PENDING' } },
  { key: 'disrupted_lesson_policy', value: { mode: 'MANUAL_REVIEW', status: 'POLICY_PENDING' } },
  { key: 'extra_lesson_price_paise', value: { amountPaise: null, status: 'POLICY_PENDING' } },
  { key: 'gst_configuration', value: { enabled: false, rateBps: null, status: 'POLICY_PENDING' } },
  { key: 'booking_with_unpaid_balance', value: { allowed: null, status: 'POLICY_PENDING' } },
];

async function seed() {
  const env = loadEnv();
  const { pool, db } = createDatabase(env.DATABASE_URL);

  try {
    await db.transaction(async (tx) => {
      // 1. Ensure initial branch exists
      await tx
        .insert(branches)
        .values({
          code: env.SEED_BRANCH_CODE,
          name: env.SEED_BRANCH_NAME,
          timezone: env.APP_TIMEZONE,
          isActive: true,
        })
        .onConflictDoNothing({ target: branches.code });

      const [mainBranch] = await tx
        .select()
        .from(branches)
        .where(eq(branches.code, env.SEED_BRANCH_CODE))
        .limit(1);

      if (!mainBranch) {
        throw new Error('Failed to resolve seeded main branch.');
      }

      // 2. Seed permissions
      const allPermissionCodes = Object.values(PERMISSIONS);
      for (const code of allPermissionCodes) {
        await tx
          .insert(permissions)
          .values({ code, description: `Permission: ${code}` })
          .onConflictDoNothing({ target: permissions.code });
      }

      const permissionRows = await tx.select().from(permissions);
      const permIdByCode = new Map(permissionRows.map((p) => [p.code, p.id]));

      // 3. Seed roles and default conservative role-permission mappings
      const roleCodes = Object.values(ROLES) as RoleCode[];
      for (const roleCode of roleCodes) {
        await tx
          .insert(roles)
          .values({
            code: roleCode,
            name: ROLE_DISPLAY_NAMES[roleCode],
          })
          .onConflictDoNothing({ target: roles.code });

        const [roleRow] = await tx
          .select()
          .from(roles)
          .where(eq(roles.code, roleCode))
          .limit(1);
        if (!roleRow) continue;

        for (const permCode of DEFAULT_ROLE_PERMISSIONS[roleCode]) {
          const permId = permIdByCode.get(permCode);
          if (!permId) continue;
          await tx
            .insert(rolePermissions)
            .values({ roleId: roleRow.id, permissionId: permId })
            .onConflictDoNothing();
        }
      }

      // 4. Seed configurable pending policy placeholders (OD-01..OD-15)
      for (const setting of PENDING_POLICY_DEFAULTS) {
        await tx
          .insert(schoolSettings)
          .values({
            branchId: mainBranch.id,
            key: setting.key,
            value: setting.value,
            status: 'PENDING_POLICY',
          })
          .onConflictDoNothing({
            target: [schoolSettings.branchId, schoolSettings.key],
          });
      }

      // 4b. Seed initial PRD §5 course catalogue (configurable; prices in integer paise)
      const initialCourses: Array<{
        code: string;
        name: string;
        description: string;
        vehicleCategory: 'TWO_WHEELER' | 'CAR';
        basePricePaise: number;
        lessonDurationMinutes: number;
        entitlements: Array<{
          entitlementType: 'PRACTICAL' | 'THEORY' | 'SIMULATOR' | 'LICENCE_ASSISTANCE';
          quantity: number;
        }>;
      }> = [
        {
          code: 'TWO-WHEELER',
          name: 'Two-Wheeler',
          description: '10 scooter riding lessons of 30 minutes and a road-signs class.',
          vehicleCategory: 'TWO_WHEELER',
          basePricePaise: 350000,
          lessonDurationMinutes: 30,
          entitlements: [
            { entitlementType: 'PRACTICAL', quantity: 10 },
            { entitlementType: 'THEORY', quantity: 1 },
          ],
        },
        {
          code: 'CAR-LEARNER',
          name: 'Car Learner',
          description:
            '20 dual-control car lessons (45 min), home pick-up, theory classes, and 4 simulator sessions.',
          vehicleCategory: 'CAR',
          basePricePaise: 750000,
          lessonDurationMinutes: 45,
          entitlements: [
            { entitlementType: 'PRACTICAL', quantity: 20 },
            { entitlementType: 'THEORY', quantity: 1 },
            { entitlementType: 'SIMULATOR', quantity: 4 },
          ],
        },
        {
          code: 'CAR-LICENCE',
          name: 'Car + Licence',
          description:
            'Everything in Car Learner plus licence form help, RTO test booking, and school car on test day.',
          vehicleCategory: 'CAR',
          basePricePaise: 1050000,
          lessonDurationMinutes: 45,
          entitlements: [
            { entitlementType: 'PRACTICAL', quantity: 20 },
            { entitlementType: 'THEORY', quantity: 1 },
            { entitlementType: 'SIMULATOR', quantity: 4 },
            { entitlementType: 'LICENCE_ASSISTANCE', quantity: 1 },
          ],
        },
        {
          code: 'REFRESHER',
          name: 'Refresher',
          description: 'One-hour lesson for an existing licence holder (per lesson).',
          vehicleCategory: 'CAR',
          basePricePaise: 70000,
          lessonDurationMinutes: 60,
          entitlements: [{ entitlementType: 'PRACTICAL', quantity: 1 }],
        },
      ];

      for (const courseDef of initialCourses) {
        await tx
          .insert(courses)
          .values({
            branchId: mainBranch.id,
            code: courseDef.code,
            name: courseDef.name,
            description: courseDef.description,
            vehicleCategory: courseDef.vehicleCategory,
            basePricePaise: courseDef.basePricePaise,
            lessonDurationMinutes: courseDef.lessonDurationMinutes,
            isActive: true,
          })
          .onConflictDoNothing({
            target: [courses.branchId, courses.code],
          });

        const [courseRow] = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(and(eq(courses.branchId, mainBranch.id), eq(courses.code, courseDef.code)))
          .limit(1);
        if (!courseRow) continue;

        for (const ent of courseDef.entitlements) {
          await tx
            .insert(courseEntitlements)
            .values({
              courseId: courseRow.id,
              entitlementType: ent.entitlementType,
              quantity: ent.quantity,
            })
            .onConflictDoNothing({
              target: [courseEntitlements.courseId, courseEntitlements.entitlementType],
            });
        }
      }

      // 5. Optional bootstrap admin user strictly from environment variables
      if (env.SEED_ADMIN_EMAIL && env.SEED_ADMIN_PASSWORD && env.SEED_ADMIN_NAME) {
        const email = emailSchema.parse(env.SEED_ADMIN_EMAIL);
        passwordPolicySchema.parse(env.SEED_ADMIN_PASSWORD);

        const [existingAdmin] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, email))
          .limit(1);

        if (!existingAdmin) {
          const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);
          const [createdAdmin] = await tx
            .insert(users)
            .values({
              email,
              fullName: env.SEED_ADMIN_NAME,
              passwordHash,
              isActive: true,
            })
            .returning({ id: users.id });

          const [adminRole] = await tx
            .select({ id: roles.id })
            .from(roles)
            .where(eq(roles.code, ROLES.ADMIN))
            .limit(1);

          if (createdAdmin && adminRole) {
            await tx
              .insert(userRoles)
              .values({ userId: createdAdmin.id, roleId: adminRole.id })
              .onConflictDoNothing();
            await tx
              .insert(userBranchMemberships)
              .values({ userId: createdAdmin.id, branchId: mainBranch.id, isDefault: true })
              .onConflictDoNothing();
          }
          console.log(`Bootstrap admin account created for ${email}.`);
        } else {
          console.log(`Bootstrap admin account already exists for ${email}; skipped.`);
        }
      } else {
        console.log(
          'SEED_ADMIN_EMAIL / SEED_ADMIN_NAME / SEED_ADMIN_PASSWORD not all set; skipping admin bootstrap.',
        );
      }
    });

    console.log('Seed completed successfully.');
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
