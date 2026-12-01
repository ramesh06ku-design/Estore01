import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import type { GatewayProvider, ProviderOrderInput, ProviderOrderResult, ProviderPaymentResult, ProviderRefundInput, ProviderRefundResult } from './payment-provider.js';

const orderSchema = z.object({ id: z.string(), amount: z.number().int(), currency: z.string(), status: z.string() }).passthrough();
const paymentsSchema = z.object({ items: z.array(z.object({
  id: z.string(), order_id: z.string(), amount: z.number().int(), currency: z.string(), status: z.string(), created_at: z.number(),
}).passthrough()) }).passthrough();
const refundSchema = z.object({ id: z.string(), amount: z.number().int(), currency: z.string(), status: z.string(), created_at: z.number() }).passthrough();

export class RazorpayProvider implements GatewayProvider {
  constructor(private readonly fetcher: typeof fetch = fetch) {}
  private authorization(): string {
    if (env.RAZORPAY_ENABLED !== 'true' || !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) throw new AppError(503, 'Razorpay is disabled', 'PAYMENT_METHOD_DISABLED');
    return `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`;
  }
  async createOrder(input: ProviderOrderInput): Promise<ProviderOrderResult> {
    const response = await this.fetcher('https://api.razorpay.com/v1/orders', {
      method: 'POST', headers: { authorization: this.authorization(), 'content-type': 'application/json' },
      body: JSON.stringify({ amount: input.amountPaise, currency: input.currency, receipt: input.providerOrderId.slice(0, 40), notes: { estore_order: input.providerOrderId } }),
    });
    if (!response.ok) throw new AppError(502, 'Razorpay order creation failed', 'PAYMENT_PROVIDER_ERROR');
    const result = orderSchema.parse(await response.json());
    return { providerOrderId: result.id, paymentSessionId: result.id, amountPaise: result.amount, currency: result.currency as 'INR', status: result.status };
  }
  async getPayments(providerOrderId: string): Promise<ProviderPaymentResult[]> {
    const response = await this.fetcher(`https://api.razorpay.com/v1/orders/${encodeURIComponent(providerOrderId)}/payments`, { headers: { authorization: this.authorization() } });
    if (!response.ok) throw new AppError(502, 'Razorpay status lookup failed', 'PAYMENT_PROVIDER_ERROR');
    return paymentsSchema.parse(await response.json()).items.map((payment) => ({
      providerOrderId: payment.order_id, providerPaymentId: payment.id, amountPaise: payment.amount,
      currency: payment.currency, status: payment.status, occurredAt: new Date(payment.created_at * 1000),
    }));
  }
  async createRefund(input: ProviderRefundInput): Promise<ProviderRefundResult> {
    const response = await this.fetcher(`https://api.razorpay.com/v1/payments/${encodeURIComponent(input.providerPaymentId)}/refund`, {
      method: 'POST', headers: { authorization: this.authorization(), 'content-type': 'application/json', 'x-refund-idempotency': input.refundReference },
      body: JSON.stringify({ amount: input.amountPaise, speed: 'normal', receipt: input.refundReference.slice(0, 40), notes: { estore_refund: input.refundReference } }),
    });
    if (!response.ok) throw new AppError(502, 'Razorpay refund creation failed', 'REFUND_PROVIDER_ERROR');
    const result = refundSchema.parse(await response.json());
    return { providerRefundId: result.id, amountPaise: result.amount, currency: result.currency, status: result.status, occurredAt: new Date(result.created_at * 1000) };
  }
  async getRefund(_providerOrderId: string, providerRefundId: string): Promise<ProviderRefundResult> {
    const response = await this.fetcher(`https://api.razorpay.com/v1/refunds/${encodeURIComponent(providerRefundId)}`, { headers: { authorization: this.authorization() } });
    if (!response.ok) throw new AppError(502, 'Razorpay refund status lookup failed', 'REFUND_PROVIDER_ERROR');
    const result = refundSchema.parse(await response.json());
    return { providerRefundId: result.id, amountPaise: result.amount, currency: result.currency, status: result.status, occurredAt: new Date(result.created_at * 1000) };
  }
}

export function verifyRazorpayWebhook(rawBody: Buffer, signature: string, secret = env.RAZORPAY_WEBHOOK_SECRET): boolean {
  if (!secret || !/^[a-f\d]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const supplied = Buffer.from(signature, 'hex');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export const razorpayProvider = new RazorpayProvider();
