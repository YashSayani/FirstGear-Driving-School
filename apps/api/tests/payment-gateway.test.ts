import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createDisabledPaymentGatewayAdapter,
  verifyHmacSha256Signature,
} from '../src/lib/payment-gateway.js';

describe('payment gateway adapter & HMAC signature verification', () => {
  it('fails closed when disabled (default launch state)', () => {
    const adapter = createDisabledPaymentGatewayAdapter();
    expect(adapter.isEnabled).toBe(false);
    expect(adapter.verifyWebhookSignature('{"event":"paid"}', 'anything')).toBe(false);
  });

  it('verifies valid HMAC-SHA256 webhook signatures in constant time and rejects tampering', () => {
    const secret = 'test-webhook-secret';
    const body = '{"event":"payment.captured","amount":500000}';
    const validSig = createHmac('sha256', secret).update(body, 'utf8').digest('hex');

    expect(verifyHmacSha256Signature(body, secret, validSig)).toBe(true);
    expect(verifyHmacSha256Signature(body, secret, `${validSig.slice(0, -1)}0`)).toBe(false);
    expect(verifyHmacSha256Signature(`${body} `, secret, validSig)).toBe(false);
    expect(verifyHmacSha256Signature(body, secret, undefined)).toBe(false);
    expect(verifyHmacSha256Signature(body, '', validSig)).toBe(false);
  });
});
