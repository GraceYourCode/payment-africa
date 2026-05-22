import type { IdempotencyStore } from '../utils/idempotency';
import { WebhookSignatureError } from '../core/errors';
import type { Logger } from '../core/logger';
import { silentLogger } from '../core/logger';
import { processFlutterwaveWebhook } from './flutterwave';
import { processPaystackWebhook } from './paystack';
import type { NormalizedWebhookEvent } from './types';

export type WebhookHandler = (input: WebhookInput) => Promise<WebhookOutcome>;

export interface WebhookInput {
  provider: 'paystack' | 'flutterwave';
  rawBody: string | Buffer;
  headers: Record<string, string | string[] | undefined>;
}

export type WebhookOutcome =
  | { status: 'processed'; event: NormalizedWebhookEvent }
  | { status: 'duplicate'; event: NormalizedWebhookEvent }
  | { status: 'invalid_signature' };

export interface CreateWebhookHandlerOptions {
  paystack?: { secretKey: string };
  flutterwave?: { secretHash: string };

  onEvent: (event: NormalizedWebhookEvent) => Promise<void> | void;
  store?: IdempotencyStore;
  dedupeTtlMs?: number;
  logger?: Logger;
  releaseOnError?: boolean;
}

const DEFAULT_DEDUPE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function createWebhookHandler(opts: CreateWebhookHandlerOptions): WebhookHandler {
  const logger = opts.logger ?? silentLogger;
  const store = opts.store;
  const dedupeTtlMs = opts.dedupeTtlMs ?? DEFAULT_DEDUPE_TTL_MS;
  const releaseOnError = opts.releaseOnError ?? true;

  return async function handler(input: WebhookInput): Promise<WebhookOutcome> {
    // 1. Verify signature + parse.
    let event: NormalizedWebhookEvent;
    try {
      if (input.provider === 'paystack') {
        if (!opts.paystack) {
          throw new Error('Paystack webhook received but no paystack config provided.');
        }
        event = processPaystackWebhook(input.rawBody, input.headers, opts.paystack.secretKey);
      } else {
        if (!opts.flutterwave) {
          throw new Error('Flutterwave webhook received but no flutterwave config provided.');
        }
        event = processFlutterwaveWebhook(
          input.rawBody,
          input.headers,
          opts.flutterwave.secretHash,
        );
      }
    } catch (err) {
      if (err instanceof WebhookSignatureError) {
        logger.warn('webhook signature invalid', { provider: input.provider });
        return { status: 'invalid_signature' };
      }
      throw err;
    }

    // 2. Replay protection.
    if (store) {
      const cached = await store.get(`webhook:${event.eventId}`);
      if (cached) {
        logger.debug('webhook duplicate', { eventId: event.eventId });
        return { status: 'duplicate', event };
      }
      await store.set(`webhook:${event.eventId}`, { processedAt: Date.now() }, dedupeTtlMs);
    }

    // 3. Dispatch.
    try {
      await opts.onEvent(event);
    } catch (err) {
      if (store && releaseOnError) {
        try {
          await store.delete(`webhook:${event.eventId}`);
        } catch {
          // ignore
        }
      }
      throw err;
    }

    return { status: 'processed', event };
  };
}
