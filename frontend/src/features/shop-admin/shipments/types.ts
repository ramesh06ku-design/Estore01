import type { Address, OrderLine } from "../orders/types";
export type ShipmentStatus =
  | "created"
  | "packed"
  | "dispatched"
  | "in_transit"
  | "delivery_failed"
  | "delivered"
  | "rto_initiated"
  | "rto_received"
  | "ready_for_pickup"
  | "picked_up"
  | "pickup_failed";
export interface ShipmentItem {
  orderLineId: string;
  productId: string;
  variantId?: string;
  name: string;
  sku?: string;
  quantity: number;
}
export interface Shipment {
  _id: string;
  orderId: string;
  customerId: string;
  direction: "forward" | "reverse";
  fulfillmentType: "manual_delivery" | "store_pickup" | "shiprocket";
  status: ShipmentStatus;
  courierName?: string;
  awbNumber?: string;
  deliveryAddress: Address;
  items: ShipmentItem[];
  createdAt: string;
  updatedAt: string;
}
export interface TrackingEvent {
  _id: string;
  status?: ShipmentStatus;
  eventType: "status" | "note";
  source: string;
  occurredAt: string;
  location?: string;
  publicMessage?: string;
  internalNote?: string;
}
export interface ShipmentDetail extends Shipment {
  timeline: TrackingEvent[];
}
export interface ShipmentPage {
  items: Shipment[];
  nextCursor: string | null;
}
export interface ShipmentFilters {
  limit: number;
  orderId?: string;
  status?: ShipmentStatus;
}
export interface CreateShipmentInput {
  orderId: string;
  fulfillmentType: "manual_delivery" | "store_pickup";
  items: Array<{ orderLineId: string; quantity: number }>;
  courierName?: string;
  awbNumber?: string;
}
export type { OrderLine };
