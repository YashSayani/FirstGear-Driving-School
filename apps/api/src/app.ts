import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { ERROR_CODES, type ApiErrorResponse } from '@firstgear/shared';
import type { AppEnv } from './config/env.js';
import type { DbClient } from './db/index.js';
import type { Logger } from './lib/logger.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createAuditRepository } from './modules/audit/audit.repository.js';
import { createAuditRouter } from './modules/audit/audit.routes.js';
import { createAuditService } from './modules/audit/audit.service.js';
import { createAuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createBranchesRouter } from './modules/branches/branches.routes.js';
import { createCompensationRouter } from './modules/compensation/compensation.routes.js';
import { createCoursesRouter } from './modules/courses/courses.routes.js';
import { createDocumentsRouter } from './modules/documents/documents.routes.js';
import { createEnquiriesRouter } from './modules/enquiries/enquiries.routes.js';
import { createFinanceRouter } from './modules/finance/finance.routes.js';
import { createFleetRouter } from './modules/fleet/fleet.routes.js';
import { createGuardiansAndWebhooksRouter } from './modules/guardians/guardians.routes.js';
import { createHomeRouter } from './modules/home/home.routes.js';
import { createImportsRouter } from './modules/imports/imports.routes.js';
import { createInstructorsRouter } from './modules/instructors/instructors.routes.js';
import { createLearnersRouter } from './modules/learners/learners.routes.js';
import { createNotificationsRouter } from './modules/notifications/notifications.routes.js';
import { createProgressRouter } from './modules/progress/progress.routes.js';
import { createPublicRouter } from './modules/public/public.routes.js';
import { createReportsRouter } from './modules/reports/reports.routes.js';
import { createRtoRouter } from './modules/rto/rto.routes.js';
import { createSchedulingRouter } from './modules/scheduling/scheduling.routes.js';
import { createSettingsRouter } from './modules/settings/settings.routes.js';
import { createTheoryRouter } from './modules/theory/theory.routes.js';
import { createUsersRepository } from './modules/users/users.repository.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { createUsersService } from './modules/users/users.service.js';
import { createVehiclesRouter } from './modules/vehicles/vehicles.routes.js';
import { createLocalFileStorage } from './lib/storage.js';
import { sql } from 'drizzle-orm';

export interface AppDependencies {
  env: AppEnv;
  db: DbClient;
  logger: Logger;
  healthCheck?: () => Promise<boolean>;
}

export function createApp(deps: AppDependencies) {
  const { env, db, logger } = deps;
  const app = express();

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);

  // Security headers with restrictive API CSP
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  // Restrictive CORS allowlist — never wildcard with credentials
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          // Non-browser or same-origin tool request
          callback(null, true);
          return;
        }
        if (env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id'],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Minimal structured request logging (no secrets/cookies/bodies/query strings)
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      if (env.NODE_ENV !== 'test') {
        const fullPath = req.originalUrl.split('?', 1)[0] ?? req.path;
        logger.info({
          requestId: req.requestId,
          method: req.method,
          path: fullPath,
          statusCode: res.statusCode,
          durationMs: Date.now() - start,
          actorUserId: req.auth?.userId ?? null,
        });
      }
    });
    next();
  });

  const makeRateLimiter = (windowMs: number, max: number) =>
    rateLimit({
      windowMs,
      max,
      standardHeaders: true,
      legacyHeaders: false,
      skip: () => env.NODE_ENV === 'test',
      handler: (req, res) => {
        const body: ApiErrorResponse = {
          error: {
            code: ERROR_CODES.RATE_LIMITED,
            message: 'Too many requests. Please wait a moment and try again.',
            requestId: req.requestId ?? 'unknown',
          },
        };
        res.status(429).json(body);
      },
    });

  const apiRateLimiter = makeRateLimiter(env.API_RATE_LIMIT_WINDOW_MS, env.API_RATE_LIMIT_MAX);
  const authRateLimiter = makeRateLimiter(env.AUTH_RATE_LIMIT_WINDOW_MS, env.AUTH_RATE_LIMIT_MAX);
  const publicEnquiryRateLimiter = makeRateLimiter(15 * 60 * 1000, 10);

  // Wire repositories & services
  const auditRepo = createAuditRepository();
  const auditService = createAuditService(db, auditRepo);
  const authRepo = createAuthRepository();
  const authService = createAuthService(db, authRepo, auditService, logger, {
    sessionTtlHours: env.SESSION_TTL_HOURS,
  });
  const usersRepo = createUsersRepository();
  const usersService = createUsersService(db, usersRepo, authRepo, auditService);
  const fileStorage = createLocalFileStorage(env.UPLOAD_DIR);

  const { requireAuth, requireCsrf, requirePermission } = createAuthMiddleware(
    env.SESSION_COOKIE_NAME,
    authService,
  );

  const apiV1 = express.Router();
  apiV1.use(apiRateLimiter);

  apiV1.get('/health', async (_req, res) => {
    try {
      const ok = deps.healthCheck
        ? await deps.healthCheck()
        : Boolean(await db.execute(sql`select 1`));
      if (!ok) {
        res.status(503).json({ status: 'degraded', database: 'unavailable' });
        return;
      }
      res.status(200).json({ status: 'ok', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'degraded', database: 'unavailable' });
    }
  });

  apiV1.use('/public', createPublicRouter(db, auditService, publicEnquiryRateLimiter));
  apiV1.use(
    '/auth',
    createAuthRouter(
      authService,
      { cookieName: env.SESSION_COOKIE_NAME, cookieSecure: env.COOKIE_SECURE },
      requireAuth,
      requireCsrf,
      authRateLimiter,
    ),
  );
  apiV1.use('/branches', createBranchesRouter(requireAuth, requirePermission));
  apiV1.use('/users', createUsersRouter(usersService, requireAuth, requireCsrf, requirePermission));
  apiV1.use('/audit-logs', createAuditRouter(auditService, requireAuth, requirePermission));
  apiV1.use(
    '/courses',
    createCoursesRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/instructors',
    createInstructorsRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/enquiries',
    createEnquiriesRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/learners',
    createLearnersRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/vehicles',
    createVehiclesRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createFleetRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createFinanceRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createSchedulingRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createSettingsRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createProgressRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createDocumentsRouter(db, fileStorage, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createRtoRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createTheoryRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createNotificationsRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createCompensationRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createGuardiansAndWebhooksRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use(
    '/',
    createReportsRouter(db, auditService, requireAuth, requirePermission),
  );
  apiV1.use(
    '/',
    createImportsRouter(db, auditService, requireAuth, requireCsrf, requirePermission),
  );
  apiV1.use('/', createHomeRouter(db, requireAuth));

  app.use('/api/v1', apiV1);
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
