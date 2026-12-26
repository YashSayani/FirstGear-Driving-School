import { Router, type RequestHandler } from 'express';
import { PERMISSIONS } from '@firstgear/shared';

export function createBranchesRouter(
  requireAuth: RequestHandler,
  requirePermission: (permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) => RequestHandler,
) {
  const router = Router();

  router.get(
    '/',
    requireAuth,
    requirePermission(PERMISSIONS.BRANCH_READ),
    (req, res) => {
      res.status(200).json({ data: req.auth!.branches });
    },
  );

  return router;
}
