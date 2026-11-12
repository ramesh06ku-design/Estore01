import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import type { GatewayProvider, ProviderOrderInput, ProviderOrderResult, ProviderPaymentResult } from './payment-provider.js';

const orderResponseSchema = z.object({
  order_id: z.string(), order_amount: z.number(), order_currency: z.string(),
  payment_session_id: z.string(), order_status: z.string(),
}).passthrough();
const paymentResponseSchema = z.array(z.object({
  cf_payment_id: z.union([z.string(), z.number()]), order_id: z.string(),
  payment_amount: z.number().optional(), order_amount: z.number(),
  payment_currency: z.string().optional(), order_currency: z.string(), payment_status: z.string(),
  payment_time: z.string().optional(),
}).passthrough());

function paise(value: number): number {
  const result = Math.round(value * 100);
  if (!Number.isSafeInteger(result) || result < 0) throw new AppError(502, 'Provider returned an invalid amount', 'PROVIDER_RESPONSE_INVALID');
  return result;
}

export class CashfreeProvider implements GatewayProvider {
  private readonly baseUrl: string;
  constructor(private readonly fetcher: typeof fetch = fetch) {
    this.baseUrl = env.CASHFREE_ENVIRONMENT === 'production' ? 'https://api.cashfree.com' : 'https://sandbox.cashfree.com';
  }
  private headers(idempotencyKey?: string): Record<string, string> {
    if (!env.CASHFREE_CLIENT_ID || !env.CASHFREE_CLIENT_SECRET) throw new AppError(503, 'Cashfree is not configured', 'PAYMENT_PROVIDER_NOT_CONFIGURED');
    return {
      'content-type': 'application/json', 'x-api-version': env.CASHFREE_API_VERSION,
      'x-client-id': env.CASHFREE_CLIENT_ID, 'x-client-secret': env.CASHFREE_CLIENT_SECRET,
      ...(idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : {}),
    };
  }
  async createOrder(input: ProviderOrderInput): Promise<ProviderOrderResult> {
    const response = await this.fetcher(`${this.baseUrl}/pg/orders`, {
      method: 'POST', headers: this.headers(input.idempotencyKey), body: JSON.stringify({
        order_id: input.providerOrderId, order_amount: input.amountPaise / 100, order_currency: input.currency,
        customer_details: {
          customer_id: input.customer.id, customer_name: input.customer.name,
          customer_email: input.customer.email, customer_phone: input.customer.phone,
        },
        order_meta: {
          return_url: `${env.PUBLIC_APP_URL}/payment/return?order_id={order_id}`,
          notify_url: `${env.PUBLIC_API_URL}/api/v1/provider/cashfree/webhook`, payment_methods: 'upi',
        }, order_note: 'EStore Website order payment',
      }),
    });
    if (!response.ok) throw new AppError(502, 'Cashfree order creation failed', 'PAYMENT_PROVIDER_ERROR');
    const result = orderResponseSchema.parse(await response.json());
    return { providerOrderId: result.order_id, paymentSessionId: result.payment_session_id, amountPaise: paise(result.order_amount), currency: result.order_currency as 'INR', status: result.order_status };
  }
  async getPayments(providerOrderId: string): Promise<ProviderPaymentResult[]> {
    const response = await this.fetcher(`${this.baseUrl}/pg/orders/${encodeURIComponent(providerOrderId)}/payments`, { headers: this.headers() });
    if (!response.ok) throw new AppError(502, 'Cashfree status lookup failed', 'PAYMENT_PROVIDER_ERROR');
    return paymentResponseSchema.parse(await response.json()).map((payment) => ({
      providerOrderId: payment.order_id, providerPaymentId: String(payment.cf_payment_id),
      amountPaise: paise(payment.payment_amount ?? payment.order_amount),
      currency: payment.payment_currency ?? payment.order_currency, status: payment.payment_status,
      occurredAt: payment.payment_time ? new Date(payment.payment_time) : new Date(),
    }));
  }
}

export function verifyCashfreeWebhook(rawBody: Buffer, timestamp: string, signature: string, secret = env.CASHFREE_CLIENT_SECRET): boolean {
  if (!secret || !/^\d{10,16}$/.test(timestamp)) return false;
  const expected = createHmac('sha256', secret).update(timestamp).update(rawBody).digest();
  let supplied: Buffer;
  try { supplied = Buffer.from(signature, 'base64'); } catch { return false; }
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export const cashfreeProvider = new CashfreeProvider();
