import { ValidationError } from '../core/errors';
import type { IdempotencyStore } from '../utils/idempotency';
import type { Logger } from '../core/logger';
import { silentLogger } from '../core/logger';
import type { MinorUnits, NormalizedTransaction, PaymentProvider } from '../types';

export interface VerifyOptions {
  expectedAmount?: MinorUnits;
  expectedCurrency?: string;
  idempotencyTtlMs?: number;
  idempotencyKey?: string;
}

export interface ReconciliationResult {
  transaction: NormalizedTransaction;
  amountMatches: boolean;
  currencyMatches: boolean;
  fromCache: boolean;
}

export class AmountMismatchError extends Error {
  public readonly expected: MinorUnits;
  public readonly actual: MinorUnits;
  public readonly currency: string;
  constructor(expected: MinorUnits, actual: MinorUnits, currency: string) {
    super(
      `Amount mismatch: expected ${expected} ${currency}, ` +
        `but provider reports ${actual} ${currency}`,
    );
    this.name = 'AmountMismatchError';
    this.expected = expected;
    this.actual = actual;
    this.currency = currency;
  }
}

export class CurrencyMismatchError extends Error {
  public readonly expected: string;
  public readonly actual: string;
  constructor(expected: string, actual: string) {
    super(`Currency mismatch: expected ${expected}, but provider reports ${actual}`);
    this.name = 'CurrencyMismatchError';
    this.expected = expected;
    this.actual = actual;
  }
}

export interface VerifierOptions {
  provider: PaymentProvider;
  store?: IdempotencyStore;
  logger?: Logger;
  defaultTtlMs?: number;
}

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24h

export class Verifier {
  private readonly provider: PaymentProvider;
  private readonly store: IdempotencyStore | undefined;
  private readonly logger: Logger;
  private readonly defaultTtlMs: number;

  constructor(opts: VerifierOptions) {
    this.provider = opts.provider;
    this.store = opts.store;
    this.logger = opts.logger ?? silentLogger;
    this.defaultTtlMs = opts.defaultTtlMs ?? DEFAULT_TTL_MS;
  }

  async verify(reference: string, opts: VerifyOptions = {}): Promise<ReconciliationResult> {
    if (!reference) throw new ValidationError('Verifier: reference is required.');

    const cacheKey = opts.idempotencyKey ?? `verify:${this.provider.name}:${reference}`;
    const ttl = opts.idempotencyTtlMs ?? this.defaultTtlMs;

    // 1. Try cache.
    if (this.store) {
      const cached = await this.store.get<NormalizedTransaction>(cacheKey);
      if (cached) {
        this.logger.debug('verify cache hit', {
          reference,
          provider: this.provider.name,
        });
        return this.reconcile(cached.value, opts, true);
      }
    }

    // 2. Live verify.
    const tx = await this.provider.verifyTransaction(reference);
    this.logger.debug('verify live', {
      reference,
      provider: this.provider.name,
      status: tx.status,
    });

    // 3. Cache terminal results only.
    if (this.store && (tx.status === 'success' || tx.status === 'failed')) {
      await this.store.set(cacheKey, tx, ttl);
    }

    return this.reconcile(tx, opts, false);
  }

  private reconcile(
    tx: NormalizedTransaction,
    opts: VerifyOptions,
    fromCache: boolean,
  ): ReconciliationResult {
    const amountMatches =
      opts.expectedAmount === undefined ? true : opts.expectedAmount === tx.amount;
    const currencyMatches =
      opts.expectedCurrency === undefined
        ? true
        : opts.expectedCurrency.toUpperCase() === tx.currency.toUpperCase();

    // Only enforce strict mismatches on successful transactions.
    if (tx.status === 'success') {
      if (!currencyMatches) {
        throw new CurrencyMismatchError(opts.expectedCurrency as string, tx.currency);
      }
      if (!amountMatches) {
        throw new AmountMismatchError(opts.expectedAmount as MinorUnits, tx.amount, tx.currency);
      }
    }

    return { transaction: tx, amountMatches, currencyMatches, fromCache };
  }
}
