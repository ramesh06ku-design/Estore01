# Phase 5 — Payments and Verification

Phase 5 supports three separate payment methods: automatic `cashfree_upi`, manual `direct_upi`, and feature-flagged `razorpay`. Checkout totals, tenant identity, customer identity, and paid state are always server controlled.

## API endpoints

### Customer

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/tenant/customer/payments/methods` | Available methods for the current shop |
| `POST` | `/api/v1/tenant/customer/orders/:orderId/payments` | Initiate the owned order; requires `Idempotency-Key` |
| `GET` | `/api/v1/tenant/customer/payments/:attemptId` | Tenant/customer-owned payment status |
| `POST` | `/api/v1/tenant/customer/payments/:attemptId/proof/authorize` | Authorize a restricted Direct UPI screenshot upload |
| `POST` | `/api/v1/tenant/customer/payments/:attemptId/proof` | Submit UTR and/or authorized screenshot evidence |

### Shop Admin

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` / `PUT` | `/api/v1/tenant/admin/payments/settings` | Shop method availability, UPI ID, and payee name |
| `GET` | `/api/v1/tenant/admin/payments/direct-upi/queue` | Manual verification queue |
| `GET` | `/api/v1/tenant/admin/payments/attempts/:attemptId/evidence` | Restricted UTR/screenshot evidence |
| `POST` | `/api/v1/tenant/admin/payments/attempts/:attemptId/approve` | Approve after mandatory bank-receipt affirmation |
| `POST` | `/api/v1/tenant/admin/payments/attempts/:attemptId/reject` | Reject with notes |
| `GET` | `/api/v1/tenant/admin/payments/transactions` | Immutable tenant financial history |
| `GET` | `/api/v1/tenant/admin/payments/exceptions` | Tenant reconciliation exceptions |
| `POST` | `/api/v1/tenant/admin/payments/exceptions/:exceptionId/resolve` | Audited tenant resolution note; financial history is unchanged |

### Super Admin

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/platform/payments/exceptions` | Platform exception queue |
| `POST` | `/api/v1/platform/payments/exceptions/:exceptionId/resolve` | Audited platform resolution note; financial history is unchanged |
| `GET` | `/api/v1/platform/payments/readiness` | Secret-free provider and settlement readiness |
| `GET` | `/api/v1/platform/payments/audit-summary` | Verification outcomes grouped by source |

### Providers

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/provider/cashfree/webhook` | Raw-body Cashfree webhook verification and intake |
| `POST` | `/api/v1/provider/razorpay/webhook` | Feature-flagged Razorpay webhook intake |

## Payment attempt state machine

- `initiating`: durable local claim exists before an external API call.
- `pending`: provider session created or Direct UPI instructions issued.
- `requires_review`: Direct UPI evidence was submitted; this is not paid.
- `succeeded`: trusted Cashfree/Razorpay confirmation or authorized manual bank verification.
- `failed` / `rejected`: provider failure or manual rejection; neither confirms payment.
- `manual_resolution`: conflicting references, amount/currency mismatch, or other quarantined evidence.

Only trusted successful verification can change an order payment status to `paid`. Fulfillment status remains independent.

Milestone 3 refunds append records linked to the successful attempt and never alter original `paymenttransactions`. Cashfree/Razorpay completion requires final provider success; Direct UPI requires evidence and an identified verifier. Partial refunds do not mark the entire order refunded. See `PHASE6_RETURNS_REFUNDS_API.md`.

## Cashfree contract

The adapter implements Cashfree Payments API `2026-01-01`:

- Sandbox base: `https://sandbox.cashfree.com`; production base: `https://api.cashfree.com`.
- Create order: `POST /pg/orders` with `x-client-id`, `x-client-secret`, and `x-api-version`.
- Status reconciliation: `GET /pg/orders/{order_id}/payments`.
- Amount is converted from integer paise to an INR amount with two decimals only at the provider boundary.
- `payment_session_id` is returned only to the customer who owns the order.
- Hosted checkout is restricted to UPI through `order_meta.payment_methods`.

