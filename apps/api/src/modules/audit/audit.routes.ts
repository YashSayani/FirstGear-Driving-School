import { Router } from 'express';
import { listAuditLogsQuerySchema, PERMISSIONS } from '@firstgear/shared';
import type { AuditService } from './audit.service.js';
import { parseQuery } from '../../middleware/validate.js';
import type { RequestHandler } from 'express';

export function createAuditRouter(
  auditService: AuditService,
  requireAuth: RequestHandler,
  requirePermission: (permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) => RequestHandler,
) {
  const router = Router();

  router.get(
    '/',
    requireAuth,
    requirePermission(PERMISSIONS.AUDIT_READ),
    async (req, res, next) => {
      try {
        const query = parseQuery(listAuditLogsQuerySchema, req);
        const result = await auditService.list(req.auth!.branchIds, query);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
