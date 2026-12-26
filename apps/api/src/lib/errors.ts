import { ERROR_CODES, type ErrorCode } from '@firstgear/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly fieldErrors?: Record<string, string>;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function validationError(
  message: string = 'Please correct the highlighted fields.',
  fieldErrors?: Record<string, string>,
): AppError {
  return new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, fieldErrors);
}

export function unauthorizedError(
  code: ErrorCode = ERROR_CODES.UNAUTHENTICATED,
  message: string = 'Authentication required.',
): AppError {
  return new AppError(401, code, message);
}

export function forbiddenError(
  code: ErrorCode = ERROR_CODES.FORBIDDEN,
  message: string = 'You do not have permission to perform this action.',
): AppError {
  return new AppError(403, code, message);
}

export function notFoundError(message: string = 'The requested resource was not found.'): AppError {
  return new AppError(404, ERROR_CODES.NOT_FOUND, message);
}

export function conflictError(
  code: ErrorCode = ERROR_CODES.CONFLICT,
  message: string = 'The request conflicts with the current state.',
): AppError {
  return new AppError(409, code, message);
}
