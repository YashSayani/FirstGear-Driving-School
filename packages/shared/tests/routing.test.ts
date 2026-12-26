import { describe, expect, it } from 'vitest';
import {
  canAccessPath,
  DEFAULT_ROLE_PERMISSIONS,
  getRoleHomePath,
  isSafeInternalPath,
  resolveActiveRole,
  resolveSafeRedirect,
  ROLES,
} from '../src/index.js';

describe('safe post-login routing and role resolution', () => {
  it('maps each role to its canonical home path', () => {
    expect(getRoleHomePath(ROLES.ADMIN)).toBe('/admin');
    expect(getRoleHomePath(ROLES.RECEPTIONIST)).toBe('/desk');
    expect(getRoleHomePath(ROLES.INSTRUCTOR)).toBe('/instructor');
    expect(getRoleHomePath(ROLES.LEARNER)).toBe('/home');
    expect(getRoleHomePath(ROLES.PARENT)).toBe('/parent');
    expect(getRoleHomePath(null)).toBe('/login');
  });

  it('never trusts saved roles absent from server session roles', () => {
    expect(resolveActiveRole([ROLES.LEARNER], ROLES.ADMIN)).toBe(ROLES.LEARNER);
    expect(resolveActiveRole([ROLES.ADMIN, ROLES.INSTRUCTOR], ROLES.PARENT)).toBeNull();
    expect(resolveActiveRole([ROLES.ADMIN, ROLES.INSTRUCTOR], ROLES.INSTRUCTOR)).toBe(
      ROLES.INSTRUCTOR,
    );
    expect(resolveActiveRole([ROLES.ADMIN, ROLES.INSTRUCTOR], null)).toBeNull();
  });

  it('blocks external URLs, protocol-relative URLs, backslashes, and auth loop routes', () => {
    expect(isSafeInternalPath('https://evil.example')).toBe(false);
    expect(isSafeInternalPath('http://evil.example/admin')).toBe(false);
    expect(isSafeInternalPath('//evil.example/path')).toBe(false);
    expect(isSafeInternalPath('/\\evil.example')).toBe(false);
    expect(isSafeInternalPath('javascript:alert(1)')).toBe(false);
    expect(isSafeInternalPath('/login')).toBe(false);
    expect(isSafeInternalPath('/change-password')).toBe(false);
    expect(isSafeInternalPath('/choose-workspace')).toBe(false);
    expect(isSafeInternalPath('/')).toBe(false);
    expect(isSafeInternalPath('/schedule?lessonId=abc&record=1')).toBe(true);
    expect(isSafeInternalPath('/learners/123')).toBe(true);
  });

  it('redirects to requested internal path only when permitted, else falls back to role home', () => {
    const learnerPerms = DEFAULT_ROLE_PERMISSIONS[ROLES.LEARNER];
    expect(
      resolveSafeRedirect('/staff', [ROLES.LEARNER], learnerPerms, ROLES.LEARNER),
    ).toBe('/home');
    expect(
      resolveSafeRedirect('/admin', [ROLES.LEARNER], learnerPerms, ROLES.LEARNER),
    ).toBe('/home');
    expect(
      resolveSafeRedirect('https://evil.example', [ROLES.ADMIN], DEFAULT_ROLE_PERMISSIONS[ROLES.ADMIN], ROLES.ADMIN),
    ).toBe('/admin');
    expect(
      resolveSafeRedirect('/schedule?lessonId=1', [ROLES.INSTRUCTOR], DEFAULT_ROLE_PERMISSIONS[ROLES.INSTRUCTOR], ROLES.INSTRUCTOR),
    ).toBe('/schedule?lessonId=1');
    expect(
      resolveSafeRedirect('/payments', [ROLES.PARENT], DEFAULT_ROLE_PERMISSIONS[ROLES.PARENT], ROLES.PARENT),
    ).toBe('/parent');
    expect(canAccessPath('/settings', [ROLES.RECEPTIONIST], DEFAULT_ROLE_PERMISSIONS[ROLES.RECEPTIONIST])).toBe(false);
  });
});
