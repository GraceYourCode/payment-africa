export interface FlutterwaveEnvelope<T> {
  status: 'success' | 'error';
  message: string;
  data: T;
}

export interface FlutterwavePaymentInitData {
  link: string;
}

export interface FlutterwaveTransaction {
  id: number;
  tx_ref: string;
  flw_ref: string;
  amount: number; // in MAJOR units (e.g. 500.00)
  currency: string;
  charged_amount: number;
  app_fee: number;
  merchant_fee: number;
  processor_response: string;
  status: string;
  payment_type: string;
  created_at: string;
  customer: {
    id: number;
    name: string | null;
    phone_number: string | null;
    email: string;
    created_at: string;
  };
  meta: Record<string, unknown> | null;
}

export interface FlutterwaveRefundData {
  id: number;
  amount_refunded: number;
  status: string;
  tx_id?: number;
  flw_ref?: string;
  created_at: string;
}
