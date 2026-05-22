export {
  PaymentAfricaError,
  ConfigError,
  NetworkError,
  TimeoutError,
  ProviderError,
  AuthenticationError,
  ValidationError,
  WebhookSignatureError,
  RateLimitError,
} from './core/errors';
export type { ErrorCode, PaymentAfricaErrorOptions } from './core/errors';

export { silentLogger, createConsoleLogger } from './core/logger';
export type { Logger, LogLevel } from './core/logger';
export type { PaymentAfricaConfig, PaystackConfig, FlutterwaveConfig } from './core/config';

export type {
  PaymentProvider,
  ProviderName,
  Currency,
  MinorUnits,
  Channel,
  TransactionStatus,
  CustomerInfo,
  InitializeTransactionParams,
  InitializeTransactionResult,
  NormalizedTransaction,
  RefundParams,
  NormalizedRefund,
} from './types';

export { Paystack } from './providers/paystack';
export type { PaystackClientOptions } from './providers/paystack';
export { Flutterwave } from './providers/flutterwave';
export type { FlutterwaveClientOptions } from './providers/flutterwave';

export {
  PaymentAfrica,
  Verifier,
  AmountMismatchError,
  CurrencyMismatchError,
} from './verification';
export type {
  PaymentAfricaOptions,
  InitializeOptions,
  ReconciliationResult,
  VerifyOptions,
} from './verification';

export { MemoryIdempotencyStore } from './utils/idempotency';
export { RedisIdempotencyStore, adaptNodeRedisV4 } from './utils/redis-idempotency';
export type { IdempotencyStore, IdempotencyRecord } from './utils/idempotency';
export type { RedisLike, RedisIdempotencyStoreOptions } from './utils/redis-idempotency';

export {
  verifyPaystackSignature,
  getPaystackSignature,
  parsePaystackEvent,
  processPaystackWebhook,
  verifyFlutterwaveSignature,
  getFlutterwaveSignature,
  parseFlutterwaveEvent,
  processFlutterwaveWebhook,
  createWebhookHandler,
} from './webhook';
export type {
  WebhookHandler,
  WebhookInput,
  WebhookOutcome,
  CreateWebhookHandlerOptions,
  NormalizedWebhookEvent,
  WebhookEventType,
} from './webhook';
// Phase 5 will add the retry subpath.
