import { WebhookSignatureError } from '../core/errors';
import { majorToMinor, normalizeStatus } from '../providers/flutterwave/normalize';
import type { FlutterwaveTransaction } from '../providers/flutterwave/types';
import type { CustomerInfo, NormalizedTransaction } from '../types';
import { constantTimeEqual } from '../utils/crypto';
import type { NormalizedWebhookEvent, WebhookEventType } from './types';

const HEADER_NAME = 'verif-hash';

export function verifyFlutterwaveSignature(
  headerValue: string | undefined,
  secretHash: string,
): boolean {
  if (!headerValue || !secretHash) return false;
  return constantTimeEqual(headerValue, secretHash);
}

export function getFlutterwaveSignature(
  headers: Record<string, string | string[] | undefined>,
): string | undefined {
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === HEADER_NAME) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

export function parseFlutterwaveEvent(rawBody: string | Buffer): NormalizedWebhookEvent {
  const text = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  const payload = JSON.parse(text) as FlutterwaveEventPayload;

  const rawEventType = payload.event ?? (payload['event.type'] as string) ?? 'unknown';
  const type = mapEventType(rawEventType, payload);

  const transactionData = extractTransactionData(payload);
  const transaction = transactionData ? normalizeWebhookTransaction(transactionData) : undefined;

  const eventId = synthesizeEventId(payload, rawEventType, transaction?.reference);

  return {
    provider: 'flutterwave',
    type,
    rawEventType,
    eventId,
    transaction,
    raw: payload,
  };
}

export function processFlutterwaveWebhook(
  rawBody: string | Buffer,
  headers: Record<string, string | string[] | undefined>,
  secretHash: string,
): NormalizedWebhookEvent {
  const sig = getFlutterwaveSignature(headers);
  if (!verifyFlutterwaveSignature(sig, secretHash)) {
    throw new WebhookSignatureError('flutterwave');
  }
  return parseFlutterwaveEvent(rawBody);
}

interface FlutterwaveEventPayload {
  event?: string;
  'event.type'?: string;
  data?: Partial<FlutterwaveTransaction> & Record<string, unknown>;
  [k: string]: unknown;
}

function mapEventType(rawEventType: string, payload: FlutterwaveEventPayload): WebhookEventType {
  const lower = rawEventType.toLowerCase();

  if (lower === 'charge.completed') {
    const status = extractStatus(payload);
    return status === 'successful' || status === 'success' ? 'charge.success' : 'charge.failed';
  }
  if (lower === 'transfer.completed') {
    const status = extractStatus(payload);
    return status === 'successful' || status === 'success' ? 'transfer.success' : 'transfer.failed';
  }
  if (lower === 'refund.completed') return 'refund.processed';
  if (lower === 'refund.failed') return 'refund.failed';

  if (lower.includes('success')) return 'charge.success';
  if (lower.includes('fail')) return 'charge.failed';

  return 'unknown';
}

function extractStatus(payload: FlutterwaveEventPayload): string {
  if (payload.data && typeof payload.data === 'object' && 'status' in payload.data) {
    return String(payload.data.status);
  }
  return '';
}

function extractTransactionData(
  payload: FlutterwaveEventPayload,
): (Partial<FlutterwaveTransaction> & Record<string, unknown>) | undefined {
  if (!payload.data || typeof payload.data !== 'object') return undefined;
  if ('tx_ref' in payload.data || 'txRef' in payload.data || 'reference' in payload.data) {
    return payload.data;
  }
  return undefined;
}

function normalizeWebhookTransaction(
  data: Partial<FlutterwaveTransaction> & Record<string, unknown>,
): NormalizedTransaction {
  const reference = String(
    data.tx_ref ??
      (data as { txRef?: unknown }).txRef ??
      (data as { reference?: unknown }).reference ??
      '',
  );
  const status = normalizeStatus(String(data.status ?? 'pending'));

  const amountMajor =
    typeof data.amount === 'number'
      ? data.amount
      : typeof data.amount === 'string'
        ? Number(data.amount)
        : 0;

  const customerObj =
    data.customer && typeof data.customer === 'object'
      ? (data.customer as { name?: string | null; email?: string; phone_number?: string | null })
      : { email: '' };

  const email = customerObj.email ?? '';
  const name = customerObj.name ?? '';
  const [firstName, ...rest] = name.split(' ');
  const lastName = rest.length > 0 ? rest.join(' ') : '';

  const customer: CustomerInfo = { email };
  if (firstName) customer.firstName = firstName;
  if (lastName) customer.lastName = lastName;
  if (customerObj.phone_number) customer.phone = customerObj.phone_number;

  const meta =
    data.meta && typeof data.meta === 'object' ? (data.meta as Record<string, unknown>) : undefined;

  const tx: NormalizedTransaction = {
    provider: 'flutterwave',
    reference,
    status,
    amount: majorToMinor(amountMajor),
    currency: String(data.currency ?? 'NGN'),
    paidAt: typeof data.created_at === 'string' ? data.created_at : undefined,
    customer,
    processorResponse:
      typeof data.processor_response === 'string' ? data.processor_response : undefined,
    metadata: meta,
    raw: data,
  };
  return tx;
}

function synthesizeEventId(
  payload: FlutterwaveEventPayload,
  eventType: string,
  reference: string | undefined,
): string {
  const explicit = (payload as { id?: string | number }).id;
  if (explicit !== undefined) return `flutterwave:${explicit}`;
  return `flutterwave:${eventType}:${reference ?? 'no-ref'}`;
}
