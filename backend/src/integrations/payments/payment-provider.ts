export interface ProviderOrderInput {
  providerOrderId: string;
  amountPaise: number;
  currency: 'INR';
  customer: { id: string; name: string; email: string; phone: string };
  idempotencyKey: string;
}
export interface ProviderOrderResult {
  providerOrderId: string;
  paymentSessionId: string;
  amountPaise: number;
  currency: 'INR';
  status: string;
}
export interface ProviderPaymentResult {
  providerOrderId: string;
  providerPaymentId: string;
  amountPaise: number;
  currency: string;
  status: string;
  occurredAt: Date;
}
export interface ProviderRefundInput {
  providerOrderId: string;
  providerPaymentId: string;
  refundReference: string;
  amountPaise: number;
  currency: 'INR';
  note: string;
}
export interface ProviderRefundResult {
  providerRefundId: string;
  amountPaise: number;
  currency: string;
  status: string;
  occurredAt: Date;
}
export interface GatewayProvider {
  createOrder(input: ProviderOrderInput): Promise<ProviderOrderResult>;
  getPayments(providerOrderId: string): Promise<ProviderPaymentResult[]>;
  createRefund?(input: ProviderRefundInput): Promise<ProviderRefundResult>;
  getRefund?(providerOrderId: string, providerRefundId: string): Promise<ProviderRefundResult>;
}
