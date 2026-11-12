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