The implementation follows Cashfree’s current official [Create Order](https://www.cashfree.com/docs/api-reference/payments/latest/orders/create-order), [Get Payments for an Order](https://www.cashfree.com/docs/api-reference/payments/latest/payments/get-payments-for-an-order), [Webhook Signature Verification](https://www.cashfree.com/docs/payments/online/webhooks/signature-verification), and [Webhook Idempotency](https://www.cashfree.com/docs/payments/online/webhooks/webhook-indempotency) documentation.

Cashfree webhook signatures are Base64 HMAC-SHA256 over `x-webhook-timestamp + exact raw request body`. The comparison is constant-time, timestamps are bounded, and parsed JSON is never used to reconstruct signed bytes. Events are deduplicated by provider payment ID plus event type. Only `payment_status=SUCCESS` is final; failed, pending, and out-of-order events cannot downgrade a successful attempt.

Successful evidence must match the server-created provider order reference, attempt, order amount, payment amount, and INR currency. Mismatches are quarantined. Payload tenant hints are ignored; the provider order reference maps to the stored tenant.

## Cashfree sandbox setup

```env
CASHFREE_ENABLED=true
CASHFREE_ENVIRONMENT=sandbox
CASHFREE_CLIENT_ID=your-sandbox-app-id
CASHFREE_CLIENT_SECRET=your-sandbox-secret
CASHFREE_API_VERSION=2026-01-01
PUBLIC_API_URL=https://your-public-api.example.com
```

Configure the dashboard webhook as:

```text
https://your-public-api.example.com/api/v1/provider/cashfree/webhook
```

Use sandbox credentials only. Automated tests inject a mock provider and do not contact Cashfree.

## Direct UPI manual verification

The shop owner/admin configures a UPI ID, payee display name, and enabled state. Initiation snapshots these values and creates a correctly encoded `upi://pay` URI plus QR data URL using the immutable order amount.

Customers may submit UTR and/or a provider-backed screenshot. Screenshot public IDs and upload tokens are server generated. Screenshot delivery URLs are excluded from ordinary customer status and exposed only through the tenant admin evidence endpoint.

Evidence moves the attempt to `requires_review`; it never marks it paid. Approval requires a shop owner/admin to send `bankReceiptChecked=true`, the verified amount, verified recipient, and notes. Amount and recipient must match the snapshot. Duplicate UTR evidence creates an investigation exception. Approval, immutable transaction evidence, verification history, order confirmation, and inventory finalization are idempotent.

## Inventory and reconciliation

Trusted payment processing calls the Phase 4 reservation finalizer inside the same MongoDB transaction as financial history. Repeated webhooks or approvals cannot decrement stock twice.

If the reservation already expired, verified payment evidence is preserved, the order payment status becomes `paid`, and a `paid_but_unfulfillable` exception is opened. The system does not invent a refund or erase financial history. Expiry/payment races serialize through transaction write conflicts.

Run provider reconciliation and durable webhook retry processing with:

```bash
npm run worker:payment-reconciliation
```

Retries use provider status lookup. Failed inbox events use bounded exponential backoff and dead-letter after repeated failures.

## Collections and indexes

- `shoppaymentsettings`: unique `shopId`.
- `paymentattempts`: unique tenant/customer/order/idempotency key; partial unique provider order/payment references; admin queue and UTR investigation indexes.
- `paymenttransactions`: immutable unique provider transaction/type; tenant time listing.
- `paymentverificationevents`: attempt verification history.
- `providerwebhookevents`: unique provider/event/type inbox and retry queue.
- `reconciliationexceptions`: platform/tenant exception queues and retry schedule.

All financial multi-document mutations require MongoDB replica-set transactions.

## Settlement approval gate

Production Cashfree startup is rejected unless all are explicit:

- `CASHFREE_PRODUCTION_COLLECTION_ENABLED=true`
- `CASHFREE_SETTLEMENT_APPROVED=true`
- `CASHFREE_SETTLEMENT_MODEL` is an approved non-disabled model
- Production credentials are configured

Approval must establish merchant of record, seller KYC/onboarding, account structure, settlement destination, refund and chargeback responsibility, and platform-fee treatment. Platform merchant, per-shop merchant, and Easy Split are not treated as interchangeable. No split, transfer, payout, commission deduction, or automated settlement is implemented.

## Razorpay

Razorpay remains disabled by default. The adapter uses server-side Orders API creation in paise, Basic authentication, raw-body HMAC-SHA256 webhook verification, captured-payment reconciliation, and tenant-safe provider references. It becomes available only when the platform feature flag, all credentials, webhook secret, and shop setting are enabled.

## Environment variables

- `PUBLIC_API_URL`
- `CASHFREE_ENABLED`, `CASHFREE_ENVIRONMENT`
- `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_API_VERSION`
- `CASHFREE_PRODUCTION_COLLECTION_ENABLED`, `CASHFREE_SETTLEMENT_APPROVED`, `CASHFREE_SETTLEMENT_MODEL`
- `CASHFREE_WEBHOOK_TOLERANCE_SECONDS`
- `RAZORPAY_ENABLED`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `PAYMENT_RECONCILIATION_RETRY_MINUTES`

## Production blockers

- Cashfree merchant-of-record and settlement structure approval.
- Seller onboarding/KYC and responsibility allocation.
- Live Cashfree and Razorpay credentialed staging verification.
- Final refund, dispute, chargeback, GST, commission, and daily-fee policies.
- Deployment scheduling, monitoring, alerting, and dead-letter operations.
