# Phase 11 — Shop Admin Frontend Roadmap

Each milestone reuses the existing backend APIs, hostname-resolved tenant context, permissions, audit rules, and financial/inventory state transitions. Fast Development Mode applies through M8; exhaustive browser and regression verification is reserved for M9.

## Milestone 1 — Dashboard, layout, and analytics

Status: complete.

- Merchant shell and role-aware navigation
- Business performance dashboard and IST date filters
- Inventory and operational summaries

## Milestone 2 — Catalog management

Status: **B — Functionally Complete With Narrow Verification Limitations**.

- Category hierarchy, products, variants, publication quotas and tenant-wide SKU feedback
- Media selection, metadata, ordering, primary image and safe detachment
- Exact `320x800`, `1440x900`, and `1920x1080` route matrix completed without document overflow
- Remaining actual-Chrome media file workflows and unsaved-navigation branches deferred to M9

The client does not reproduce SKU claims, quota transactions, image validation, cleanup, or negative-stock logic.

## Milestone 3 — Inventory management

Status: functionally complete in Fast Development Mode.

- `/admin/inventory` product/variant stock directory
- Bounded search, stock-state filters and cursor pagination
- Available, reserved, on-hand, damaged, non-resellable and low-stock threshold visibility
- Server-authoritative transactional adjustment with reason/note and negative-availability prevention
- Bounded immutable movement history using the existing report contract

## Milestone 4 — Orders and customers

Status: functionally complete in Fast Development Mode.

- `/admin/orders` and `/admin/orders/:id` directory, filters, immutable snapshot detail, pricing, delivery, timeline, notes and supported audited transitions
- `/admin/customers` and `/admin/customers/:id` directory, search, pagination, statistics, addresses, order history and guarded disable/reactivate actions
- Minimum necessary PII; historical and verified financial records remain read-only

## Milestone 5 — Payments and reconciliation

Status: functionally complete in Fast Development Mode.

- `/admin/payments` verified transaction directory, client-side bounded search/filtering and reconciliation exceptions
- `/admin/payments/review` Direct UPI evidence queue with explicit unverified-evidence warnings
- Approval requires an independent bank-receipt attestation, exact integer-paise amount, verified recipient and notes
- Rejection and exception resolution require audited reasons; provider events, deduplication and final payment state remain server-owned

## Milestone 6 — Shipping, returns and refunds

Status: functionally complete in Fast Development Mode.

- `/admin/shipments`, `/admin/shipments/new` and `/admin/shipments/:id` directories, paid-order creation, tracking detail and server-validated transitions
- `/admin/returns` and `/admin/returns/:id` return review, product inspection/disposition and refund history
- Gateway and Direct UPI refund operations retain server-side idempotency, captured/returned-value limits and transactional inventory safeguards
- Live Cashfree, Razorpay and Shiprocket operations were not activated

## Milestone 7 — Store configuration and team

Status: functionally complete in Fast Development Mode.

- `/admin/settings` manages backend-supported business identity, contact/address details, storefront visibility, maintenance messaging, checkout preferences and existing tenant-owned logo/banner media references.
- Payment, shipping and return settings use their existing tenant APIs. Direct UPI evidence remains unverified until the shop independently checks the bank receipt; platform fees are not deducted from customer payments.
- `/admin/team` is owner-only and provides bounded member listing, invitations, role changes and deactivation through `/tenant/members`. Backend ownership safeguards, last-owner protection and session revocation remain authoritative.
- The current backend does not persist storefront colors, social links or shop-level media uploads, so the client does not fabricate these controls. Member reactivation is also unavailable because no supported tenant endpoint exists.

## Milestone 8 — Subscription, platform billing and support

Status: functionally complete in Fast Development Mode.

- `/admin/subscription` combines the immutable current subscription snapshot, plan entitlements and publication-quota usage in a read-only view.
- `/admin/billing` exposes tenant-scoped outstanding balance, daily fees, commissions/reversals, immutable ledger entries and invoice/statement line items. Platform billing is explicitly separate from customer payment collection.
- `/admin/support` and `/admin/support/:id` provide ticket creation, bounded search/filtering, detail, conversation history and replies with tenant isolation.
- Tenant self-service plan changes, full subscription history, invoice-by-ID retrieval and tenant-controlled support status transitions are intentionally absent because the backend exposes no such contracts.
- No live provider credentials, external notifications, subscription mutations or financial side effects were activated.

## Milestone 9 — Final audit

- Remaining Milestone 2 actual-Chrome media selection/upload cases
- Remaining product/category/variant/pending-media unsaved-navigation branches
- Cross-module desktop/mobile responsive matrix
- Complete browser action smoke coverage for payment approval/rejection, shipment creation/transitions, return inspection and refund confirmations using isolated disposable fixtures
- Re-run the M5/M6 desktop/mobile route smoke when the local MongoDB process can bind and self-connect outside the current restricted execution environment; automated integration safeguards passed in the replica-set harness
- Recheck the development-only TanStack Query cancellation warning observed during rapid route teardown; no failed API request or user-visible defect was observed
- Complete M7/M8 desktop/mobile browser action smoke when the preserved local MongoDB replica set can run outside the restricted execution environment; API contracts, production builds and focused integration safeguards are green
- Accessibility and keyboard-only audit
- Tenant/role abuse, concurrency and complete regression suite
- Production bundle, dependency and operator-documentation review

## Cross-cutting acceptance rules

- No route trusts a browser-supplied shop identifier.
- Only the current tenant hostname and authenticated principal determine scope.
- Financial values remain integer paise until display formatting.
- Inventory mutations use backend transactional services.
- Unverified payment evidence is never represented as collected revenue.
- External providers remain disabled in automated and local-demo verification unless explicitly configured.
