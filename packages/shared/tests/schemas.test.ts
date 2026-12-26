import { describe, expect, it } from 'vitest';
import {
  createStaffSchema,
  DEFAULT_ROLE_PERMISSIONS,
  listUsersQuerySchema,
  loginSchema,
  passwordPolicySchema,
  PERMISSIONS,
  ROLES,
  updateStaffSchema,
} from '../src/index.js';

describe('shared validation schemas', () => {
  it('normalizes login email and rejects unknown fields', () => {
    const parsed = loginSchema.safeParse({
      email: '  Admin@FirstGear.IN ',
      password: 'Password123',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('admin@firstgear.in');
    }

    const strictFail = loginSchema.safeParse({
      email: 'admin@firstgear.in',
      password: 'Password123',
      role: 'ADMIN',
    });
    expect(strictFail.success).toBe(false);
  });

  it('enforces password policy', () => {
    expect(passwordPolicySchema.safeParse('short1').success).toBe(false);
    expect(passwordPolicySchema.safeParse('onlyletterslong').success).toBe(false);
    expect(passwordPolicySchema.safeParse('12345678901').success).toBe(false);
    expect(passwordPolicySchema.safeParse('ValidPass123').success).toBe(true);
  });

  it('rejects mass assignment fields on updateStaffSchema', () => {
    const result = updateStaffSchema.safeParse({
      fullName: 'Asha Patil',
      isActive: false,
    });
    expect(result.success).toBe(false);
  });

  it('rejects non-staff roles on createStaffSchema', () => {
    const result = createStaffSchema.safeParse({
      email: 'x@example.com',
      fullName: 'Test User',
      password: 'StrongPassword1',
      roleCode: ROLES.LEARNER,
      branchIds: ['550e8400-e29b-41d4-a716-446655440000'],
    });
    expect(result.success).toBe(false);
  });

  it('bounds pagination pageSize to 100', () => {
    expect(listUsersQuerySchema.safeParse({ pageSize: '500' }).success).toBe(false);
    const ok = listUsersQuerySchema.parse({});
    expect(ok.page).toBe(1);
    expect(ok.pageSize).toBe(20);
  });
});

describe('default role permissions (deny-by-default)', () => {
  it('does not grant admin-only permissions to non-admin roles', () => {
    for (const role of [ROLES.RECEPTIONIST, ROLES.INSTRUCTOR, ROLES.LEARNER, ROLES.PARENT]) {
      const perms = DEFAULT_ROLE_PERMISSIONS[role];
      expect(perms).not.toContain(PERMISSIONS.USER_MANAGE);
      expect(perms).not.toContain(PERMISSIONS.ROLE_ASSIGN);
      expect(perms).not.toContain(PERMISSIONS.AUDIT_READ);
      expect(perms).not.toContain(PERMISSIONS.PAYMENT_REFUND);
    }
  });
});
