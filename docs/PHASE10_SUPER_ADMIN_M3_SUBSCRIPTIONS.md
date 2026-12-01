# Phase 10 Milestone 3 — Super Admin Subscription Plans and Subscriptions

## Completion status

Complete. The protected platform frontend now manages versioned subscription plans and shop subscriptions through audited Phase 8 billing services. Full billing, invoices, platform-payment reconciliation and commercial policy management remain reserved for Milestone 4.

## Frontend routes

| Route | Purpose |
| --- | --- |
| `/platform/subscription-plans` | Filtered, cursor-paginated plan-version directory |
| `/platform/subscription-plans/new` | Create the next draft version for a plan code |
| `/platform/subscription-plans/:planId` | Plan terms, status, exact-version subscription count and lifecycle actions |
| `/platform/subscription-plans/:planId/edit` | Edit a draft version only |
| `/platform/subscriptions` | Filtered, cursor-paginated cross-shop subscription directory |
| `/platform/subscriptions/new` | Assign a published plan version to an eligible shop |
| `/platform/subscriptions/:subscriptionId` | Immutable snapshot, lifecycle schedule and supported actions |

The existing Subscription Plans and Subscriptions sidebar entries are enabled. Every route remains behind the platform-host and `super_admin` guards.

## API contracts

Existing Phase 8 mutations integrated:

- `POST /api/v1/platform/billing/plans`
- `PATCH /api/v1/platform/billing/plans/:id`
- `POST /api/v1/platform/billing/plans/:id/publish`
- `POST /api/v1/platform/billing/plans/:id/retire`
- `POST /api/v1/platform/billing/subscriptions`
- `GET /api/v1/platform/billing/subscriptions/:shopId`
- `POST /api/v1/platform/billing/subscriptions/:id/actions`

Minimal read APIs added for production-quality administration:

- `GET /api/v1/platform/billing/plans` now accepts bounded `search`, `status`, `code`, `limit` and cursor parameters.
- `GET /api/v1/platform/billing/plans/:id` returns the plan version and exact-version subscription count.
- `GET /api/v1/platform/billing/subscriptions` returns a bounded global directory with shop summaries and supported search/state/plan/start-date filters.
- `GET /api/v1/platform/billing/subscriptions/by-id/:id` returns the subscription, shop summary and pending plan version.

These additions are read-only, Super Admin-only and reuse the existing models. They do not create a reporting collection, alter transaction behavior or activate workers.

## Subscription plan behavior

- A plan code can have multiple versions. Reusing a code creates its next draft version; it is not treated as a duplicate commercial plan.
- Draft versions can be edited.
- Publishing makes a version immutable and updates the current entitlement definition for its code.
- Retiring prevents future assignment while retaining historical records and snapshots.
- INR form values are converted deterministically to integer paise.
- Only backend-supported quotas are shown: published products, images per product and variants per product.
- Only supported feature flags are shown: product video, advanced reporting, premium themes and CSV import/export.
- Storage limits, administrator limits, daily fees and commissions are not presented as plan fields because the backend does not model them there.

## Subscription behavior

- Assignment accepts a shop, published plan version, explicit start and optional renewal date.
- The transaction rejects overlapping scheduled, active or cancellation-scheduled subscriptions.
- Price, interval, limits, features, code and version are copied into an immutable subscription snapshot.
- Supported actions are schedule plan change, schedule cancellation, immediate cancel, expire and audited correction.
- Actions are state-aware, require confirmation and a reason, and collect a plan/effective date only where required.
- No unsupported reactivation, proration, renewal charge, automatic invoice or automatic payment is exposed.
- Shop detail pages link to filtered subscription history; subscription records link back to the shop and source plan version.

## Financial safeguards

- All monetary values remain integer paise in API payloads and persistence.
- Percentage helpers use basis points, but commission configuration is not exposed in this milestone.
- Existing subscriptions retain pricing snapshots when newer plan versions are created or published.
- Merchant order value, customer collections and refunds are never labelled as platform revenue.
- Direct UPI customer funds remain shop-owner receipts; platform fees are not deducted from them.
- Automated billing, transition workers, payment providers and commercial fee policies are not activated.

