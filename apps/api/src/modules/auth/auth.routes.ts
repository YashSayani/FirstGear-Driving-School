import { Router, type RequestHandler, type Response } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from '@firstgear/shared';
import type { AuthService } from './auth.service.js';
import { parseBody } from '../../middleware/validate.js';

export interface AuthCookieConfig {
  cookieName: string;
  cookieSecure: boolean;
}

function setSessionCookie(res: Response, config: AuthCookieConfig, token: string, expiresAt: Date) {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

function clearSessionCookie(res: Response, config: AuthCookieConfig) {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
  });
}

export function createAuthRouter(
  authService: AuthService,
  cookieConfig: AuthCookieConfig,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  authRateLimiter: RequestHandler,
) {
  const router = Router();

  router.post('/login', authRateLimiter, async (req, res, next) => {
    try {
      const input = parseBody(loginSchema, req);
      const result = await authService.login(input, {
        requestId: req.requestId,
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent')?.slice(0, 500) ?? null,
      });
      setSessionCookie(res, cookieConfig, result.rawSessionToken, result.expiresAt);
      res.status(200).json(result.session);
    } catch (err) {
      next(err);
    }
  });

  // Non-erroring session probe for public pages (eliminates expected 401 noise in browser console)
  router.get('/session', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const rawToken = req.cookies?.[cookieConfig.cookieName];
      if (typeof rawToken !== 'string' || rawToken.length < 20) {
        res.status(200).json({ authenticated: false, session: null });
        return;
      }
      const authContext = await authService.resolveSession(rawToken);
      if (!authContext) {
        res.status(200).json({ authenticated: false, session: null });
        return;
      }
      res.status(200).json({
        authenticated: true,
        session: authService.getSessionDTO(authContext),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(authService.getSessionDTO(req.auth!));
  });

  router.post('/logout', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      await authService.logout(req.auth!, req.requestId);
      clearSessionCookie(res, cookieConfig);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.post('/forgot-password', authRateLimiter, async (req, res, next) => {
    try {
      const input = parseBody(forgotPasswordSchema, req);
      await authService.requestPasswordReset(input, req.requestId);
      // Always generic 202 to avoid revealing whether an account exists
      res.status(202).json({
        message: 'If an active account matches that email, password reset instructions have been queued.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reset-password', authRateLimiter, async (req, res, next) => {
    try {
      const input = parseBody(resetPasswordSchema, req);
      await authService.resetPassword(input, req.requestId);
      clearSessionCookie(res, cookieConfig);
      res.status(200).json({ message: 'Your password has been updated. Please sign in.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/change-password', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      const input = parseBody(changePasswordSchema, req);
      const result = await authService.changePassword(req.auth!, input, {
        requestId: req.requestId,
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent')?.slice(0, 500) ?? null,
      });
      setSessionCookie(res, cookieConfig, result.rawSessionToken, result.expiresAt);
      res.status(200).json(result.session);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
