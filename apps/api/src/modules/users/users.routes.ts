import { Router, type RequestHandler } from 'express';
import {
  createStaffSchema,
  listUsersQuerySchema,
  PERMISSIONS,
  updateStaffRoleSchema,
  updateStaffSchema,
  updateStaffStatusSchema,
  uuidSchema,
  type PermissionCode,
} from '@firstgear/shared';
import type { UsersService } from './users.service.js';
import { parseBody, parseParam, parseQuery } from '../../middleware/validate.js';

export function createUsersRouter(
  usersService: UsersService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  router.get(
    '/',
    requireAuth,
    requirePermission(PERMISSIONS.USER_READ),
    async (req, res, next) => {
      try {
        const query = parseQuery(listUsersQuerySchema, req);
        const result = await usersService.list(req.auth!, query);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:userId',
    requireAuth,
    requirePermission(PERMISSIONS.USER_READ),
    async (req, res, next) => {
      try {
        const userId = parseParam(uuidSchema, req.params.userId, 'userId');
        const user = await usersService.getById(req.auth!, userId);
        res.status(200).json({ data: user });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.USER_MANAGE),
    requirePermission(PERMISSIONS.ROLE_ASSIGN),
    async (req, res, next) => {
      try {
        const input = parseBody(createStaffSchema, req);
        const created = await usersService.createStaff(req.auth!, input, req.requestId);
        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:userId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.USER_MANAGE),
    async (req, res, next) => {
      try {
        const userId = parseParam(uuidSchema, req.params.userId, 'userId');
        const input = parseBody(updateStaffSchema, req);
        const updated = await usersService.updateProfile(req.auth!, userId, input, req.requestId);
        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:userId/status',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.USER_MANAGE),
    async (req, res, next) => {
      try {
        const userId = parseParam(uuidSchema, req.params.userId, 'userId');
        const input = parseBody(updateStaffStatusSchema, req);
        const updated = await usersService.updateStatus(req.auth!, userId, input, req.requestId);
        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:userId/role',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.USER_MANAGE),
    requirePermission(PERMISSIONS.ROLE_ASSIGN),
    async (req, res, next) => {
      try {
        const userId = parseParam(uuidSchema, req.params.userId, 'userId');
        const input = parseBody(updateStaffRoleSchema, req);
        const updated = await usersService.updateRole(req.auth!, userId, input, req.requestId);
        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
