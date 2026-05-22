import type {
  Channel,
  CustomerInfo,
  MinorUnits,
  NormalizedRefund,
  NormalizedTransaction,
  TransactionStatus,
} from '../../types';
import type { FlutterwaveRefundData, FlutterwaveTransaction } from './types';

const CHANNEL_TO_FLW: Record<Channel, string | null> = {
  card: 'card',
  bank: 'account',
  ussd: 'ussd',
  qr: 'qr',
  mobile_money: 'mobilemoney',
  bank_transfer: 'banktransfer',
  eft: 'eft',
  credit: 'credit',
};

export function mapChannelsToFlutterwave(channels: Channel[] | undefined): string | undefined {
  if (!channels) return undefined;
  const mapped = channels.map((c) => CHANNEL_TO_FLW[c]).filter((c): c is string => c !== null);
  return mapped.length > 0 ? mapped.join(',') : undefined;
}

//convert minor units to major units for flutterwave responses
export function minorToMajor(amount: MinorUnits): number {
  return Math.round(amount) / 100;
}

// parse flutterwave major responses back to minor units
export function majorToMinor(amount: number): MinorUnits {
  return Math.round(amount * 100);
}

export function normalizeStatus(flwStatus: string): TransactionStatus {
  switch (flwStatus) {
    case 'successful':
    case 'success':
      return 'success';
    case 'failed':
      return 'failed';
    case 'cancelled':
    case 'abandoned':
      return 'abandoned';
    case 'reversed':
      return 'reversed';
    case 'pending':
    case 'queued':
      return 'pending';
    default:
      return 'pending';
  }
}

export function normalizeTransaction(tx: FlutterwaveTransaction): NormalizedTransaction {
  const name = tx.customer.name ?? '';
  const [firstName, ...rest] = name.split(' ');
  const lastName = rest.length > 0 ? rest.join(' ') : '';

  const customer: CustomerInfo = { email: tx.customer.email };
  if (firstName) customer.firstName = firstName;
  if (lastName) customer.lastName = lastName;
  if (tx.customer.phone_number) customer.phone = tx.customer.phone_number;

  return {
    provider: 'flutterwave',
    reference: tx.tx_ref,
    status: normalizeStatus(tx.status),
    amount: majorToMinor(tx.amount),
    currency: tx.currency,
    paidAt: tx.created_at ?? undefined,
    customer,
    processorResponse: tx.processor_response ?? undefined,
    metadata: tx.meta ?? undefined,
    raw: tx,
  };
}

export function normalizeRefund(
  refund: FlutterwaveRefundData,
  reference: string,
  currency: string,
): NormalizedRefund {
  let status: NormalizedRefund['status'];
  switch (refund.status) {
    case 'completed':
    case 'success':
    case 'successful':
      status = 'processed';
      break;
    case 'failed':
      status = 'failed';
      break;
    default:
      status = 'pending';
  }
  return {
    provider: 'flutterwave',
    reference,
    refundId: String(refund.id),
    status,
    amount: majorToMinor(refund.amount_refunded),
    currency,
    raw: refund,
  };
}
