export interface PaystackEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

export interface PaystackInitializeData {
  authorization_url: string;
  access_code: string;
  reference: string;
}

export interface PaystackTransaction {
  id: number;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  gateway_response: string;
  paid_at: string | null;
  created_at: string;
  channel: string;
  customer: {
    id: number;
    email: string;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
  };
  authorization?: {
    last4: string;
    bank: string;
    card_type: string;
  };
  metadata: Record<string, unknown> | string | null;
}

export interface PaystackRefundData {
  id: number;
  transaction: {
    reference: string;
  };
  amount: number;
  currency: string;
  status: string;
}
