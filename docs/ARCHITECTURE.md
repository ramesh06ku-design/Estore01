# Architecture rules

1. One modular Express API; thin controllers, services for rules, repositories for database access.
2. Shared MongoDB database. Every tenant-owned query must scope by `shopId` and enforce authorization. Indexes reflect measured query patterns, not indiscriminate indexing.
3. Per-shop customer login and uniqueness; platform admins and shop staff are separate identity/authorization domains.
4. Zod validates inputs and environment; TypeScript is not a substitute for runtime checks.
5. All money stored as integer paise, UTC timestamps, IST daily billing windows.
6. Never store raw card data. Store external media URLs/IDs, not binaries.
7. Payment, billing, settlement, deletion and external API jobs require idempotency, auditability and retry strategies.
8. Do not automatically delete legally retained invoices/financial records. Avoid cross-shop deletion of shared users.
9. No auto-paid status for direct UPI. Manual verification is required.
10. Add actual modules only alongside their tests and migrations/index review.

## Phase 1 implementation decisions

- Platform administrators, shop members, and customers use separate collections and authorization domains. There is no public platform-administrator registration endpoint.
- A shop member identity is unique by `{shopId, emailNormalized}` and a customer identity is independently unique by the same tenant-scoped key.
- Tenant middleware derives the slug from the validated host, loads the shop server-side, and rejects all states except `active`. JWT `shopId` claims are an additional authorization constraint, never the tenant source.
- Shop deletion is represented as lifecycle state only. Slugs remain reserved, and no destructive cleanup endpoint exists until retention, financial-obligation, and audit policies are finalized.
- Production startup does not build indexes automatically. Index creation is an explicit deployment command.

## Phase 2 security decisions

- Refresh sessions are stateful session families. Only an HMAC token digest is stored; rotation atomically moves the prior digest into a bounded consumed-token history. Reuse revokes the family and emits an audit event.
- Every access token references a server-side session checked on protected requests. Security changes revoke sessions immediately instead of waiting for JWT expiry.
- Reset, verification, and invitation tokens are high-entropy opaque values with HMAC digests, expiry, one-time consumption, and TTL cleanup.
- Email delivery occurs after the relevant account, token, or invitation write commits. Repeating a neutral recovery/resend or invite request safely retries delivery without duplicating the account.
- Shop member acceptance, last-owner mutations, and shop lifecycle/audit changes use MongoDB transactions and therefore require a replica set.
- Audit metadata is allowlisted by the calling service. Passwords, raw tokens, and provider credentials are forbidden.
- Direct UPI, Razorpay, billing, orders, taxation, and irreversible deletion remain outside Phase 2.

## Phase 3 catalog decisions

- Categories and products use tenant-scoped unique slugs. Product search uses MongoDB weighted text search; list filters use bounded cursor pagination and compound storefront indexes.
- Variants are separate documents to permit indexed tenant-wide SKUs and atomic inventory updates without creating oversized product documents.
- `skuclaims` is the sole cross-resource SKU authority. Product and variant claims, changes, and releases share the surrounding MongoDB transaction.
- Inventory items separate on-hand and reserved quantities. Adjustments use an atomic expression that prevents on-hand stock falling below reserved stock; every successful mutation creates a movement and audit event in the same transaction.
- Plan definitions are configurable records. Atomic usage/quota counters prevent publication and image-limit races. Downgrades preserve existing data and block only new over-limit actions.
- Media public IDs are server generated. Provider inspection validates content and size before attachment. Durable cleanup tasks use bounded exponential backoff and check current references before deletion.

## Phase 4 commerce decisions

- A cart is unique per `(shopId, customerId)` and embeds bounded product/variant/quantity lines. It stores no authoritative price and creates no reservation. TTL cleanup removes abandoned carts.
- Orders embed immutable checkout snapshots. This preserves historical product identity and pricing without a redundant order-line collection.
- Reservations are separate durable records because they have an independent active/released/finalized lifecycle and expiry-worker access pattern.
- Checkout uses a unique tenant/customer idempotency record. The record, order, reservation increments, history, cart clear, and audit event share one transaction.
- Phase 3 inventory remains authoritative. Conditional expressions reserve against `stockOnHand - reservedStock`; permanent reduction occurs only through the internal authorized payment-finalization boundary.
- Expiry and finalization claim reservation state transactionally. Write conflicts serialize races, preventing double release or finalization.
- Order, payment, and fulfillment status are separate. Admin APIs cannot mutate payment status. Phase 5 owns Razorpay verification and Direct UPI manual-review decisions.
- Money remains safe integer paise. Shipping is server configured; tax and discount snapshots are explicit zero-valued extension points pending policy.

