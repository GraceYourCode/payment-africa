import { ValidationError } from '../../core/errors';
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
import { mapChannelsToPaystack, normalizeRefund, normalizeTransaction } from './normalize';
import type {
  PaystackEnvelope,
  PaystackInitializeData,
  PaystackRefundData,
  PaystackTransaction,
} from './types';

export interface PaystackClientOptions {
  secretKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  http?: { maxRetries?: number; baseDelayMs?: number };
  logger?: Logger;
  httpClient?: IHttpClient;
}

const DEFAULT_BASE_URL = 'https://api.paystack.co';

export class Paystack implements PaymentProvider {
  public readonly name: ProviderName = 'paystack';
  private readonly http: IHttpClient;

  constructor(opts: PaystackClientOptions) {
    if (!opts.secretKey) {
      throw new ValidationError('Paystack: secretKey is required.');
    }
    this.http =
      opts.httpClient ??
      new HttpClient({
        baseUrl: opts.baseUrl ?? DEFAULT_BASE_URL,
        secretKey: opts.secretKey,
        provider: 'paystack',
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
      reference: params.reference,
      amount: params.amount,
      currency: params.currency,
      email: params.email,
    };
    if (params.callbackUrl) body['callback_url'] = params.callbackUrl;
    if (params.metadata) body['metadata'] = params.metadata;
    if (params.customer?.firstName) body['first_name'] = params.customer.firstName;
    if (params.customer?.lastName) body['last_name'] = params.customer.lastName;
    if (params.customer?.phone) body['phone'] = params.customer.phone;

    const channels = mapChannelsToPaystack(params.channels);
    if (channels) body['channels'] = channels;

    const res = await this.http.request<PaystackEnvelope<PaystackInitializeData>>({
      method: 'POST',
      path: '/transaction/initialize',
      body,
      idempotencyKey: params.reference,
    });

    const data = res.data.data;
    return {
      provider: 'paystack',
      authorizationUrl: data.authorization_url,
      accessCode: data.access_code,
      reference: data.reference,
    };
  }

  //verify the transaction reference
  async verifyTransaction(reference: string): Promise<NormalizedTransaction> {
    if (!reference) throw new ValidationError('Paystack: reference is required.');
    const res = await this.http.request<PaystackEnvelope<PaystackTransaction>>({
      method: 'GET',
      path: `/transaction/verify/${encodeURIComponent(reference)}`,
    });
    return normalizeTransaction(res.data.data);
  }

  // initiate refund, pass amount for partial refund or omit for full refund
  async refund(params: RefundParams): Promise<NormalizedRefund> {
    if (!params.reference) throw new ValidationError('Paystack: reference is required.');
    const body: Record<string, unknown> = { transaction: params.reference };
    if (params.amount !== undefined) body['amount'] = params.amount;
    if (params.reason) body['merchant_note'] = params.reason;

    const res = await this.http.request<PaystackEnvelope<PaystackRefundData>>({
      method: 'POST',
      path: '/refund',
      body,
    });
    return normalizeRefund(res.data.data);
  }

  async listTransactions(
    opts: {
      perPage?: number;
      page?: number;
      status?: 'success' | 'failed' | 'abandoned';
      from?: string; // ISO date
      to?: string;
    } = {},
  ): Promise<NormalizedTransaction[]> {
    const res = await this.http.request<PaystackEnvelope<PaystackTransaction[]>>({
      method: 'GET',
      path: '/transaction',
      query: {
        perPage: opts.perPage,
        page: opts.page,
        status: opts.status,
        from: opts.from,
        to: opts.to,
      },
    });
    return res.data.data.map(normalizeTransaction);
  }

  private validateInit(params: InitializeTransactionParams): void {
    if (!params.reference) throw new ValidationError('Paystack: reference is required.');
    if (!params.email) throw new ValidationError('Paystack: email is required.');
    if (!params.currency) throw new ValidationError('Paystack: currency is required.');
    if (!Number.isInteger(params.amount) || params.amount <= 0) {
      throw new ValidationError('Paystack: amount must be a positive integer in minor units.');
    }
  }
}
