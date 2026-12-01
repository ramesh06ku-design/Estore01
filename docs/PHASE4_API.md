# Phase 4 — Cart, Checkout, Orders, and Reservations

All endpoints are under `/api/v1`, require a tenant host such as `alpha.example.com`, and derive `shopId` from tenant middleware. Customer endpoints require a tenant-scoped customer token. Admin endpoints require a shop owner or shop admin token for the same tenant.

## Customer cart

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/tenant/customer/cart` | Return the current cart with current catalog prices |
| `POST` | `/tenant/customer/cart/items` | Add or merge `{ productId, variantId?, quantity }` |
| `PATCH` | `/tenant/customer/cart/items/:lineId` | Set `{ quantity }` |
| `DELETE` | `/tenant/customer/cart/items/:lineId` | Remove a line |
| `DELETE` | `/tenant/customer/cart` | Clear the cart |

Only published products and active variants can be added. Variable products require a variant and simple products reject one. A logical product/variant pair appears at most once. No price is accepted from the client; every response resolves current catalog pricing. Cart writes refresh `expiresAt`. A TTL index removes abandoned carts after `CART_TTL_DAYS`; carts never reserve stock.

## Checkout and customer orders

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/tenant/customer/checkout/orders` | Place an order; requires `Idempotency-Key` |
| `GET` | `/tenant/customer/orders` | Cursor-paginated customer history |
| `GET` | `/tenant/customer/orders/:orderId` | Customer-owned order and timeline |
| `POST` | `/tenant/customer/orders/:orderId/cancel` | Cancel an eligible unpaid/review order |

Checkout accepts a validated delivery address, optional `shippingMethod` (`delivery` by default), and `paymentMethod`. Product names, SKU, options, unit prices, quantities, tax metadata placeholders, shipping configuration, and totals are immutable snapshots. Monetary fields are safe integer paise. Phase 6 Milestone 1 replaces the original flat charge with current tenant shipping settings; discount and tax remain explicit zero-valued extension points.

The same idempotency key and payload returns the original order. Reusing the key with different input returns `409 IDEMPOTENCY_KEY_CONFLICT`. A unique `(shopId, customerId, key)` index prevents concurrent duplicates. The idempotency record, order, reservations, inventory counters, history, cart clearing, and audit entry commit in one MongoDB transaction.

## Shop Admin orders

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/tenant/admin/orders` | List by cursor, status, customer, and date range |
| `GET` | `/tenant/admin/orders/stats` | Count and total foundation grouped by status |
| `GET` | `/tenant/admin/orders/:orderId` | Tenant-scoped detail and timeline |
| `PATCH` | `/tenant/admin/orders/:orderId/status` | Validated fulfillment transition or cancellation |
| `POST` | `/tenant/admin/orders/:orderId/notes` | Add an audited timeline note |

Admin payloads cannot set `paymentStatus`. Phase 4 exposes no endpoint that marks an order paid or confirmed. The internal `finalizeOrderReservations` boundary is reserved for an authorized Phase 5 payment-verification service.

## State transitions

- Checkout creates `pending_payment`, payment `unpaid`, fulfillment `unfulfilled`.
- Authorized future payment verification moves `pending_payment|payment_review -> confirmed`, sets payment `paid`, and finalizes stock.
- Phase 6 shipment aggregation drives `confirmed -> processing -> shipped -> delivered`; the legacy admin delivery transition is blocked until completed shipment quantities cover every order line.
- Eligible `pending_payment`, `payment_review`, `confirmed`, or `processing` orders can become `cancelled`.
- The expiry worker moves unpaid `pending_payment|payment_review` orders to `expired`.
- Terminal `delivered`, `cancelled`, and `expired` orders cannot be revived.

Payment and fulfillment status remain separate. Razorpay capture/webhooks and Direct UPI UTR/screenshot/manual verification are intentionally absent until Phase 5.

## Reservation consistency and worker

Checkout increments `reservedStock` only when `stockOnHand - reservedStock >= quantity`. Reservations belong to a shop, customer, order, and inventory item. If any line fails, the transaction reverses all prior lines, preventing partial orders and overselling.

Active reservations are released once on unpaid cancellation or expiry. Authorized finalization changes them to `finalized`, reduces both on-hand and reserved stock, writes a `sale` movement, and confirms the order. Repeated release/finalize calls are idempotent. Cancellation after finalization restores on-hand stock, writes a `return` movement, and marks the reservation released. Transaction write conflicts serialize expiry/finalization races.

Run one bounded expiry batch with:

```bash
npm run worker:reservation-expiry
```

Schedule it more frequently than `RESERVATION_TTL_MINUTES`. It is safe to retry. Reservations do not use TTL deletion because inventory must be released first.

## Collections and indexes

- `carts`: unique `(shopId, customerId)` and TTL `expiresAt`.
- `orders`: unique `(shopId, orderNumber)` plus customer-history and admin status/date indexes.
- `orderreservations`: unique `(shopId, orderId, inventoryItemId)`, expiry-worker `(status, expiresAt, _id)`, and ownership index.
- `orderstatushistories`: `(shopId, orderId, createdAt)` timeline.
- `idempotencyrecords`: unique `(shopId, customerId, key)` and TTL `expiresAt`.
- Existing `inventoryitems` and `inventorymovements` are reused; there is no duplicate stock collection.

Production requires MongoDB Atlas or another replica set because transaction consistency is mandatory.

## Environment variables

| Variable | Default | Purpose |
| --- | ---: | --- |
| `MAX_CART_LINES` | `100` | Maximum logical cart lines |
| `MAX_CART_QUANTITY` | `99` | Maximum quantity per line |
| `CART_TTL_DAYS` | `30` | Abandoned-cart lifetime |
| `RESERVATION_TTL_MINUTES` | `15` | Unpaid reservation lifetime |
| `CHECKOUT_SHIPPING_PAISE` | `0` | Compatibility fallback until a shop saves Phase 6 shipping settings |
| `IDEMPOTENCY_TTL_HOURS` | `24` | Checkout-key retention |

## Known limitations

- Shipping zones and pincode serviceability are implemented by Phase 6 Milestone 1. Milestone 2 adds fulfillment and a disabled-by-default carrier foundation; live use still requires provider approval and configuration.
- Discounts and taxes remain zero pending finalized coupon/GST policy.
- No payment attempt creation, Razorpay API call, webhook, UPI QR, UTR, screenshot, or manual verification exists.
- Order numbers use a date plus cryptographically random suffix, protected by a tenant-scoped unique index.
- Production scheduling and monitoring of the bounded worker are deployment responsibilities.

## Phase 6 return boundary

Returns do not rewrite the order lifecycle. Completed forward-shipment quantities are the eligibility source, while a separate return revision serializes return/refund claims. Partial refunds leave `paymentStatus=paid`; refund state is reported independently.