## Security and consistency

- Backend billing routes require an authenticated `super_admin`.
- The frontend uses the isolated platform authentication client and platform query cache.
- Mutation success invalidates plan, subscription, shop and platform-dashboard queries.
- Persistent plan and subscription writes retain existing audit events, transactions, overlap constraints and optimistic concurrency.
- The new global directory uses a bounded shop search and cursor pagination; it does not perform client-side full-collection pagination.
- A compound subscription directory index covers state, snapshotted plan code and descending identifier.

## Shop Owner-column correction

The existing shop-directory aggregation was confirmed to select the first active shop member as `primaryOwner`, which could display a Shop Admin. The lookup now sorts the owner role first before grouping, and an integration regression test creates an administrator before the owner to prove that the actual `shop_owner` is returned.

## Automated verification

- Frontend focused tests: 11/11 passed.
- Frontend full suite: 40/40 passed across 14 files.
- Backend focused billing/Super Admin tests: 12/12 passed.
- Backend full suite: 111/111 passed across 28 files.
- Frontend typecheck, lint and production build: passed; Vite transformed 2,375 modules.
- Backend typecheck, lint and production build: passed.

New coverage includes API query/payload contracts, plan validation, exact rupee/paise conversion, percentage/basis-point conversion, lifecycle eligibility, mutation invalidation, duplicate-submit prevention, authorization, global filters, snapshot preservation and Owner-column correctness.

## Browser and responsive verification

The actual browser authenticated through the supported Super Admin login using the ignored local demo credential file. It verified both new navigation entries, plan and subscription empty states, plan form validation, assignment validation, the real shop selector, shop-to-subscription filtered navigation, the corrected Owner column, session restoration after reload, logout and protected-route redirection. A tenant-host request to `/platform/subscriptions` redirected to `/access-denied`, confirming the platform/tenant host boundary. The browser console contained no warnings or errors.

At 320, 390, 768, 1024, 1440 and 1920 CSS pixels, the authenticated plan and assignment surfaces had no document-level horizontal overflow. At 320px the mobile navigation drawer opened and exposed both subscription entries with an accessible close control. Tables use explicit internal scrolling when populated.

The preserved demo database contained no versioned plan or subscription records, so actual plan/subscription detail screens, populated pagination, lifecycle confirmation dialogs and cross-links from populated records could not be exercised without a persistent write. Persistent commercial plan/subscription creation and lifecycle changes require an isolated disposable database and were not performed against demo records. Automated transaction-backed integration tests cover those writes without weakening the production APIs.

## Files introduced

- `frontend/src/features/platform/subscriptions/*`
- `frontend/tests/platform-subscriptions-api.test.ts`
- `frontend/tests/platform-subscriptions-validation.test.ts`
- `frontend/tests/platform-subscriptions-mutations.test.tsx`
- `frontend/tests/platform-assign-subscription-page.test.tsx`
- `docs/PHASE10_SUPER_ADMIN_M3_SUBSCRIPTIONS.md`
- `docs/CUSTOMER_STOREFRONT_DESIGN_SPEC.md`

The platform router/layout, query keys, shop detail integration, billing routes/service/validation/model, platform shop aggregation and Phase 8 integration tests were updated in place.

## Remaining limitations

- Full billing statements, invoices, ledger, daily-fee policies, commission policies and platform payment reconciliation remain Milestone 4.
- The backend has no plan-level storage quota or Shop Admin-count quota.
- Subscription reactivation, proration, automatic renewal charging and cancellation refunds are not supported.
- The assignment selectors load at most the backend maximum of 100 shops and 100 published plan versions; larger installations should add an asynchronous search selector in a later UX pass.
- Persistent browser mutations require an isolated disposable database; the preserved demo database is never used for destructive or commercial workflow testing.

## Recommended Milestone 4

Implement read-first Super Admin billing, statements/invoices, immutable ledger and explicit manual platform-payment reconciliation. Preserve merchant/platform financial separation, keep tax invoices disabled until tax policy is approved, and do not activate automated collection or commercial workers without explicit production authorization.
