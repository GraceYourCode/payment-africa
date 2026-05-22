import type {
  Channel,
  CustomerInfo,
  NormalizedRefund,
  NormalizedTransaction,
  TransactionStatus,
} from '../../types';
import type { PaystackRefundData, PaystackTransaction } from './types';

const CHANNEL_TO_PAYSTACK: Record<Channel, string | null> = {
  card: 'card',
  bank: 'bank',
  ussd: 'ussd',
  qr: 'qr',
  mobile_money: 'mobile_money',
  bank_transfer: 'bank_transfer',
  eft: 'eft',
  credit: null, // paystack doesn't have a credit property, hence it is set to null
};

export function mapChannelsToPaystack(channels: Channel[] | undefined): string[] | undefined {
  if (!channels) return undefined;
  const out = channels.map((c) => CHANNEL_TO_PAYSTACK[c]).filter((c): c is string => c !== null);
  return out.length > 0 ? out : undefined;
}

export function normalizeStatus(paystackStatus: string): TransactionStatus {
  switch (paystackStatus) {
    case 'success':
      return 'success';
    case 'failed':
      return 'failed';
    case 'abandoned':
      return 'abandoned';
    case 'reversed':
      return 'reversed';
    case 'pending':
    case 'ongoing':
    case 'queued':
      return 'pending';
    default:
      return 'pending';
  }
}

export function normalizeTransaction(tx: PaystackTransaction): NormalizedTransaction {
  const customer: CustomerInfo = { email: tx.customer.email };
  if (tx.customer.first_name) customer.firstName = tx.customer.first_name;
  if (tx.customer.last_name) customer.lastName = tx.customer.last_name;
  if (tx.customer.phone) customer.phone = tx.customer.phone;

  // if metadata has been stringified, parse it.
  let metadata: Record<string, unknown> | undefined;
  if (typeof tx.metadata === 'string') {
    try {
      metadata = JSON.parse(tx.metadata) as Record<string, unknown>;
    } catch {
      metadata = { _raw: tx.metadata };
    }
  } else if (tx.metadata && typeof tx.metadata === 'object') {
    metadata = tx.metadata;
  } else {
    metadata = undefined;
  }

  return {
    provider: 'paystack',
    reference: tx.reference,
    status: normalizeStatus(tx.status),
    amount: tx.amount,
    currency: tx.currency,
    paidAt: tx.paid_at ?? undefined,
    customer,
    processorResponse: tx.gateway_response ?? undefined,
    metadata,
    raw: tx,
  };
}

export function normalizeRefund(refund: PaystackRefundData): NormalizedRefund {
  let status: NormalizedRefund['status'];
  switch (refund.status) {
    case 'processed':
      status = 'processed';
      break;
    case 'failed':
      status = 'failed';
      break;
    default:
      status = 'pending';
  }
  return {
    provider: 'paystack',
    reference: refund.transaction.reference,
    refundId: String(refund.id),
    status,
    amount: refund.amount,
    currency: refund.currency,
    raw: refund,
  };
}
