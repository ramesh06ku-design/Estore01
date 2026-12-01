import { createHash } from 'node:crypto';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import type { ProviderShipmentInput, ProviderTrackingEvent, ShippingProvider } from './shipping-provider.js';

const baseUrl = 'https://apiv2.shiprocket.in/v1/external';

function object(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export class ShiprocketProvider implements ShippingProvider {
  readonly name = 'shiprocket' as const;
  readonly mode = env.SHIPROCKET_MODE;
  private token?: { value: string; expiresAt: number };

  private async authToken(): Promise<string> {
    if (this.mode !== 'live') throw new AppError(503, 'Shiprocket live provider is disabled', 'CARRIER_PROVIDER_DISABLED');
    if (this.token && this.token.expiresAt > Date.now()) return this.token.value;
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: env.SHIPROCKET_EMAIL, password: env.SHIPROCKET_PASSWORD }),
      signal: AbortSignal.timeout(15_000),
    });
    const body: unknown = await response.json().catch(() => ({}));
    const token = optionalString(object(body).token);
    if (!response.ok || !token) throw new AppError(502, 'Shiprocket authentication failed', 'CARRIER_AUTHENTICATION_FAILED');
    this.token = { value: token, expiresAt: Date.now() + 9 * 24 * 60 * 60 * 1000 };
    return token;
  }

  private async request(path: string, init: RequestInit = {}): Promise<unknown> {
    const token = await this.authToken();
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers },
      signal: AbortSignal.timeout(20_000),
    });
    const body: unknown = await response.json().catch(() => ({}));
    if (response.status === 429) throw new AppError(503, 'Shiprocket rate limit reached', 'CARRIER_RATE_LIMITED');
    if (!response.ok) throw new AppError(502, 'Shiprocket request failed', 'CARRIER_PROVIDER_ERROR');
    return body;
  }

  async checkServiceability(input: { pickupPincode: string; deliveryPincode: string; weightGrams: number; declaredValuePaise: number }): Promise<unknown> {
    if (this.mode === 'mock') return { available: true, couriers: [{ courierId: 71, name: 'Mock Self Delivery', ratePaise: 0 }] };
    const query = new URLSearchParams({
      pickup_postcode: input.pickupPincode, delivery_postcode: input.deliveryPincode,
      cod: '0', weight: (input.weightGrams / 1000).toFixed(3), declared_value: (input.declaredValuePaise / 100).toFixed(2),
    });
    return this.request(`/courier/serviceability/?${query.toString()}`);
  }

  async createShipment(input: ProviderShipmentInput): Promise<{ providerOrderId: string; providerShipmentId: string }> {
    if (this.mode === 'mock') return { providerOrderId: `mock-order-${input.reference}`, providerShipmentId: `mock-shipment-${input.reference}` };
    const payload = {
      order_id: input.reference,
      order_date: input.orderDate.toISOString().slice(0, 19).replace('T', ' '), pickup_location: input.pickupLocation,
      billing_customer_name: input.customer.name, billing_address: input.address.line1, billing_address_2: input.address.line2,
      billing_city: input.address.city, billing_pincode: Number(input.address.pincode), billing_state: input.address.state,
      billing_country: 'India', billing_email: input.customer.email, billing_phone: input.customer.phone,
      shipping_is_billing: true,
      order_items: input.items.map((item) => ({ name: item.name, sku: item.sku, units: item.quantity, selling_price: item.unitPricePaise / 100 })),
      payment_method: 'Prepaid', sub_total: input.subtotalPaise / 100,
      length: input.package.lengthCm, breadth: input.package.breadthCm, height: input.package.heightCm, weight: input.package.weightGrams / 1000,
    };
    const body = object(await this.request('/orders/create/adhoc', { method: 'POST', body: JSON.stringify(payload) }));
    const providerOrderId = String(body.order_id ?? '');
    const providerShipmentId = String(body.shipment_id ?? '');
    if (!providerOrderId || !providerShipmentId) throw new AppError(502, 'Shiprocket response omitted provider identifiers', 'CARRIER_MAPPING_INVALID');
    return { providerOrderId, providerShipmentId };
  }

  async assignAwb(providerShipmentId: string, courierId?: number): Promise<{ awbNumber: string; courierName?: string }> {
    if (this.mode === 'mock') return { awbNumber: `MOCK-${providerShipmentId}`, courierName: 'Mock Courier' };
    const body = object(await this.request('/courier/assign/awb', {
      method: 'POST', body: JSON.stringify({ shipment_id: Number(providerShipmentId), ...(courierId ? { courier_id: courierId } : {}) }),
    }));
    const response = object(body.response);
    const data = object(response.data);
    const awbNumber = String(data.awb_code ?? body.awb_code ?? '');
    if (!awbNumber) throw new AppError(502, 'Shiprocket response omitted the AWB', 'CARRIER_MAPPING_INVALID');
    const courierName = optionalString(data.courier_name) ?? optionalString(body.courier_name);
    return { awbNumber, ...(courierName ? { courierName } : {}) };
  }

  async schedulePickup(providerShipmentId: string): Promise<{ pickupReference?: string }> {
    if (this.mode === 'mock') return { pickupReference: `mock-pickup-${providerShipmentId}` };
    const body = object(await this.request('/courier/generate/pickup', { method: 'POST', body: JSON.stringify({ shipment_id: [Number(providerShipmentId)] }) }));
    const pickupReference = optionalString(body.pickup_status);
    return { ...(pickupReference ? { pickupReference } : {}) };
  }

  async track(awbNumber: string): Promise<ProviderTrackingEvent[]> {
    if (this.mode === 'mock') return [];
    const body = object(await this.request(`/courier/track/awb/${encodeURIComponent(awbNumber)}`));
    const tracking = object(body.tracking_data);
    const activities = Array.isArray(tracking.shipment_track_activities) ? tracking.shipment_track_activities : [];
    return activities.map((entry, index) => {
      const item = object(entry);
      const parsedDate = new Date(String(item.date ?? Date.now()));
      const occurredAt = Number.isNaN(parsedDate.valueOf()) ? new Date() : parsedDate;
      const status = String(item.activity ?? item.status ?? 'UNKNOWN');
      const location = optionalString(item.location);
      return {
        reference: createHash('sha256').update(`${awbNumber}:${status}:${occurredAt.toISOString()}:${location ?? ''}:${index}`).digest('hex'),
        status, occurredAt, ...(location ? { location } : {}), message: status,
      };
    });
  }
}

export class MockShiprocketProvider implements ShippingProvider {
  readonly name = 'shiprocket' as const;
  readonly mode = 'mock' as const;
  created: ProviderShipmentInput[] = [];
  tracking = new Map<string, ProviderTrackingEvent[]>();
  async checkServiceability(): Promise<unknown> { return { available: true, couriers: [{ courierId: 71, name: 'Mock Courier' }] }; }
  async createShipment(input: ProviderShipmentInput) { this.created.push(input); return { providerOrderId: `mock-order-${input.reference}`, providerShipmentId: `mock-shipment-${input.reference}` }; }
  async assignAwb(providerShipmentId: string) { return { awbNumber: `MOCK-${providerShipmentId}`, courierName: 'Mock Courier' }; }
  async schedulePickup(providerShipmentId: string) { return { pickupReference: `mock-pickup-${providerShipmentId}` }; }
  async track(awbNumber: string) { return this.tracking.get(awbNumber) ?? []; }
}

export const shiprocketProvider = new ShiprocketProvider();
