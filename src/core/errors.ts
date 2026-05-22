export type ErrorCode =
  | 'CONFIG_INVALID'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'PROVIDER_ERROR'
  | 'AUTHENTICATION_FAILED'
  | 'VALIDATION_ERROR'
  | 'WEBHOOK_INVALID_SIGNATURE'
  | 'WEBHOOK_REPLAY_DETECTED'
  | 'TRANSACTION_NOT_FOUND'
  | 'TRANSACTION_FAILED'
  | 'CURRENCY_UNSUPPORTED'
  | 'RATE_LIMITED'
  | 'UNKNOWN';

export interface PaymentAfricaErrorOptions {
  code: ErrorCode;
  message: string;
  provider?: 'paystack' | 'flutterwave' | 'internal';
  statusCode?: number;
  raw?: unknown;
  retryable?: boolean;
  cause?: unknown;
}

export class PaymentAfricaError extends Error {
  public readonly code: ErrorCode;
  public readonly provider: 'paystack' | 'flutterwave' | 'internal';
  public readonly statusCode: number | undefined;
  public readonly raw: unknown;
  public readonly retryable: boolean;

  constructor(options: PaymentAfricaErrorOptions) {
    super(options.message);
    this.code = options.code;
    this.name = this.constructor.name;
    this.provider = options.provider ?? 'internal';
    this.statusCode = options.statusCode;
    this.raw = options.raw;
    this.retryable = options.retryable ?? false;

    if (options.cause) {
      (this as Error).cause = options.cause;
    }

    if (typeof (Error as any).captureStackTrace === 'function') {
      (Error as any).captureStackTrace(this, this.constructor);
    }
  }

  toJSON(includeRaw = false): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      provider: this.provider,
      statusCode: this.statusCode,
      retryable: this.retryable,
      ...(includeRaw ? { raw: this.raw } : {}),
    };
  }
}

export class ConfigError extends PaymentAfricaError {
  constructor(message: string, options: Omit<PaymentAfricaErrorOptions, 'code' | 'message'> = {}) {
    super({ code: 'CONFIG_INVALID', message, ...options });
  }
}

export class NetworkError extends PaymentAfricaError {
  constructor(message: string, cause?: unknown) {
    super({ code: 'NETWORK_ERROR', message, provider: 'internal', retryable: true, cause });
  }
}

export class TimeoutError extends PaymentAfricaError {
  constructor(message: string, options: Omit<PaymentAfricaErrorOptions, 'code' | 'message'> = {}) {
    super({ code: 'TIMEOUT', message, retryable: true, ...options });
  }
}

export class ProviderError extends PaymentAfricaError {
  constructor(options: Omit<PaymentAfricaErrorOptions, 'code'>) {
    const retryable =
      options.retryable ??
      (options.statusCode !== undefined &&
        (options.statusCode >= 500 || options.statusCode === 429));
    super({ code: 'PROVIDER_ERROR', retryable, ...options });
  }
}

export class AuthenticationError extends PaymentAfricaError {
  constructor(provider: 'paystack' | 'flutterwave', message = 'Authentication failed') {
    super({
      code: 'AUTHENTICATION_FAILED',
      message,
      provider,
      retryable: false,
    });
  }
}

export class ValidationError extends PaymentAfricaError {
  constructor(
    message: string,
    options: Omit<PaymentAfricaErrorOptions, 'code' | 'message' | 'retryable'> = {},
  ) {
    super({ code: 'VALIDATION_ERROR', message, ...options, retryable: false });
  }
}

export class WebhookSignatureError extends PaymentAfricaError {
  constructor(provider: 'paystack' | 'flutterwave', message = 'Webhook signature mismatch') {
    super({
      code: 'WEBHOOK_INVALID_SIGNATURE',
      message,
      provider,
      retryable: false,
    });
  }
}

export class RateLimitError extends PaymentAfricaError {
  constructor(provider: 'paystack' | 'flutterwave', retryAfter?: number) {
    super({
      code: 'RATE_LIMITED',
      message: `Rate limit exceeded for ${provider} ${retryAfter ? `(retry after ${retryAfter} seconds)` : ''}`,
      retryable: true,
      statusCode: 429,
      provider,
    });
  }
}