## Phase 5 payment decisions

- Payment attempts, immutable transactions, verification events, webhook inbox records, reconciliation exceptions, and shop settings have separate lifecycles and indexes.
- Gateway amounts originate from immutable orders. Cashfree conversion to two-decimal INR happens only at the provider boundary; Razorpay continues to use paise.
- Webhook signatures use exact captured request bytes. Provider order references map to stored attempts and tenants; webhook payload tenant hints are never authoritative.
- A successful financial verification and Phase 4 inventory finalization share one transaction. Expired reservations produce paid-but-unfulfillable exceptions without erasing payment evidence or inventing refunds.
- Direct UPI UTR/screenshots remain evidence until a tenant-authorized verifier affirms the actual bank receipt, recipient, and amount.
- Production Cashfree collection is fail-closed behind merchant/settlement approval configuration. Split transfers, payouts, commission collection, and settlement automation remain excluded.

## Phase 6 Milestone 1 shipping decisions

- Shipping settings and zones are tenant-owned records. Active zone pincode uniqueness is enforced by a tenant-scoped unique multikey index; archived zones retain history without continuing to claim pincodes.
- Settings and zone mutations update a shared configuration revision transactionally. This serializes concurrent configuration edits and gives checkout a precise immutable revision snapshot.
- Delivery rule precedence is minimum order, enabled method, explicit exclusion, optional allowlist, active zone, fallback charge, then free-shipping override. No valid pincode is treated as carrier-verified.
- Customer quotes derive subtotal from the current tenant cart. Checkout recalculates both catalog lines and shipping within the existing reservation transaction and accepts only a method selection, never a price.
- Existing orders remain immutable. Their address, charge, selected method, zone label, estimates, and configuration revision are embedded snapshots used by the Phase 5 payment amount boundary.
- `CHECKOUT_SHIPPING_PAISE` is a migration-compatible fallback only for shops that have not saved settings. Shiprocket, carrier booking/tracking, returns, and refunds remain outside this milestone.

## Phase 6 Milestone 2 fulfillment decisions

- Shipments allocate immutable order-line quantities after verified payment. Updating `orders.fulfillmentRevision` in the same transaction serializes concurrent allocations and prevents overshipment.
- Inventory remains owned by Phase 3 and is deducted only by Phase 5 payment finalization. Shipment creation, delivery, RTO, webhook, and reconciliation paths never create inventory movements.
- Tracking events are append-only and deduplicated. Older carrier events remain evidence but cannot regress current state; internal notes never enter customer projections.
- Partial completion cannot deliver the order. Aggregation requires every line quantity to be delivered or picked up, and the legacy order transition endpoint enforces the same guard.
- Orders with shipment allocations cannot use the Phase 4 direct-cancellation/restock path; later return/refund processing must explicitly resolve those quantities.
- Shiprocket calls are separated into serviceability, create, AWB, pickup, and tracking. Live and chargeable actions are fail-closed behind platform, shop, and per-action gates.
- Shiprocket webhooks require the documented `x-api-key` token even though the provider marks it optional. Raw payloads are hashed and normalized without trusting tenant hints.
- RTO never implies a refund or inventory return. Returns/refunds, proof-of-delivery workflows, labels/manifests, and NDR actions remain later work.

## Phase 6 Milestone 3 return/refund decisions

- Returns use `orders.returnRevision` to serialize delivered-quantity and refundable-amount claims.
- Reverse shipments reuse shipment/tracking persistence with `direction=reverse`; every forward allocation and delivery aggregate explicitly excludes them.
- Approval, inspection, refund, payment, and order states remain independent. Inspection is the only path into available, damaged, or non-resellable inventory buckets.
- Refund requests, transactions, verification events, and exceptions are append-only financial evidence. Original payment transactions are never rewritten.
- Pending refund claims reserve capacity, final provider status determines completion, and Direct UPI requires manual evidence and verifier identity.

