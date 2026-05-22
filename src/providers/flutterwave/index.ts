import { ProviderError, ValidationError } from '../../core/errors';
import { HttpClient, IHttpClient } from '../../core/http';
import type { Logger } from '../../core/logger';
import type {
  InitializeTransactionParams,
  InitializeTransactionResult,
  NormalizedRefund,
  NormalizedTransaction,
  PaymentProvider,
  ProviderName,
  RefundParams,
} from '../../types';
import {
  mapChannelsToFlutterwave,
  minorToMajor,
  normalizeRefund,
  normalizeTransaction,
} from './normalize';
import type {
  FlutterwaveEnvelope,
  FlutterwavePaymentInitData,
  FlutterwaveRefundData,
  FlutterwaveTransaction,
} from './types';

export interface FlutterwaveClientOptions {
  secretKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  http?: { maxRetries?: number; baseDelayMs?: number };
  logger?: Logger;
  httpClient?: IHttpClient;
}

const DEFAULT_BASE_URL = 'https://api.flutterwave.com/v3';

export class Flutterwave implements PaymentProvider {
  public readonly name: ProviderName = 'flutterwave';
  private readonly http: IHttpClient;

  constructor(opts: FlutterwaveClientOptions) {
    if (!opts.secretKey) {
      throw new ValidationError('Flutterwave: secretKey is required.');
    }
    this.http =
      opts.httpClient ??
      new HttpClient({
        baseUrl: opts.baseUrl ?? DEFAULT_BASE_URL,
        secretKey: opts.secretKey,
        provider: 'flutterwave',
        timeoutMs: opts.timeoutMs ?? 30_000,
        maxRetries: opts.http?.maxRetries ?? 3,
        baseDelayMs: opts.http?.baseDelayMs ?? 500,
        logger: opts.logger ?? { debug() {}, info() {}, warn() {}, error() {} },
      });
  }

  async initializeTransaction(
    params: InitializeTransactionParams,
  ): Promise<InitializeTransactionResult> {
    this.validateInit(params);

    const body: Record<string, unknown> = {
      tx_ref: params.reference,
      amount: minorToMajor(params.amount),
      currency: params.currency,
      customer: {
        email: params.email,
        ...(params.customer?.firstName || params.customer?.lastName
          ? {
              name: [params.customer?.firstName, params.customer?.lastName]
                .filter(Boolean)
                .join(' '),
            }
          : {}),
        ...(params.customer?.phone ? { phonenumber: params.customer.phone } : {}),
      },
    };
    if (params.callbackUrl) body['redirect_url'] = params.callbackUrl;
    if (params.metadata) body['meta'] = params.metadata;

    const payment_options = mapChannelsToFlutterwave(params.channels);
    if (payment_options) body['payment_options'] = payment_options;

    const res = await this.http.request<FlutterwaveEnvelope<FlutterwavePaymentInitData>>({
      method: 'POST',
      path: '/payments',
      body,
      idempotencyKey: params.reference,
    });

    if (res.data.status !== 'success') {
      throw new ProviderError({
        message: res.data.message ?? 'Flutterwave: payment initialization failed',
        provider: 'flutterwave',
        statusCode: res.status,
        raw: res.data,
      });
    }

    return {
      provider: 'flutterwave',
      authorizationUrl: res.data.data.link,
      accessCode: params.reference, //use the tx_ref as flutterwave doesn't return a unique reference for the transaction
      reference: params.reference,
    };
  }

  async verifyTransaction(reference: string): Promise<NormalizedTransaction> {
    if (!reference) throw new ValidationError('Flutterwave: reference is required.');

    const res = await this.http.request<FlutterwaveEnvelope<FlutterwaveTransaction>>({
      method: 'GET',
      path: '/transactions/verify_by_reference',
      query: { tx_ref: reference },
    });

    if (res.data.status !== 'success') {
      throw new ProviderError({
        message: res.data.message ?? 'Flutterwave: verification failed',
        provider: 'flutterwave',
        statusCode: res.status,
        raw: res.data,
      });
    }

    return normalizeTransaction(res.data.data);
  }

  async refund(params: RefundParams): Promise<NormalizedRefund> {
    if (!params.reference) throw new ValidationError('Flutterwave: reference is required.');

    // Look up the numeric id via verify.
    const verifyRes = await this.http.request<FlutterwaveEnvelope<FlutterwaveTransaction>>({
      method: 'GET',
      path: '/transactions/verify_by_reference',
      query: { tx_ref: params.reference },
    });
    if (verifyRes.data.status !== 'success') {
      throw new ProviderError({
        message: `Flutterwave: could not look up transaction ${params.reference}`,
        provider: 'flutterwave',
        statusCode: verifyRes.status,
        raw: verifyRes.data,
      });
    }

    const txId = verifyRes.data.data.id;
    const currency = verifyRes.data.data.currency;

    const body: Record<string, unknown> = {};
    if (params.amount !== undefined) body['amount'] = minorToMajor(params.amount);
    if (params.reason) body['comments'] = params.reason;

    const res = await this.http.request<FlutterwaveEnvelope<FlutterwaveRefundData>>({
      method: 'POST',
      path: `/transactions/${txId}/refund`,
      body,
    });

    return normalizeRefund(res.data.data, params.reference, currency);
  }

  private validateInit(params: InitializeTransactionParams): void {
    if (!params.reference) throw new ValidationError('Flutterwave: reference is required.');
    if (!params.email) throw new ValidationError('Flutterwave: email is required.');
    if (!params.currency) throw new ValidationError('Flutterwave: currency is required.');
    if (!Number.isInteger(params.amount) || params.amount <= 0) {
      throw new ValidationError('Flutterwave: amount must be a positive integer in minor units.');
    }
  }
}
