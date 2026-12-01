export type ProviderTrackingEvent = {
  reference: string;
  status: string;
  statusId?: number;
  occurredAt: Date;
  location?: string;
  message?: string;
};

export type ProviderShipmentInput = {
  reference: string;
  orderDate: Date;
  pickupLocation: string;
  customer: { name: string; email: string; phone: string };
  address: { line1: string; line2?: string; city: string; state: string; pincode: string };
  items: Array<{ name: string; sku: string; quantity: number; unitPricePaise: number }>;
  subtotalPaise: number;
  package: { weightGrams: number; lengthCm: number; breadthCm: number; heightCm: number };
};

export interface ShippingProvider {
  readonly name: 'shiprocket';
  readonly mode: 'disabled' | 'mock' | 'live';
  checkServiceability(input: { pickupPincode: string; deliveryPincode: string; weightGrams: number; declaredValuePaise: number }): Promise<unknown>;
  createShipment(input: ProviderShipmentInput): Promise<{ providerOrderId: string; providerShipmentId: string }>;
  assignAwb(providerShipmentId: string, courierId?: number): Promise<{ awbNumber: string; courierName?: string }>;
  schedulePickup(providerShipmentId: string): Promise<{ pickupReference?: string }>;
  track(awbNumber: string): Promise<ProviderTrackingEvent[]>;
}
