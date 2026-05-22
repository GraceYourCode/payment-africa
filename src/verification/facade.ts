import { ValidationError } from '../core/errors';
import type { Logger } from '../core/logger';
import { silentLogger } from '../core/logger';
import { Flutterwave } from '../providers/flutterwave';
import type { FlutterwaveClientOptions } from '../providers/flutterwave';
import { Paystack } from '../providers/paystack';
import type { PaystackClientOptions } from '../providers/paystack';
import type {
  InitializeTransactionParams,
  InitializeTransactionResult,
  NormalizedRefund,
  PaymentProvider,
  ProviderName,
  RefundParams,
} from '../types';
import { IdempotencyStore } from '../utils/idempotency';
import {
  AmountMismatchError,
  CurrencyMismatchError,
  Verifier,
  type ReconciliationResult,
  type VerifyOptions,
} from './verifier';

export interface PaymentAfricaOptions {
  paystack?: PaystackClientOptions;
  flutterwave?: FlutterwaveClientOptions;
  idempotencyStore?: IdempotencyStore;
  logger?: Logger;
  referencePrefixes?: Partial<Record<ProviderName, string>>;
}

export interface InitializeOptions {
  provider?: ProviderName;
}

export class PaymentAfrica {
  public readonly paystack: Paystack | undefined;
  public readonly flutterwave: Flutterwave | undefined;
  private readonly logger: Logger;
  private readonly store: IdempotencyStore | undefined;
  private readonly prefixes: Partial<Record<ProviderName, string>>;
  private readonly verifiers: Partial<Record<ProviderName, Verifier>> = {};

  constructor(opts: PaymentAfricaOptions) {
    if (!opts.paystack && !opts.flutterwave) {
      throw new ValidationError(
        'PaymentAfrica: at least one provider (paystack or flutterwave) must be configured.',
      );
    }

    this.logger = opts.logger ?? silentLogger;
    this.store = opts.idempotencyStore;
    this.prefixes = opts.referencePrefixes ?? {};

    if (opts.paystack) {
      this.paystack = new Paystack({ ...opts.paystack, logger: this.logger });
      this.verifiers.paystack = new Verifier({
        provider: this.paystack,
        ...(this.store ? { store: this.store } : {}),
        logger: this.logger,
      });
    }

    if (opts.flutterwave) {
      this.flutterwave = new Flutterwave({ ...opts.flutterwave, logger: this.logger });
      this.verifiers.flutterwave = new Verifier({
        provider: this.flutterwave,
        ...(this.store ? { store: this.store } : {}),
        logger: this.logger,
      });
    }
  }

  async initializeTransaction(
    params: InitializeTransactionParams,
    opts: InitializeOptions = {},
  ): Promise<InitializeTransactionResult> {
    const provider = this.resolveProvider(opts.provider, params.reference);
    const prefix = this.prefixes[provider.name];
    const reference =
      prefix && !params.reference.startsWith(prefix)
        ? `${prefix}${params.reference}`
        : params.reference;
    return provider.initializeTransaction({ ...params, reference });
  }

  async verifyTransaction(
    reference: string,
    opts: VerifyOptions & { provider?: ProviderName } = {},
  ): Promise<ReconciliationResult> {
    const provider = this.resolveProvider(opts.provider, reference);
    const verifier = this.verifiers[provider.name];
    if (!verifier) {
      // Should be impossible given resolveProvider, but TS doesn't know.
      throw new ValidationError(`No verifier configured for ${provider.name}.`);
    }
    return verifier.verify(reference, opts);
  }

  async refund(
    params: RefundParams,
    opts: { provider?: ProviderName } = {},
  ): Promise<NormalizedRefund> {
    const provider = this.resolveProvider(opts.provider, params.reference);
    return provider.refund(params);
  }

  private resolveProvider(
    hint: ProviderName | undefined,
    reference: string | undefined,
  ): PaymentProvider {
    if (hint) {
      const p = this.getProvider(hint);
      if (!p) throw new ValidationError(`Provider ${hint} is not configured.`);
      return p;
    }

    if (reference) {
      for (const [name, prefix] of Object.entries(this.prefixes) as Array<[ProviderName, string]>) {
        if (prefix && reference.startsWith(prefix)) {
          const p = this.getProvider(name);
          if (p) return p;
        }
      }
    }

    if (this.paystack && !this.flutterwave) return this.paystack;
    if (this.flutterwave && !this.paystack) return this.flutterwave;

    throw new ValidationError(
      'PaymentAfrica: cannot determine provider — supply { provider } or configure referencePrefixes.',
    );
  }

  private getProvider(name: ProviderName): PaymentProvider | undefined {
    if (name === 'paystack') return this.paystack;
    if (name === 'flutterwave') return this.flutterwave;
    return undefined;
  }
}

export {
  Verifier,
  AmountMismatchError,
  CurrencyMismatchError,
  type ReconciliationResult,
  type VerifyOptions,
};
