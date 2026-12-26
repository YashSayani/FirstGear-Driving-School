import pino from 'pino';

export function createLogger(level: string = 'info') {
  return pino({
    level,
    base: { service: 'firstgear-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["x-csrf-token"]',
        'res.headers["set-cookie"]',
        'password',
        'currentPassword',
        'newPassword',
        'passwordHash',
        'token',
        'tokenHash',
        'csrfToken',
        'secret',
      ],
      censor: '[REDACTED]',
    },
  });
}

export type Logger = ReturnType<typeof createLogger>;
