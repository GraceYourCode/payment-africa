// ISO 4217 currency code (NGN, GHS, KES, USD, ZAR, etc)
export type Currency = string;

export type ProviderName = 'paystack' | 'flutterwave';

export type MinorUnits = number;

export type Channel =
  | 'card'
  | 'bank'
  | 'ussd'
  | 'qr'
  | 'mobile_money'
  | 'bank_transfer'
  | 'eft'
  | 'credit';

export type TransactionStatus =
  | 'pending'
  | 'success'
  | 'failed'
  | 'abandoned'
  | 'reversed'
  | 'refunded';

export interface CustomerInfo {
  email: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
}

export interface InitializeTransactionParams {
  reference: string;
  amount: MinorUnits;
  currency: Currency;
  email: string;
  callbackUrl?: string; //url to redirect user after payment
  customer?: Omit<CustomerInfo, 'email'>;
  channels?: Channel[];
  metadata?: Record<string, unknown>;
}

export interface InitializeTransactionResult {
  provider: ProviderName;
  authorizationUrl: string; // url to redirect uder to complete payment
  accessCode: string; //provider reference for the transaction
  reference: string;
}

export interface NormalizedTransaction {
  provider: ProviderName;
  reference: string;
  status: TransactionStatus;
  amount: MinorUnits;
  currency: Currency;
  paidAt: string | undefined;
  customer: CustomerInfo;
  processorResponse: string | undefined;
  metadata: Record<string, unknown> | undefined;
  raw: unknown; // raw response from provider for debugging
}

export interface RefundParams {
  reference: string;
  /** Partial refund amount in MINOR UNITS. Omit for full refund. */
  amount?: MinorUnits;
  reason?: string;
}

export interface NormalizedRefund {
  provider: ProviderName;
  reference: string;
  refundId: string;
  status: 'pending' | 'processed' | 'failed';
  amount: MinorUnits;
  currency: Currency;
  raw: unknown;
}

export interface PaymentProvider {
  readonly name: ProviderName;

  initializeTransaction(params: InitializeTransactionParams): Promise<InitializeTransactionResult>;

  verifyTransaction(reference: string): Promise<NormalizedTransaction>;

  refund(params: RefundParams): Promise<NormalizedRefund>;
}
