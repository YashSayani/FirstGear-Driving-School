import type { BranchDTO, PermissionCode, RoleCode, UserDTO } from '@firstgear/shared';

export interface AuthContext {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  user: UserDTO;
  roles: RoleCode[];
  permissions: PermissionCode[];
  branchIds: string[];
  branches: BranchDTO[];
  csrfTokenHash: string;
  rawSessionToken: string;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: AuthContext;
    }
  }
}

export {};
