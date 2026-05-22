import type { NormalizedTransaction, ProviderName } from '../types';

export type WebhookEventType =
  | 'charge.success'
  | 'charge.failed'
  | 'transfer.success'
  | 'transfer.failed'
  | 'refund.processed'
  | 'refund.failed'
  | 'unknown';

export interface NormalizedWebhookEvent {
  provider: ProviderName;
  type: WebhookEventType;
  rawEventType: string;
  eventId: string;
  transaction: NormalizedTransaction | undefined;
  raw: unknown; // the webhook payload fromm the provider
}
