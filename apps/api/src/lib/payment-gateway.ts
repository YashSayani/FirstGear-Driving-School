import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Payment gateway adapter boundary (FR-PAY-12).
 * Offline payments are the active launch baseline; gateway webhooks fail closed
 * until a provider and signing secret are explicitly configured.
 */
export interface PaymentGatewayAdapter {
  readonly providerName: string;
  readonly isEnabled: boolean;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean;
}

export function createDisabledPaymentGatewayAdapter(): PaymentGatewayAdapter {
  return {
    providerName: 'none',
    isEnabled: false,
    verifyWebhookSignature(): boolean {
      return false;
    },
  };
}

export function verifyHmacSha256Signature(
  rawBody: string,
  secret: string,
  signatureHeader: string | undefined,
): boolean {
  if (!secret || !signatureHeader) return false;
  const expected = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const providedBuf = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(providedBuf, expectedBuf);
}
