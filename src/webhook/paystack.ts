import { WebhookSignatureError } from '../core/errors';
import { normalizeTransaction } from '../providers/paystack/normalize';
import type { PaystackTransaction } from '../providers/paystack/types';
import { constantTimeEqual, hmacHex } from '../utils/crypto';
import type { NormalizedWebhookEvent, WebhookEventType } from './types';

const HEADER_NAME = 'x-paystack-signature';

export function verifyPaystackSignature(
  rawBody: string | Buffer,
  signatureHeader: string | undefined,
  secretKey: string,
): boolean {
  if (!signatureHeader) return false;
  const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  const expected = hmacHex('sha512', secretKey, body);
  return constantTimeEqual(expected, signatureHeader);
}

export function parsePaystackEvent(rawBody: string | Buffer): NormalizedWebhookEvent {
  const text = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  const payload = JSON.parse(text) as PaystackEventPayload;

  const type = mapEventType(payload.event);
  const transaction =
    payload.data && isTransactionPayload(payload.data)
      ? normalizeTransaction(payload.data)
      : undefined;

  const eventId = synthesizeEventId(payload);

  return {
    provider: 'paystack',
    type,
    rawEventType: payload.event,
    eventId,
    transaction,
    raw: payload,
  };
}

interface PaystackEventPayload {
  event: string;
  data: Record<string, unknown>;
}

function isTransactionPayload(data: unknown): data is PaystackTransaction {
  return (
    typeof data === 'object' &&
    data !== null &&
    'reference' in data &&
    'amount' in data &&
    'status' in data &&
    'customer' in data
  );
}

const EVENT_TYPE_MAP: Record<string, WebhookEventType> = {
  'charge.success': 'charge.success',
  'charge.failed': 'charge.failed',
  'transfer.success': 'transfer.success',
  'transfer.failed': 'transfer.failed',
  'transfer.reversed': 'transfer.failed',
  'refund.processed': 'refund.processed',
  'refund.failed': 'refund.failed',
  'refund.pending': 'refund.processed',
};

function mapEventType(name: string): WebhookEventType {
  return EVENT_TYPE_MAP[name] ?? 'unknown';
}

function synthesizeEventId(payload: PaystackEventPayload): string {
  const reference =
    payload.data && typeof payload.data === 'object' && 'reference' in payload.data
      ? String(payload.data.reference)
      : 'no-ref';
  return `paystack:${payload.event}:${reference}`;
}

export function getPaystackSignature(
  headers: Record<string, string | string[] | undefined>,
): string | undefined {
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === HEADER_NAME) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

export function processPaystackWebhook(
  rawBody: string | Buffer,
  headers: Record<string, string | string[] | undefined>,
  secretKey: string,
): NormalizedWebhookEvent {
  const sig = getPaystackSignature(headers);
  if (!verifyPaystackSignature(rawBody, sig, secretKey)) {
    throw new WebhookSignatureError('paystack');
  }
  return parsePaystackEvent(rawBody);
}
