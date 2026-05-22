import { ConfigError } from './errors';
import { Logger, silentLogger } from './logger';

export interface PaystackConfig {
  secretKey: string;
  publicKey?: string;
  baseUrl?: string;
}

export interface FlutterwaveConfig {
  secretKey: string;
  publicKey?: string;
  encryptionKey?: string;
  webhookSecretHash?: string;
  baseUrl?: string;
}

export interface PaymentAfricaConfig {
  paystack?: PaystackConfig;
  flutterwave?: FlutterwaveConfig;
  timeoutMs?: number;
  http?: {
    maxRetries?: number;
    baseDelayMs?: number;
  };
  logger?: Logger;
}

export interface NormalizedConfig {
  paystack: PaystackConfig | undefined;
  flutterwave: FlutterwaveConfig | undefined;
  timeoutMs: number;
  http: {
    maxRetries: number;
    baseDelayMs: number;
  };
  logger: Logger;
}

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_BASE_DELAY_MS = 500;

const PAYSTACK_DEFAULT_BASE_URL = 'https://api.paystack.co';
const FLUTTERWAVE_DEFAULT_BASE_URL = 'https://api.flutterwave.com/v3';

export function normalizeConfig(config: PaymentAfricaConfig): NormalizedConfig {
  if (!config.paystack && !config.flutterwave) {
    throw new ConfigError(
      'At least one provider configuration (paystack or flutterwave) must be provided.',
    );
  }

  if (
    (config.paystack && !config.paystack.secretKey) ||
    (config.flutterwave && !config.flutterwave.secretKey)
  ) {
    throw new ConfigError('The secretKey is required for the enabled payment provider.');
  }

  return {
    paystack: config.paystack
      ? { ...config.paystack, baseUrl: config.paystack.baseUrl ?? PAYSTACK_DEFAULT_BASE_URL }
      : undefined,
    flutterwave: config.flutterwave
      ? {
          ...config.flutterwave,
          baseUrl: config.flutterwave.baseUrl ?? FLUTTERWAVE_DEFAULT_BASE_URL,
        }
      : undefined,
    timeoutMs: config.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    http: {
      maxRetries: config.http?.maxRetries ?? DEFAULT_MAX_RETRIES,
      baseDelayMs: config.http?.baseDelayMs ?? DEFAULT_BASE_DELAY_MS,
    },
    logger: config.logger ?? silentLogger,
  };
}
