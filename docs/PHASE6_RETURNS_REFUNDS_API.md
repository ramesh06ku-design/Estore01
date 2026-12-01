# Phase 6 Milestone 3 — Returns, Refunds, and Reverse Logistics

Milestone 3 adds tenant-isolated returns, inspected inventory disposition, reverse shipment tracking, and immutable refund accounting. It does not rewrite order, payment, or forward-shipment histories.

## Policy and safety boundaries

- Returns are disabled until a shop enables a versioned return policy.
- Eligibility is calculated from quantities in completed forward shipments.
- Submitting or approving a return does not restock inventory or change payment status.
- Inventory changes only in the transactional inspection workflow.
- Gateway refunds require both `GATEWAY_REFUNDS_ENABLED=true` and shop setting `gatewayRefundsEnabled=true`.
- Provider request acceptance is not completion. Only a final provider success creates a successful refund transaction.
- Direct UPI completion requires a reference, evidence reference, bank-receipt affirmation, verifier identity, and audit entry.
- Original payment transactions remain unchanged. Platform fees and commissions are not adjusted.

## Endpoints

All tenant endpoints require an active host-resolved shop. Customer tokens must belong to that shop; administration endpoints require `shop_owner` or `shop_admin`.

### Customer

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/tenant/customer/returns` | Request eligible delivered quantities |
| `GET` | `/api/v1/tenant/customer/returns` | List the customer's return history |
| `GET` | `/api/v1/tenant/customer/returns/:returnId` | Customer-safe return, inspection, and reverse-shipment view |
| `POST` | `/api/v1/tenant/customer/returns/:returnId/evidence` | Add evidence while requested/under review |
| `GET` | `/api/v1/tenant/customer/returns/:returnId/refunds` | View owned refund status |

### Shop Admin

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` / `PUT` | `/api/v1/tenant/admin/returns/settings` | Read/update the versioned shop policy |
| `GET` | `/api/v1/tenant/admin/returns` | Bounded return queue |
| `GET` | `/api/v1/tenant/admin/returns/:returnId` | Return items, decision, inspection and reverse shipment |
| `POST` | `/api/v1/tenant/admin/returns/:returnId/decision` | Approve or reject with actor, reason and timestamp |
| `PATCH` | `/api/v1/tenant/admin/returns/:returnId/status` | Enter review, receive a drop-off, begin inspection, or close |
| `POST` | `/api/v1/tenant/admin/returns/:returnId/reverse-shipment` | Create an explicit manual reverse pickup |
| `PATCH` | `/api/v1/tenant/admin/returns/:returnId/reverse-shipment/status` | Track pickup, transit, failure, RTO, and receipt |
| `POST` | `/api/v1/tenant/admin/returns/:returnId/inspection` | Record all item conditions and dispositions atomically |
| `POST` | `/api/v1/tenant/admin/returns/:returnId/refunds/gateway` | Initiate a policy-enabled Cashfree/Razorpay refund |
| `POST` | `/api/v1/tenant/admin/returns/:returnId/refunds/direct-upi` | Record an evidenced, verified manual refund |
| `GET` | `/api/v1/tenant/admin/returns/:returnId/refunds` | Refund history for one return |
| `GET` | `/api/v1/tenant/admin/returns/refunds/history` | Tenant refund history |
| `GET` | `/api/v1/tenant/admin/returns/refunds/exceptions` | Tenant reconciliation exceptions |

### Super Admin

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/platform/refunds/exceptions` | Platform refund exception queue |
| `GET` | `/api/v1/platform/refunds/:refundId/audit` | Immutable verification history |

## State machines

```text
requested -> under_review -> approved -> pickup_scheduled -> in_transit -> received
requested/under_review -> rejected
approved -> received (manual drop-off)
received -> inspection_pending -> inspected -> refund_pending -> refunded -> closed
inspected -> closed (no-refund disposition)
```

Dedicated endpoints own decisions, reverse logistics, inspections, and refunds; the generic transition endpoint cannot bypass them. Reverse-shipment RTO can return a pickup to the scheduled state for an explicit retry while retaining every tracking event.

Refund state is independent: `pending -> processing -> succeeded|failed|manual_review`. Pending and processing refunds reserve refundable capacity. Failed attempts release capacity for an explicit retry. Partial refunds are allowed until the lower of returned-item value and captured-payment remainder is exhausted.

## Inventory consistency

Inspection is a MongoDB transaction. Each return item has at most one authorized inspection event. `restock` increments `stockOnHand` and appends a `return` movement. `damaged_stock` and `non_resellable` increment separate buckets and append a `damage` movement without making units sellable. Duplicate inspection cannot create another movement.

## Provider status

Cashfree uses its order refund API and provider status reconciliation. Razorpay uses `POST /v1/payments/:paymentId/refund`, a refund idempotency identifier, and `GET /v1/refunds/:refundId`. Amount conversion occurs only at the Cashfree boundary; internal amounts remain integer paise. Tests inject mock providers.

Provider execution defaults off. Before production enablement, validate merchant refund permissions, settlement ownership, funding, and the platform financial approval policy. Shiprocket reverse pickup is deliberately blocked because availability is account-dependent and no paid pickup may be booked automatically.

## Collections and indexes

- `returnrequests`: tenant/customer/order queues and unique request hash.
- `returnitems`: unique request/order-line item and returned-quantity lookup.
- `returninspectionevents`: immutable timeline and unique inspection per return item.
- `shopreturnsettings`: unique revisioned policy per shop.
- `refundrequests`: idempotency, unique provider reference, tenant history, and reconciliation queue.
- `refundtransactions`: immutable financial history and unique provider transaction/type.
- `refundverificationevents`: immutable provider/manual verification timeline.
- `refundreconciliationexceptions`: platform retry/exception queue and tenant operations view.
- `shipments`: adds `direction` and `returnRequestId`; forward aggregation excludes reverse shipments.
- `inventoryitems`: adds damaged and non-resellable stock buckets.

Provision indexes with `npm run db:indexes`.

## Environment and worker

```env
GATEWAY_REFUNDS_ENABLED=false
REFUND_RECONCILIATION_RETRY_MINUTES=15
```

Run one batch with `npm run worker:refund-reconciliation`. Schedule it at least as frequently as the configured interval. Failures use exponential backoff.

## Known limitations

- No automatic approval/refund, exchange-order creation, fee reversal, or provider-paid reverse pickup.
- Evidence stores authorized media references; no second upload system is introduced.
- Refund webhooks are not introduced; provider state is polled by reconciliation.
- Live gateway refunds and Shiprocket reverse pickup remain pending account credentials, provider capability, and policy approval.
