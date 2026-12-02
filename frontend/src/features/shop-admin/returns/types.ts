export type ReturnStatus =
  | "requested"
  | "under_review"
  | "approved"
  | "rejected"
  | "pickup_scheduled"
  | "in_transit"
  | "received"
  | "inspection_pending"
  | "inspected"
  | "refund_pending"
  | "refunded"
  | "closed";
export interface ReturnRequest {
  _id: string;
  orderId: string;
  customerId: string;
  status: ReturnStatus;
  refundStatus: string;
  reason: string;
  description?: string;
  returnDeadlineAt: string;
  decision?: {
    outcome?: string;
    reason?: string;
    notes?: string;
    decidedAt?: string;
  };
  createdAt: string;
  updatedAt: string;
}
export interface ReturnItem {
  _id: string;
  orderLineId: string;
  name: string;
  sku?: string;
  quantity: number;
  unitPricePaise: number;
  condition: string;
  disposition: string;
  restockedQuantity: number;
}
export interface ReturnDetail extends ReturnRequest {
  items: ReturnItem[];
  inspections: Array<{
    _id: string;
    returnItemId: string;
    condition: string;
    disposition: string;
    quantity: number;
    notes?: string;
    createdAt: string;
  }>;
  reverseShipment?: {
    _id?: string;
    status: string;
    courierName?: string;
    awbNumber?: string;
  } | null;
}
export interface ReturnPage {
  items: ReturnRequest[];
  nextCursor: string | null;
}
export interface ReturnFilters {
  limit: number;
  status?: ReturnStatus;
}
export interface Refund {
  _id: string;
  orderId: string;
  returnRequestId: string;
  provider: "cashfree" | "razorpay" | "direct_upi";
  status: "pending" | "processing" | "succeeded" | "failed" | "manual_review";
  amountPaise: number;
  providerRefundId?: string;
  manualReference?: string;
  failureMessage?: string;
  createdAt: string;
  completedAt?: string;
}
export interface InspectionInput {
  items: Array<{
    returnItemId: string;
    condition: "resellable" | "damaged" | "missing_parts" | "rejected";
    disposition:
      "restock" | "damaged_stock" | "non_resellable" | "return_to_customer";
    quantity: number;
    notes?: string;
    evidence: never[];
  }>;
}
