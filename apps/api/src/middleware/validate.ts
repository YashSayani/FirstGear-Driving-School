import type { Request } from 'express';
import type { z, ZodError } from 'zod';
import { validationError } from '../lib/errors.js';

function formatZodErrors(error: ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    if (!fieldErrors[key]) {
      fieldErrors[key] =
        issue.code === 'unrecognized_keys'
          ? `Unexpected field(s): ${issue.keys.join(', ')}.`
          : issue.message;
    }
  }
  return fieldErrors;
}

export function parseBody<TSchema extends z.ZodType>(
  schema: TSchema,
  req: Request,
): z.output<TSchema> {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    throw validationError('Please correct the highlighted fields.', formatZodErrors(result.error));
  }
  return result.data;
}

export function parseQuery<TSchema extends z.ZodType>(
  schema: TSchema,
  req: Request,
): z.output<TSchema> {
  const result = schema.safeParse(req.query);
  if (!result.success) {
    throw validationError('Invalid query parameters.', formatZodErrors(result.error));
  }
  return result.data;
}

export function parseParam<TSchema extends z.ZodType>(
  schema: TSchema,
  value: unknown,
  name: string,
): z.output<TSchema> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw validationError(`Invalid ${name}.`, { [name]: result.error.issues[0]?.message ?? 'Invalid value.' });
  }
  return result.data;
}
