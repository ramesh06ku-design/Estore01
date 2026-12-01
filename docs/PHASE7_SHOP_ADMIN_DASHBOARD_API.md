# Phase 7 Milestone 1 — Shop Admin Dashboard API

The dashboard API is a read-only, tenant-scoped projection over existing orders, immutable payment/refund transactions, inventory, products, customers, shipments, returns, plans, and exception queues. It creates no analytics collection and does not mutate commerce state.

All endpoints require an active host-resolved tenant and a `shop_owner` or `shop_admin` access token. Responses use `{ "success": true, "data": ... }`.

## Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/tenant/admin/dashboard/overview` | Headline order, financial, customer, product, inventory, and operational counts |
| `GET` | `/api/v1/tenant/admin/dashboard/sales` | Sales/refund series, AOV, methods, products, and order status distribution |
| `GET` | `/api/v1/tenant/admin/dashboard/inventory` | Stock totals, low/out-of-stock lists, movement summary, and publication quota |
| `GET` | `/api/v1/tenant/admin/dashboard/orders` | Recent, payment-review, fulfillment, and partial-shipment queues |
| `GET` | `/api/v1/tenant/admin/dashboard/payments` | Direct UPI review, payment/refund exceptions, and refunds requiring action |
| `GET` | `/api/v1/tenant/admin/dashboard/fulfillment` | Pending/exception shipments, review returns, and RTO counts |
| `GET` | `/api/v1/tenant/admin/dashboard/alerts` | Prioritized non-zero operational alert counts |

## Query contracts

`/sales` accepts inclusive `from`/`to` dates as `YYYY-MM-DD` in `Asia/Kolkata` (maximum 366 days) and `granularity=daily|weekly|monthly`. Defaults are the latest 30 IST days and daily grouping. It returns explicit order, verified-payment, and refund series. `/inventory` accepts the same dates for movement summaries plus `limit` and ObjectId `cursor`. Operational endpoints accept a bounded `limit` of 1–100 and optional cursor; multi-queue responses return a next cursor per queue.

Invalid/impossible calendar dates, reversed or oversized ranges, invalid cursors, unknown fields, and pagination outside bounds return the standard Zod 400 response. IST dates are converted to UTC before matching. For example, `2026-01-02` begins at `2026-01-01T18:30:00.000Z`. Weekly grouping begins Monday.

## Financial definitions

- **Gross order value:** Sum of immutable `orders.totalPaise` except `cancelled` and `expired` orders.
- **Verified collected payments:** First immutable `payment_success` or `manual_approval` transaction per order. Grouping by `orderId` prevents duplicate attempts/evidence from inflating revenue.
- **Successful refunds:** One immutable `provider_succeeded` or `manual_succeeded` transaction per refund request.
- **Net collected:** Verified collected minus successful refunds. A selected period can be negative when it contains refunds for earlier collections.
- **Average order value:** Gross value divided by non-cancelled/non-expired order count, rounded to integer paise.
- **Payment method breakdown:** Verified collections joined to their server-owned attempt method after per-order deduplication.
- **Top-selling products:** Quantity and gross line value from immutable paid-order snapshots, not current catalog values.

All money remains integer paise. Payment attempts, webhooks, partial shipments, and tracking events never count as extra orders.

## Inventory and operations

- `availableStock = stockOnHand - reservedStock`.
- Out of stock is available `<= 0`; low stock is positive and `<= lowStockThreshold`.
- Damaged/non-resellable buckets are not sellable. Movement summaries use immutable movements by reason and bucket.
- Publication quota is read from usage and a read-only entitlement lookup; analytics never provisions or changes plans.
- Pending Direct UPI means `requires_review`; open exceptions mean `open|retrying`.
- Pending forward shipments exclude `delivered`, `picked_up`, and `rto_received`; exceptions include delivery/pickup failure or dead retries.
- Returns awaiting review are `requested|under_review`. Refunds awaiting action are `pending|failed|manual_review`.
- Partially shipped means allocated forward quantity is greater than zero and below ordered quantity.
- RTO states are reported separately and never imply a refund/restock.

## Example overview

```json
{
  "success": true,
  "data": {
    "orders": { "totalOrders": 12, "grossOrderValuePaise": 125000, "statusCounts": [{ "status": "confirmed", "count": 4 }] },
    "financials": { "verifiedCollectedPaise": 100000, "successfulRefundsPaise": 5000, "netCollectedPaise": 95000 },
    "customers": { "total": 8 },
    "products": { "active": 14, "draft": 3 },
    "inventory": { "lowStock": 2, "outOfStock": 1 },
    "operations": { "pendingDirectUpiVerification": 1, "openPaymentExceptions": 0, "openRefundExceptions": 0, "pendingShipments": 3, "pendingReturns": 1 }
  }
}
```

## Indexes and safeguards

New indexes cover order payment/fulfillment queues, verified transaction time ranges, successful refund ranges, inventory movement ranges, and shipment operations. Existing indexes serve products, customers, attempts, exceptions, and returns. Run `npm run db:indexes` during controlled deployment.

Every aggregation begins with server-owned `shopId`; lists are bounded to 100 and use set-based lookups rather than per-row queries. Responses omit proof URLs, hashes, internal notes, credentials, and full customer records. No endpoint invokes a mutating service.

Metrics are calculated on demand. Larger installations may later need approved rollups, caching, or a reporting replica. Cohorts, forecasting, tax reporting, exports, and cross-shop analytics are outside this milestone.
