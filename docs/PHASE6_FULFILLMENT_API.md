# Phase 6 Milestone 2 — Fulfillment, Tracking, and Shiprocket Foundation

All tenant endpoints are under `/api/v1`, use server-resolved tenant context, and require a tenant-scoped access token. Shipment operations never change payment status, order prices, checkout shipping snapshots, or inventory balances.

## Shop Admin API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/tenant/admin/shipments` | Allocate paid order-line quantities to a manual, pickup, or Shiprocket shipment |
| `GET` | `/tenant/admin/shipments` | Cursor list filtered by order or shipment status |
| `GET` | `/tenant/admin/shipments/:shipmentId` | Shipment detail and internal timeline |
| `PATCH` | `/tenant/admin/shipments/:shipmentId/status` | Apply an allowed manual status transition |
| `POST` | `/tenant/admin/shipments/:shipmentId/tracking-events` | Append a deduplicated timestamped tracking update |
| `POST` | `/tenant/admin/shipments/:shipmentId/notes` | Append an internal immutable note |
| `POST` | `/tenant/admin/shipments/:shipmentId/carrier-actions` | Explicit serviceability/create/AWB/pickup/refresh action |
| `GET` | `/tenant/admin/shipments/provider-settings` | Read non-secret shop provider configuration |
| `PUT` | `/tenant/admin/shipments/provider-settings` | Configure shop account reference and pickup label |

Creation accepts `orderId`, `fulfillmentType`, selected `{ orderLineId, quantity }` values, and courier/package information as applicable. Only paid orders in a confirmed fulfillment state qualify. A transaction locks the order allocation revision, checks all existing allocations, writes the shipment and initial timeline event, and updates the order to processing. Concurrent requests cannot allocate more than the order-line quantity.

## Customer API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/tenant/customer/orders/:orderId/shipments` | Customer-owned shipment summaries |
| `GET` | `/tenant/customer/shipments/:shipmentId/tracking` | Public timeline without internal notes, retries, credentials, or raw payloads |

Customers cannot create or mutate tracking state.

## Manual lifecycle

Delivery follows `created -> packed -> dispatched -> in_transit -> delivered`.

Failure branches are `dispatched|in_transit -> delivery_failed -> in_transit|rto_initiated -> rto_received`.

Store pickup follows `created -> ready_for_pickup -> picked_up`.

Repeating the current state is idempotent and creates no duplicate event. Invalid transitions return `409 INVALID_SHIPMENT_TRANSITION`. RTO receipt does not refund, restock, or mark the order delivered.

## Partial fulfillment and order aggregation

Each shipment item snapshots the order line identity, product/variant, name, SKU, and allocated quantity. Inventory was already finalized by the verified Phase 5 payment boundary; shipment creation and tracking never produce another stock movement.

One order may have several shipments. A partial delivery moves the order to `shipped`, not `delivered`. The order becomes delivered only when delivered or picked-up shipment quantities cover every order-line quantity. The legacy order status endpoint uses the same guard. Direct cancellation is blocked after any shipment allocation so inventory cannot be restored while fulfillment remains active; a later return/refund workflow must explicitly resolve it.

## Tracking and webhook idempotency

`shipmenttrackingevents` is append-only. Events contain source, timestamp, optional location/public message, visibility, dedupe key, and whether the event advanced the shipment. Older authenticated carrier events remain evidence but cannot regress current state. Internal notes are excluded from customer projections.

Shiprocket webhooks are accepted only at `POST /api/v1/provider/shiprocket/webhook` with the configured `x-api-key`. Shiprocket documents the security token as optional; EStore requires it and returns disabled when no token is configured. Payloads map only by the server-owned unique Shiprocket AWB, never tenant hints. Only normalized fields and a payload hash are persisted.

Webhook inbox records move through `pending`, `processed`, `failed`, or `dead`, retry with bounded exponential backoff, and dead-letter after eight attempts.

## Shiprocket adapter

The adapter follows the current official endpoints for API-user JWT login, courier serviceability, custom order creation, AWB assignment, pickup generation, and AWB tracking. See the [official Shiprocket API documentation](https://apidocs.shiprocket.in/) and [official setup help](https://support.shiprocket.in/support/solutions/articles/43000337456-shiprocket-api-document-helpsheet).

`SHIPROCKET_MODE` is `disabled` by default. `mock` performs no network or chargeable operation. `live` requires credentials and a webhook token. Chargeable live actions additionally require `SHIPROCKET_LIVE_OPERATIONS_ENABLED=true` and `confirmLiveOperation: true` on the admin action. Pickup is never scheduled as a side effect of order creation or AWB assignment.

The current credential adapter is platform-configured while each shop has explicit enablement and an account reference. Production use of a shared merchant account is blocked pending Shiprocket approval of the multi-tenant account model or a credential-vault-backed per-shop adapter.

## Reconciliation worker

Run `npm run worker:shipment-reconciliation`. It polls stale nonterminal Shiprocket AWBs, inserts events idempotently, advances only newer valid carrier states, and retries failed webhook records. Polling failures retain sanitized retry metadata and dead-letter after eight attempts. Schedule it at or below `SHIPMENT_RECONCILIATION_STALE_MINUTES`.

## Collections and indexes

- `shipments`: shop list, order/customer ownership, unique provider-account shipment, tenant carrier/AWB, globally unambiguous Shiprocket webhook AWB, reconciliation queue.
- `shipmenttrackingevents`: tenant/shipment timeline and unique shipment/dedupe key.
- `carrierwebhookevents`: unique provider/event key and retry queue.
- `shopfulfillmentsettings`: unique shop settings document; no provider password or bearer token.
- `orders.fulfillmentRevision`: serializes concurrent shipment allocation.

Provision indexes with `npm run db:indexes`. Transactional allocation and aggregation require a MongoDB replica set.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `SHIPROCKET_MODE` | `disabled` | `disabled`, deterministic `mock`, or `live` |
| `SHIPROCKET_EMAIL` | empty | Live API-user email |
| `SHIPROCKET_PASSWORD` | empty | Live API-user password; redacted from logs |
| `SHIPROCKET_WEBHOOK_TOKEN` | empty | Required inbound `x-api-key` |
| `SHIPROCKET_LIVE_OPERATIONS_ENABLED` | `false` | Platform live-operation gate |
| `SHIPMENT_RECONCILIATION_STALE_MINUTES` | `30` | Poll/retry base interval |

## Production blockers and exclusions

- No live Shiprocket call was executed during automated verification.
- Merchant/KYC, wallet funding, pickup locations, courier contracts, and multi-tenant account approval are operational blockers.
- Official documentation does not advertise a sandbox; automated tests use the local mock provider.
- No automatic pickup, label/manifest printing, NDR action, return shipment, refund, or RTO restock exists.
- Proof of delivery is not fabricated or accepted from customer input.
