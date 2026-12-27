import { ERROR_CODES, type ApiErrorResponse, type ErrorCode } from '@firstgear/shared';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode;
  public readonly requestId: string;
  public readonly fieldErrors?: Record<string, string>;

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    requestId: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.fieldErrors = fieldErrors;
  }
}

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  inMemoryCsrfToken = token;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (MUTATING_METHODS.has(method) && inMemoryCsrfToken) {
    headers['X-CSRF-Token'] = inMemoryCsrfToken;
  }

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers,
      credentials: 'include',
      signal: options.signal,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiClientError(
      0,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'Unable to reach the server. Check your connection and try again.',
      'network-error',
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errBody = (payload as Partial<ApiErrorResponse> | null)?.error;
    if (
      response.status === 401 &&
      !path.startsWith('/auth/login') &&
      !path.startsWith('/auth/me') &&
      !path.startsWith('/auth/session') &&
      !path.startsWith('/auth/logout') &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(new CustomEvent('fg:session-expired'));
    }
    throw new ApiClientError(
      response.status,
      errBody?.code ?? ERROR_CODES.INTERNAL_ERROR,
      errBody?.message ?? 'The request could not be completed. Please try again.',
      errBody?.requestId ?? response.headers.get('x-request-id') ?? 'unknown',
      errBody?.fieldErrors,
    );
  }

  return payload as T;
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const headers: Record<string, string> = {};
  if (inMemoryCsrfToken) {
    headers['X-CSRF-Token'] = inMemoryCsrfToken;
  }

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: formData,
    });
  } catch {
    throw new ApiClientError(
      0,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'Unable to reach the server. Check your connection and try again.',
      'network-error',
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errBody = (payload as Partial<ApiErrorResponse> | null)?.error;
    throw new ApiClientError(
      response.status,
      errBody?.code ?? ERROR_CODES.INTERNAL_ERROR,
      errBody?.message ?? 'Upload failed. Please try again.',
      errBody?.requestId ?? response.headers.get('x-request-id') ?? 'unknown',
      errBody?.fieldErrors,
    );
  }

  return payload as T;
}

export function formatInrPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function todayIstIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Format a YYYY-MM-DD date string into a readable localized IST label (no raw ISO). */
export function formatIstDateLabel(
  isoDate: string,
  style: 'full' | 'medium' | 'short' = 'medium',
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const dt = new Date(`${isoDate}T12:00:00+05:30`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  if (style === 'full') {
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(dt);
  }
  if (style === 'short') {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(dt);
  }
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(dt);
}

export function formatIstDateTime(iso: string): string {
  try {
    const date = new Date(iso);
    const datePart = new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(date);
    const timePart = new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(date);
    return `${datePart}, ${timePart} IST`;
  } catch {
    return iso;
  }
}
