# EStore Website Backend

Strict TypeScript/ESM REST API for the EStore Website multi-tenant SaaS platform.

## Requirements

- Node.js 20.19 or newer (Node.js 22 LTS recommended)
- MongoDB Atlas or a local MongoDB instance

## Setup

```bash
cp .env.example .env
npm install
npm run typecheck
npm run lint
npm test
npm run dev
```

The API defaults to `http://localhost:4000`. Tenant routes require a shop host such as `alpha.localhost:4000`; tenant identity is never accepted from request bodies or query strings.

In development only, CORS also accepts one valid tenant label beneath `SHOP_BASE_DOMAIN` when the request scheme and port match an origin explicitly listed in `CORS_ORIGINS`. For example, configuring `http://localhost:5173` permits `http://alpha.localhost:5173`, but not nested subdomains, lookalike domains, credentials in the origin, or an unapproved port. Production remains exact-origin only.

## Environment variables

| Variable | Required in production | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Yes | `development`, `test`, or `production` |
| `PORT` | No | HTTP port; default `4000` |
| `MONGODB_URI` | Yes | MongoDB connection URI; never commit it |
| `SHOP_BASE_DOMAIN` | Yes | Root domain used to resolve shop subdomains, e.g. `example.com` |
| `CORS_ORIGINS` | Yes | Comma-separated exact browser origins |
| `TRUST_PROXY` | Yes | Set `true` only behind a trusted, correctly configured proxy |
| `JWT_ACCESS_SECRET` | Yes | Random secret of at least 32 characters |
| `JWT_ACCESS_TTL` | No | Access token lifetime; default `15m` |
| `TOKEN_HASH_SECRET` | Yes | Separate random secret used to HMAC opaque refresh/action tokens |
| `REFRESH_TOKEN_TTL_DAYS` | No | Refresh-session family lifetime; default `30` |
| `PASSWORD_RESET_TTL_MINUTES` | No | Password-reset lifetime; default `30` |
| `EMAIL_VERIFICATION_TTL_HOURS` | No | Verification-token lifetime; default `24` |
| `MEMBER_INVITATION_TTL_HOURS` | No | Shop invitation lifetime; default `72` |
| `AUTH_RATE_LIMIT_MAX` | No | Authentication requests per rate-limit window; default `20` |
| `EMAIL_PROVIDER` | Yes | `http`, `development`, or `disabled`; development is rejected in production |
| `EMAIL_FROM` | Yes | Sender address for provider requests |
| `PUBLIC_APP_URL` | Yes | Frontend base URL used in action links |
| `EMAIL_HTTP_ENDPOINT` | For HTTP provider | HTTPS provider adapter endpoint |
| `EMAIL_HTTP_API_KEY` | For HTTP provider | Provider API credential; never logged |
| `BCRYPT_ROUNDS` | No | Password hashing cost; default `12` |
| `REQUEST_BODY_LIMIT` | No | JSON/form limit; default `100kb` |
| `RATE_LIMIT_WINDOW_MS` | No | Rate-limit window; default 15 minutes |
| `RATE_LIMIT_MAX` | No | Requests per IP/window; default `200` |
| `LOG_LEVEL` | No | Pino log level; default `info` |
| `MAX_CART_LINES` | No | Maximum distinct cart lines; default `100` |
| `MAX_CART_QUANTITY` | No | Maximum quantity per cart line; default `99` |
| `CART_TTL_DAYS` | No | Abandoned-cart lifetime; default `30` |
| `RESERVATION_TTL_MINUTES` | No | Unpaid stock reservation lifetime; default `15` |
| `CHECKOUT_SHIPPING_PAISE` | No | Legacy fallback for shops without saved shipping settings; default `0` |
| `IDEMPOTENCY_TTL_HOURS` | No | Checkout-key retention; default `24` |
| `PUBLIC_API_URL` | Yes for webhooks | Public HTTPS API origin |
| `CASHFREE_ENABLED` | No | Enables Cashfree adapter; default `false` |
| `CASHFREE_ENVIRONMENT` | No | `sandbox` or `production`; default `sandbox` |
| `CASHFREE_CLIENT_ID` / `CASHFREE_CLIENT_SECRET` | When enabled | Cashfree server credentials |
| `CASHFREE_API_VERSION` | No | Cashfree API version; default `2026-01-01` |
| `CASHFREE_PRODUCTION_COLLECTION_ENABLED` | Production | Explicit live collection gate |
| `CASHFREE_SETTLEMENT_APPROVED` / `CASHFREE_SETTLEMENT_MODEL` | Production | Approved settlement-policy gate |
| `CASHFREE_WEBHOOK_TOLERANCE_SECONDS` | No | Webhook timestamp tolerance; default `300` |
| `RAZORPAY_ENABLED` | No | Optional provider flag; default `false` |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | When enabled | Razorpay credentials |
| `PAYMENT_RECONCILIATION_RETRY_MINUTES` | No | Reconciliation retry base; default `15` |
| `SHIPROCKET_MODE` | No | `disabled`, `mock`, or `live`; default `disabled` |
| `SHIPROCKET_EMAIL` / `SHIPROCKET_PASSWORD` | Live only | Shiprocket API-user credentials; never logged |
| `SHIPROCKET_WEBHOOK_TOKEN` | Live/webhook | Required inbound `x-api-key`; minimum 16 characters |
| `SHIPROCKET_LIVE_OPERATIONS_ENABLED` | Live only | Explicit platform gate for chargeable actions; default `false` |
| `SHIPMENT_RECONCILIATION_STALE_MINUTES` | No | Carrier poll/retry base; default `30` |

`SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, and optional `SUPER_ADMIN_NAME` are read only by the CLI provisioning command. They are not application credentials and no public Super Admin registration route exists.

## Bootstrap and database operations

Create the first Super Admin after configuring `.env`:

```bash
npm run admin:create
```

Create declared indexes in production as a controlled deployment operation:

```bash
npm run db:indexes
```

Development and test environments enable Mongoose automatic index creation. Production disables it to avoid unplanned index builds at process startup.

## API surface (Phases 1–2)

All routes are under `/api/v1`.

- `GET /health` — liveness
- `GET /health/ready` — MongoDB readiness
- `POST /platform/auth/login` — Super Admin login
- `POST /platform/auth/refresh`, `/logout`, `/logout-all`, `/password/change`
- `POST /platform/auth/forgot-password`, `/reset-password`, `/request-verification`, `/verify-email`
- `POST /platform/shops` — create a shop and owner (Super Admin)
- `GET /platform/shops` — cursor list with optional `status` and text `search`
- `GET /platform/shops/:identifier` — lookup by ID or slug
- `POST /platform/shops/:shopId/approve|reject|suspend|reactivate` — validated lifecycle transitions
- `POST /tenant/auth/customers/register` — customer registration in resolved shop
- `POST /tenant/auth/customers/login` — customer login in resolved shop
- `POST /tenant/auth/shop-admin/login` — shop owner/admin login in resolved shop
- `POST /tenant/auth/customers/refresh` and `/shop-admin/refresh` — rotating refresh tokens
- `POST /tenant/auth/{customers|shop-admin}/forgot-password|reset-password|request-verification|verify-email`
- `POST /tenant/auth/logout`, `/logout-all`, `/password/change` — protected security operations
- `POST /tenant/members/invitations` — owner/admin invite with explicit escalation rules
- `POST /tenant/members/invitations/accept` — transactional invitation acceptance
- `GET /tenant/members` — cursor-paginated member list
- `PATCH /tenant/members/:memberId/role` — owner-only role change
- `DELETE /tenant/members/:memberId` — owner-only deactivation with last-owner protection
- `GET /tenant/shop` — current active shop
- `GET /tenant/shop/admin` — protected current-shop endpoint for shop owner/admin

Shop states are `pending`, `active`, `rejected`, `suspended`, `deletion_requested`, `deleting`, and `deleted`. Tenant traffic is served only for `active` shops. No irreversible deletion operation is exposed.

Refresh tokens are opaque, HMAC-hashed at rest, single-use, and rotated. Reuse of a consumed token revokes its session family. Access tokens carry a session ID and every protected request verifies the session server-side, so logout, password changes, role changes, and membership deactivation take effect immediately.

## Phase 2 collections and indexes

- `authsessions` — unique family/current-token hashes, identity lookup, consumed-token lookup, expiry TTL
- `authactiontokens` — password reset/email verification, identity/purpose lookup, unique hash, expiry TTL
- `shopinvitations` — unique pending email per shop, token hash, shop/status pagination, expiry TTL
- `auditevents` — shop, actor, target, and action timelines plus optional retention TTL
- Existing shops, customers, and shop members gained lifecycle/security timestamps and supporting indexes. Shop search uses a weighted text index.

MongoDB transactions are used for invitation acceptance, last-owner changes, and shop lifecycle plus audit writes. Production must use MongoDB Atlas or another replica set; the integration suite starts a one-node replica set.

## Scripts

- `npm run dev` — watch mode
- `npm run build` / `npm start` — compile and run production output
- `npm run typecheck` — strict-check application and tests
- `npm run lint` — ESLint
- `npm test` — unit/integration tests using an isolated one-node MongoDB 7 replica set
- `npm run test:watch` — Vitest watch mode
- `npm run admin:create` — offline Super Admin provisioning
- `npm run db:indexes` — create declared MongoDB indexes
- `npm run worker:media-cleanup` — process one orphan-media cleanup batch
- `npm run worker:reservation-expiry` — process one expired-reservation batch
- `npm run worker:payment-reconciliation` — reconcile provider status and retry webhook processing
- `npm run worker:shipment-reconciliation` — reconcile stale carrier tracking and retry webhook processing
- `npm run worker:refund-reconciliation` — reconcile pending gateway refunds with exponential backoff

The first test run downloads a MongoDB binary into ignored `.cache/`; it does not use the configured application database.

## Security and tenancy notes

- Tenant context comes from the validated host and configured base domain.
- Every tenant-owned repository method requires `shopId`; compound unique indexes enforce per-shop customer and member identities.
- JWT tenant claims must match the resolved shop before protected access is granted.
- Raw refresh, reset, verification, and invitation tokens are never stored in MongoDB or written to logs.
- Development email delivery is captured only in process memory; the HTTP provider passes messages to an environment-configured service.
- Password hashes are excluded from normal queries and generated with bcrypt.
- Secrets and sensitive financial fields are redacted from structured logs.
- UTC timestamps are stored by MongoDB. Future billing boundaries use `Asia/Kolkata`.
- Money in future modules must use integer paise.

For local command-line calls, use a Host header, for example:

```bash
curl -H "Host: alpha.localhost:4000" http://127.0.0.1:4000/api/v1/tenant/shop
```

## Phase 3 catalog, inventory, and media

Authenticated shop owners/admins use `/api/v1/tenant/admin/catalog`; public reads use `/api/v1/tenant/storefront`. Categories are tenant-scoped trees with safe archival. Products have draft/published/unpublished/archived lifecycle, integer-paise pricing, separate variants, atomic inventory, and a single tenant-wide SKU claim collection shared by products and variants. Publication and image quota counters are claimed transactionally; downgrades never delete existing resources but block new over-limit mutations.

Media endpoints authorize server-owned public IDs, then verify provider metadata before attachment. `MEDIA_PROVIDER=development` accepts base64 test images and validates JPEG/PNG/GIF/WebP magic bytes and the 10 MB limit. `MEDIA_PROVIDER=cloudinary` requires `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`; credentials and arbitrary client URLs/public IDs are never trusted. Live Cloudinary was not exercised without credentials.

Run retryable orphan cleanup with `npm run worker:media-cleanup`. Tasks use exponential backoff, are idempotent, and refuse to delete media still marked ready. See `../docs/PHASE3_API.md` for endpoints and indexes.

## Phase 4 cart, checkout, orders, and reservations

Authenticated tenant customers use `/api/v1/tenant/customer` for persistent carts, idempotent checkout, order history/detail, and eligible cancellation. Shop owners/admins use `/api/v1/tenant/admin/orders` for bounded listings, details, statistics, notes, validated fulfillment transitions, and safe cancellation.

Checkout recalculates current catalog prices, snapshots order pricing in integer paise, and atomically creates the order, idempotency record, stock reservations, status history, and audit entry. Conditional inventory updates prevent overselling. Cart mutations never reserve stock.

Run a bounded reservation-expiry batch with `npm run worker:reservation-expiry`; schedule it more frequently than the configured reservation lifetime. The worker transactionally releases inventory and is safe to retry. See `../docs/PHASE4_API.md` for endpoints, indexes, state transitions, and the Phase 5 payment boundary.

## Phase 5 payments

Cashfree UPI uses server-created provider orders, raw-body verified webhooks, provider status reconciliation, immutable financial evidence, and transactional inventory finalization. Direct UPI snapshots shop payment details and requires explicit Shop Admin bank-receipt verification. Razorpay is optional and disabled by default.

Production Cashfree collection cannot start unless merchant/settlement approval flags and credentials are explicitly configured. No split, payout, commission deduction, automatic refund, or settlement flow exists. See `../docs/PHASE5_API.md` for endpoints, sandbox setup, webhook security, state machines, and approval blockers.

## Phase 6 Milestone 1 shipping

Shop owners/admins configure delivery, pincode allow/exclude rules, non-overlapping charge zones, thresholds, estimates, and optional store pickup under `/api/v1/tenant/admin/shipping`. Authenticated customers obtain server-priced cart quotes at `/api/v1/tenant/customer/shipping/quote`.

Checkout recomputes serviceability and charges inside the existing order transaction and embeds an immutable shipping snapshot and configuration revision. Client prices are rejected; later configuration changes do not reprice orders. No carrier availability is inferred and no live Shiprocket integration exists. See `../docs/PHASE6_SHIPPING_API.md` for endpoints, precedence, indexes, compatibility, and limitations.

## Phase 6 Milestone 2 fulfillment

Paid orders support tenant-scoped partial manual delivery, store pickup, immutable public/internal tracking timelines, RTO states, and order delivery aggregation. Shipment allocation is transactional and never repeats the Phase 5 inventory deduction. Customers receive only public-safe tracking projections.

The optional Shiprocket adapter is disabled by default and separates serviceability, provider order creation, AWB assignment, pickup scheduling, and tracking. Authenticated `x-api-key` webhooks and a retrying reconciliation worker are implemented without storing raw payloads or credentials. Live chargeable actions require platform and per-request confirmation. See `../docs/PHASE6_FULFILLMENT_API.md`.

## Phase 6 Milestone 3 returns and refunds

Delivered quantities support tenant-scoped partial returns with explicit decisions, manual reverse logistics, immutable tracking, inspection, and separate resellable/damaged/non-resellable inventory disposition. Approval never changes payment or stock.

Refunds are a separate append-only financial domain. Cashfree and optional Razorpay execution are disabled by default, idempotent, amount-bounded, and reconciled from provider status. Direct UPI refunds require actual reference/evidence and verifier identity. Original payment transactions remain unchanged. See `../docs/PHASE6_RETURNS_REFUNDS_API.md`.

## Phase 7 Milestone 1 shop dashboard

Shop owners/admins use `/api/v1/tenant/admin/dashboard` for read-only overview, IST-aware sales trends, inventory/quota summaries, bounded order/payment/fulfillment queues, and prioritized alerts. Financial metrics derive from immutable verified payment/refund transactions and deduplicate by server-owned order/refund identity. See `../docs/PHASE7_SHOP_ADMIN_DASHBOARD_API.md`.

## Phase 7 Milestone 2 customer management, reports, and settings

Shop owners/admins use `/api/v1/tenant/admin/customers` for safe tenant-owned customer directory/profile/history and audited reversible status changes; `/api/v1/tenant/admin/reports` for bounded IST-aware source-of-truth reports; and `/api/v1/tenant/admin/settings` for allowlisted presentation, contact, policy, checkout-display, and storefront controls.

Customer disablement revokes active sessions but is blocked while fulfillment is active. Reports never mutate or duplicate financial records. Shop settings cannot change lifecycle, plan, slug, billing, or provider credentials; logo/banner IDs must refer to ready media owned by the tenant. Catalog storefront routes respect hidden and maintenance states. See `../docs/PHASE7_SHOP_ADMIN_MANAGEMENT_API.md`.

## Phase 7 Milestone 3 final audit

The Shop Admin backend workflow/security audit closes maintenance-mode ordering bypasses, missing product-update audit evidence, destructive partial nested settings updates, deletion of referenced branding media, and ambiguous product-report pagination. New tenant/date indexes support customer and financial reports. Existing financial, inventory, fulfillment, return/refund, and tenant-isolation invariants remain regression-tested.

See `../docs/PHASE7_SHOP_ADMIN_FINAL_AUDIT.md` for the coverage matrix, findings, storefront integration contract, external-provider dependencies, and Phase 7 completion recommendation.

## Phase 8 Milestone 1 Super Admin dashboard and shop management

Super Admin uses `/api/v1/platform/admin/dashboard` for platform-wide operational/customer-payment metrics and `/api/v1/platform/shops` for an enriched shop directory, shop detail/analytics/audit/admin review, lifecycle changes, and Shop Admin access status. Customer payment collection is explicitly separate from platform revenue.

Suspension blocks every new-order boundary through the shared storefront guard while preserving existing customer and administrative resolution obligations. Shop/member status changes are transactional and audited; disabled Shop Admin sessions are revoked. See `../docs/PHASE8_SUPER_ADMIN_M1_API.md`.

## Phase 8 Milestone 2 platform billing

Super Admin uses `/api/v1/platform/billing` to manage versioned plans, subscription lifecycle, explicit disabled-by-default fee policies, immutable ledger adjustments, draft statements and verified manual platform payments. Shop owners/admins have read-only `/api/v1/tenant/admin/billing` visibility. Customer payment funds are never automatically deducted.

Workers: `worker:subscription-transitions`, `worker:daily-fees -- YYYY-MM-DD`, and `worker:commission-assessment`. See `../docs/PHASE8_SUPER_ADMIN_M2_BILLING.md` for contracts, indexes, safety rules and unresolved live-billing decisions.

## Phase 8 Milestone 3 platform operations

Super Admin global settings, maintenance gates, audit history, support operations and redacted provider/queue status are available under `/api/v1/platform/settings`, `/operations`, `/audit`, and `/support`. Shop owners/admins use the tenant-scoped `/api/v1/tenant/admin/support` workflow. See `../docs/PHASE8_SUPER_ADMIN_M3_OPERATIONS.md`; irreversible deletion remains unimplemented and is specified only in `../docs/SHOP_DELETION_SAFETY_DESIGN.md`.

## Phase 8 Milestone 4 final audit

The final backend security, concurrency, financial-integrity and production-readiness review is documented in `../docs/PHASE8_FINAL_BACKEND_AUDIT.md`. Production prerequisites and evidence gates are tracked in `../docs/BACKEND_PRODUCTION_READINESS_CHECKLIST.md`. Passing local tests does not constitute live provider or deployment verification.
