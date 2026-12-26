import type { PermissionCode, RoleCode } from './rbac.js';

export interface BranchDTO {
  id: string;
  code: string;
  name: string;
  timezone: string;
  isActive: boolean;
}

export interface UserDTO {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  mustChangePassword?: boolean;
  roles: RoleCode[];
  branchIds: string[];
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionDTO {
  user: UserDTO;
  permissions: PermissionCode[];
  branches: BranchDTO[];
  csrfToken: string;
}

export interface AuditLogDTO {
  id: string;
  branchId: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  outcome: 'SUCCESS' | 'FAILURE' | 'DENIED';
  requestId: string;
  beforeSummary: Record<string, unknown> | null;
  afterSummary: Record<string, unknown> | null;
  createdAt: string;
}
