# Phase 7 Milestone 2 — Shop Admin Management API

All endpoints are under `/api/v1`, require an active tenant resolved from the request host, and require an authenticated `shop_owner` or `shop_admin`. A token issued by another shop is rejected. Responses use `{ "success": true, "data": ... }`; validation and application errors use the shared error envelope.

## Customer management

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/tenant/admin/customers` | Directory with `search`, `status`, `sort`, `limit`, and cursor filters |
| GET | `/tenant/admin/customers/:customerId` | Safe identity, statistics, last order, and distinct delivery snapshots |
| GET | `/tenant/admin/customers/:customerId/orders` | Bounded immutable order history |
| GET | `/tenant/admin/customers/:customerId/returns` | Bounded return history with refund requests |
| PATCH | `/tenant/admin/customers/:customerId/status` | Activate or disable with `{status, reason}` |

Directory search is anchored against normalized email and display name. Customer IDs are always combined with the server-resolved `shopId`; a foreign ID returns 404. Password hashes, auth tokens, payment credentials, provider evidence, and internal notes are never projected.

Profile totals exclude cancelled and expired orders. `verifiedCollectedPaise` deduplicates immutable successful payment transactions by order. `successfulRefundsPaise` deduplicates successful transactions by refund request. `netCollectedPaise = verifiedCollectedPaise - successfulRefundsPaise`. Addresses are historical order delivery snapshots, not editable customer records.

Disabling is transactional, requires a reason, is blocked while the customer has a confirmed/processing/shipped order, revokes all active customer sessions, and creates an audit event. It does not delete the customer, orders, payments, returns, or retained financial evidence.

## Reports

| Method | Endpoint | Primary source |
|---|---|---|
| GET | `/tenant/admin/reports/sales` | Existing verified dashboard sales aggregation |
| GET | `/tenant/admin/reports/orders` | Immutable order snapshots |
| GET | `/tenant/admin/reports/payments` | Payment transactions |
| GET | `/tenant/admin/reports/refunds` | Refund transactions |
| GET | `/tenant/admin/reports/products` | Paid order-line snapshots grouped by product |
| GET | `/tenant/admin/reports/inventory` | Inventory movement history |
| GET | `/tenant/admin/reports/fulfillment` | Forward/reverse shipments |
| GET | `/tenant/admin/reports/returns` | Return requests plus RTO counts |
| GET | `/tenant/admin/reports/customers` | Customer registration and order summaries |

List reports accept `from`, `to`, `limit` (1–100), `cursor`, and `sort=newest|oldest`. Domain reports add allowlisted status, method, provider, reason, bucket, direction, or fulfillment filters. Product performance instead uses `offset` (0–10,000), `limit`, and `sort=quantity_desc|revenue_desc`; unsupported cursors are rejected rather than silently ignored. The maximum date range is 366 days. Dates are `YYYY-MM-DD` in `Asia/Kolkata`; services convert the inclusive local dates to UTC `[from, toExclusive)` boundaries. MongoDB stores timestamps in UTC.

All money is integer paise. Reports are read-only and query source-of-truth collections; no persistent reporting collection or mutable financial rollup is created. Product sales use immutable paid order lines rather than current catalog values. Payment/refund endpoints return safe transaction attributes and omit hashes and provider secrets.

## Shop settings

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/tenant/admin/settings` | Safe shop presentation/settings plus sanitized shipping/payment references |
| PATCH | `/tenant/admin/settings` | Strict partial update of allowlisted customer-facing settings |

Editable fields are display name, description, tenant-owned ready logo/banner media IDs, contact/support details, Indian business address, storefront visibility, maintenance message/state, policy text, checkout display preferences, `currency=INR`, and `timezone=Asia/Kolkata`. Arbitrary media URLs and another tenant's assets are rejected. Platform lifecycle, plan, slug, billing, credentials, settlement configuration, and provider secrets are not editable or returned by this API.

Shipping references expose configured availability/charges/revision only. Payment references expose enabled methods and payee display name, not UPI IDs or credentials. Settings changes are transactional and audited. Partial policy/checkout-preference patches preserve unspecified siblings. Referenced logo/banner assets cannot be deleted until detached. Maintenance mode returns `503 STOREFRONT_MAINTENANCE`; hidden storefronts return `404 STOREFRONT_NOT_AVAILABLE` for catalog, registration, cart mutation, checkout, payment initiation, and shipping quote boundaries. Existing order history, tracking, cancellation, returns/refunds, and account-security operations remain available.

Example patch:

```json
{
  "name": "Acme Store",
  "logoMediaId": "507f1f77bcf86cd799439011",
  "maintenanceMode": false,
  "supportEmail": "support@example.com",
  "currency": "INR",
  "timezone": "Asia/Kolkata"
}
```

## Indexes and query design

- Customer directory: `{shopId, status, createdAt}` and `{shopId, displayName, _id}`.
- Customer history: order and return indexes begin with `shopId, customerId`.
- Reports reuse tenant/date/status indexes from orders, payments, refunds, inventory movements, shipments, and returns. Dedicated tenant/date indexes support customer registrations and payment/refund transaction reports.
- Queries are tenant-first, bounded, projection-based, and set-oriented. Customer profiles aggregate related data without per-row queries.

Create production indexes through `npm run db:indexes`; production startup does not build them automatically.

## Known limitations

- Customer addresses are read-only historical order snapshots; no address-book module exists.
- Customer management does not expose marketing segmentation, bulk exports, impersonation, or permanent deletion.
- Reports are operational APIs, not large offline exports. Report cursors are `_id` based; the customer directory additionally uses the cursor row's display-name/ID tuple for stable name sorting.
- Media uploads remain in the Phase 3 catalog media flow; settings only attach an already-ready tenant asset.

