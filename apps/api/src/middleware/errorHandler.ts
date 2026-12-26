import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ERROR_CODES, type ApiErrorResponse } from '@firstgear/shared';
import { AppError } from '../lib/errors.js';
import type { Logger } from '../lib/logger.js';

export const notFoundHandler: RequestHandler = (req, res) => {
  const body: ApiErrorResponse = {
    error: {
      code: ERROR_CODES.NOT_FOUND,
      message: 'The requested endpoint was not found.',
      requestId: req.requestId ?? 'unknown',
    },
  };
  res.status(404).json(body);
};

interface PgLikeError {
  code?: string;
  cause?: { code?: string };
}

function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const pgErr = err as PgLikeError;
  return pgErr.code ?? pgErr.cause?.code;
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (err, req, res, _next) => {
    const requestId = req.requestId ?? 'unknown';

    if (err instanceof AppError) {
      const body: ApiErrorResponse = {
        error: {
          code: err.code,
          message: err.message,
          requestId,
          ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
        },
      };
      res.status(err.statusCode).json(body);
      return;
    }

    // Handle malformed JSON body safely
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Request body contains invalid JSON.',
          requestId,
        },
      } satisfies ApiErrorResponse);
      return;
    }

    // Map PostgreSQL constraint violations safely without leaking SQL/table details
    const pgCode = getPgErrorCode(err);
    if (pgCode === '23P01') {
      res.status(409).json({
        error: {
          code: ERROR_CODES.SLOT_CONFLICT,
          message:
            'This time slot conflicts with an existing booking for the instructor, vehicle, or learner.',
          requestId,
        },
      } satisfies ApiErrorResponse);
      return;
    }

    if (pgCode === '23505') {
      res.status(409).json({
        error: {
          code: ERROR_CODES.DUPLICATE_RESOURCE,
          message: 'A record with the same unique value already exists.',
          requestId,
        },
      } satisfies ApiErrorResponse);
      return;
    }

    if (pgCode === '23503' || pgCode === '22P02') {
      res.status(400).json({
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'The request references an invalid or missing value.',
          requestId,
        },
      } satisfies ApiErrorResponse);
      return;
    }

    logger.error(
      {
        requestId,
        actorUserId: req.auth?.userId ?? null,
        method: req.method,
        path: req.path,
        errorName: err instanceof Error ? err.name : 'UnknownError',
        errorMessage: err instanceof Error ? err.message : 'Unexpected failure',
      },
      'Unhandled API error',
    );

    res.status(500).json({
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: 'An unexpected error occurred. Please try again.',
        requestId,
      },
    } satisfies ApiErrorResponse);
  };
}