## Phase 7 Milestone 1 analytics decisions

- Dashboard APIs are read-only projections over source-of-truth collections; no persistent analytics collection is introduced.
- Verified revenue groups immutable success transactions by order, while refunds group successful transactions by refund request. Duplicate attempts/events cannot inflate totals.
- Calendar filters and `$dateTrunc` use `Asia/Kolkata`, with UTC storage/query boundaries.
- Operational lists are bounded, tenant-first, set based, and omit sensitive payment/provider fields.

## Phase 7 Milestone 2 management decisions

- Customer administration is a safe projection over tenant-owned identities and immutable commerce history. Password hashes, sessions, provider evidence, and internal notes are never exposed.
- Customer disablement is reversible and transactional. Active fulfillment blocks the change; successful disablement revokes customer sessions and appends audit evidence without deleting retained records.
- Reports query source-of-truth operational and immutable financial collections using IST calendar ranges converted to UTC. No duplicate reporting datastore is introduced.
- Shop Admin settings are an explicit allowlist. Platform lifecycle, plans, billing, slug ownership, credentials, and settlement controls remain Super Admin/system-owned.
- Logo/banner values reference ready tenant-owned media records; clients cannot persist arbitrary delivery URLs. Payment and shipping configuration is exposed only as sanitized read-only references.

## Phase 7 Milestone 3 finalization decisions

- Storefront maintenance/visibility is a shared new-order boundary: catalog, registration, cart mutation, shipping quote, checkout, and payment initiation fail closed, while existing order, tracking, return/refund, cancellation, and account-security obligations remain accessible.
- Product updates append audit evidence in the same transaction as catalog/SKU changes. Branding media cannot be removed while referenced by shop settings.
- Aggregated product performance uses explicit bounded offset pagination because an ObjectId document cursor cannot truthfully represent quantity/revenue rank ordering.
- Phase 7 introduces no reporting datastore or infrastructure. Tenant/date indexes support source-of-truth queries; external-provider production certification remains separate.

## Phase 8 Milestone 1 platform administration decisions

- Platform customer-payment metrics reuse Phase 7 immutable transaction definitions and are explicitly not platform revenue. Billing, commissions and SaaS fees require a separate future ledger/domain.
- Suspended shops resolve a restricted tenant context so existing customer obligations and Shop Admin remediation remain possible. The shared storefront guard blocks every new-order boundary; public shop discovery still fails with the lifecycle-specific error.
- Platform lifecycle and Shop Admin access changes are explicit, transactional, idempotency-safe status transitions with audit evidence. Disabling a Shop Admin revokes sessions; reactivation never restores revoked sessions.
- Platform shop detail/directory uses bounded, set-based source-of-truth queries and safe projections. No cross-tenant impersonation or analytics collection is introduced.

## Phase 8 Milestone 2 billing decisions

- Published plans and assigned subscription snapshots are immutable history. New versions never rewrite existing subscriptions.
- Platform billing has a separate append-only ledger; customer payment transactions can be evidence for an explicitly configured commission policy but are never a balance from which the platform silently deducts funds.
- Daily-fee and commission workers fail closed when configuration is missing, run transactionally, and use unique assessment/reference keys for retry safety. Successful refunds create proportional commission credits instead of mutating original debits.
- Renewal charging, proration, grace rules, tax/GST issuance, partial settlement and automatic mandates remain disabled until approved policy and provider configuration exist. Generated documents are draft billing statements, not tax invoices.

## Phase 8 Milestone 3 operations decisions

- A singleton allowlisted settings record controls public platform availability without storing secrets, credentials, billing policy or entitlement overrides.
- Global maintenance blocks new public and commerce activity but preserves authenticated customer obligations, Shop Admin resolution access and Super Admin recovery.
- Support tickets are strictly shop-scoped, text-only and operational; they cannot impersonate customers or mutate financial records.
- Operational status derives only from persistent queue/exception evidence. Missing worker-run telemetry is reported unavailable, and configured providers are not described as connected.
- Irreversible shop deletion is not implemented; the separate safety design requires blocker checks, legal classification, idempotent steps and verifiable external cleanup before any executor is authorized.
