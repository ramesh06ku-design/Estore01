# Phase 6 Milestone 1 — Shipping Settings, Serviceability, and Checkout

All endpoints are under `/api/v1`, require a resolved active tenant host, and never accept a client-supplied `shopId`. Money is integer paise and all persisted timestamps are UTC.

## Shop Admin API

Shop owners and shop admins may use:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/tenant/admin/shipping/settings` | Read effective shop shipping settings |
| `PUT` | `/tenant/admin/shipping/settings` | Replace validated shipping settings |
| `GET` | `/tenant/admin/shipping/zones` | List active zones |
| `POST` | `/tenant/admin/shipping/zones` | Create an active zone |
| `PATCH` | `/tenant/admin/shipping/zones/:zoneId` | Update an active zone |
| `DELETE` | `/tenant/admin/shipping/zones/:zoneId` | Archive a zone and release its active pincode claims |

Settings include `shippingEnabled`, `defaultShippingChargePaise`, optional `defaultDeliveryEstimate`, optional `freeShippingThresholdPaise`, optional `minimumOrderValuePaise`, `supportedPincodes`, `excludedPincodes`, and `storePickup`. Store pickup has its own enabled flag, charge, and optional ready-day estimate.

Zones require a name, one or more Indian six-digit pincodes, an integer-paise charge, and an optional `{ minDays, maxDays }` estimate. Active zone names and pincodes cannot overlap within a shop. Zone writes and settings writes increment the same configuration revision in a transaction, preventing concurrent configuration write skew.

## Customer quote API

`POST /tenant/customer/shipping/quote` accepts only a validated delivery address. The server resolves the authenticated customer's current cart and current catalog prices; no subtotal or shipping price is accepted from the client.

The response contains:

- `serviceable`, server-derived `subtotalPaise`, and destination `pincode`;
- zero or more enabled methods with `chargePaise`, free-shipping status, zone identity/label, and configured estimates;
- a structured reason when no method is available;

Internal settings IDs and revisions are not exposed by the customer quote API. Checkout records them only in its server-owned order snapshot.

Possible unserviceable reasons are `MINIMUM_ORDER_NOT_MET`, `SHIPPING_DISABLED`, `PINCODE_EXCLUDED`, and `PINCODE_NOT_SUPPORTED`.

## Deterministic rule precedence

For each server calculation:

1. Reject a cart below the configured minimum order value.
2. Ignore every disabled method.
3. For delivery, reject an explicitly excluded pincode.
4. If the supported-pincode allowlist is non-empty, reject a pincode outside it.
5. Use the single active matching zone charge and estimate.
6. If no zone matches, use the shop fallback charge.
7. If the subtotal reaches the free-shipping threshold, override the delivery charge to zero.

Exclusions therefore win over allowlists and zones. A non-empty allowlist is a service-area gate. The database prevents two active zones from claiming the same pincode. A valid pincode alone never bypasses disabled, exclusion, allowlist, or minimum-order rules. No external courier availability or delivery guarantee is inferred.

## Checkout integration

`POST /tenant/customer/checkout/orders` accepts `shippingMethod` (`delivery`, default, or `store_pickup`) but never accepts a price. Checkout recalculates current lines and shipping inside the existing order/reservation transaction. An unavailable method or destination aborts the whole transaction, including inventory reservations and the idempotency record.

The order stores the selected method, charge, pincode, settings identity/revision, zone snapshot, configured estimate, and free-shipping result in `shippingSnapshot`. The existing validated `deliveryAddress` remains the immutable address snapshot. `shippingPaise` is included in `totalPaise`, so Phase 5 payment attempts continue to originate from the same immutable order total. Later settings or zone changes never reprice an existing order. Repeating the same checkout key and canonical payload returns the original order.

## Collections and indexes

- `shopshippingsettings`: unique `{ shopId: 1 }`.
- `shippingzones`: unique active `{ shopId: 1, nameNormalized: 1 }`, unique active multikey `{ shopId: 1, pincodes: 1 }`, and list index `{ shopId: 1, status: 1, createdAt: 1, _id: 1 }`.
- Existing `orders` embed the immutable snapshot; no shipping quote collection or duplicate order-pricing record is created.

Provision declared indexes with `npm run db:indexes`. MongoDB Atlas or another replica set is required for safe configuration and checkout transactions.

## Compatibility and limitations

- A shop without a saved shipping-settings document uses the prior server-side `CHECKOUT_SHIPPING_PAISE` fallback, unrestricted by pincode, until an admin saves explicit settings. This preserves existing shops while allowing controlled migration.
- Estimates are shop configuration, not carrier guarantees.
- Store pickup fulfillment is implemented by Milestone 2; pickup-location management remains an operational responsibility.
- Milestone 2 provides a disabled-by-default Shiprocket and tracking foundation. Live verification, taxes, discounts, returns, and refunds remain outside this milestone.
