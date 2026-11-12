# Backend module blueprint

All modules will live in `backend/src/modules/<name>/` as required, typically with `*.model.ts`, `*.validation.ts`, `*.repository.ts`, `*.service.ts`, `*.controller.ts`, `*.routes.ts` (skip unnecessary layers). Do **not** treat a placeholder folder as implemented.

## Identity and tenancy
- auth, users, tenants, shops, shop-members, shop-domains, shop-settings, customers
- Customer identity unique on `{shopId,emailNormalized}`; shop admins authorized via shop memberships. Tenant must be resolved from a validated host, not untrusted client input. Reserve system subdomains.
- Phase 2 implements refresh sessions, account action tokens, shop invitations, member roles, lifecycle audit events, and an email-provider abstraction. Phase 4 adds tenant/customer cart and order access without changing identity boundaries.

## Commerce
- categories, products, inventory, media, reviews, carts, wishlists, coupons, checkout, orders
- Atomic stock reservation and expiry, immutable order line-item snapshots, single-shop checkout, integer minor currency units.
- Implemented Phase 4 modules: `carts` for persistent repriced carts and `orders` for idempotent checkout, order snapshots, lifecycle history, reservations, expiry, and Shop Admin management.

## Payments
- payments/razorpay: approved provider onboarding, secure webhooks, idempotency and reconciliation.
- payments/direct-upi: shop UPI ID settings, exact-amount QR/deep link, optional UTR/screenshot, manual seller receipt verification, duplicate-reference detection, refund review. UPI deep links **prefill** amount but cannot guarantee payer cannot edit it.
- Do not mark direct UPI orders paid based solely on user input or screenshot. Snapshot UPI ID and amount per payment attempt.
- Phase 5 implements Cashfree UPI as the primary automatic adapter, Direct UPI manual verification, an optional disabled-by-default Razorpay adapter, durable webhook intake, immutable financial evidence, and reconciliation queues.

## Finance
- billing, commissions, ledger, settlements, banking, subscriptions, plans, entitlements
- Default proposed 2% commission and ₹30 per eligible active day; separate daily invoicing for direct UPI, no automatic deduction. Effective-dated fee configs, immutable ledger, reconciliation and idempotent daily billing.

## Operations
- shipping (Shiprocket/self/hybrid), returns, refunds, taxes, invoices, notifications, analytics, reports, audit, platform-settings, shop-deletion.
- Deletion is an authenticated two-step, auditable, resumable process. Block new orders, check obligations, remove tenant operational data and external media, retain/anonymize mandatory records, preserve shared users.

## Integrations
`backend/src/integrations/`: razorpay, shiprocket, cloudinary, bunny-stream, email. Background workers in `backend/src/jobs/`: billing, subscriptions, payments, notifications, shop-cleanup.

## Open policies before implementing financial modules
- Razorpay settlement/account model and provider approval
- UPI verification timeout, refund/dispute process, proof retention
- Commission eligible-sales basis, refunds, daily-fee eligibility, due dates and grace periods
- GST registration, seller invoice responsibility, tax inclusivity and HSN/SAC
- Shop deletion retention, unresolved orders/payouts, domain reuse and archival
- Final production domain (indiastore.com is an illustrative placeholder)
