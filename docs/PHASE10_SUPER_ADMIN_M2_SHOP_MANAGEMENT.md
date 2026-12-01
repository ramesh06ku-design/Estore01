# Phase 10 Milestone 2 — Super Admin Shop Management

## Status

Complete. This milestone adds the Super Admin shop directory, secure shop onboarding, shop detail and operational controls by integrating the existing Phase 8 platform APIs. It does not add or weaken backend lifecycle rules, billing rules, tenant resolution, or deletion behavior.

## Frontend routes

| Route | Purpose |
| --- | --- |
| `/platform/shops` | Searchable, cursor-paginated shop directory with status, plan and created-date filters |
| `/platform/shops/new` | Create a shop and its first owner through the supported platform API |
| `/platform/shops/:shopId` | Shop identity, plan/usage, administrators, invitations, counts, customer-payment context, alerts and audit history |

All routes are protected by the existing Super Admin route guard. Tenant-host visitors are denied platform access. Server authorization remains authoritative.

## API integration

| Method and route | Use |
| --- | --- |
| `GET /api/v1/platform/shops` | Directory; `search`, `status`, `planCode`, `from`, `to`, `limit`, and opaque cursor |
| `POST /api/v1/platform/shops` | Transactional shop plus initial owner creation |
| `GET /api/v1/platform/shops/:identifier` | Shop detail and operational summaries |
| `GET /api/v1/platform/shops/:shopId/analytics` | Shop-level counts and customer payment context |
| `GET /api/v1/platform/shops/:shopId/audit` | Cursor-paginated audit trail |
| `GET /api/v1/platform/shops/:shopId/admins` | Shop owners and administrators |
| `PATCH /api/v1/platform/shops/:shopId/status` | Supported activation, suspension and reactivation transitions |
| `PATCH /api/v1/platform/shops/:shopId/admins/:memberId/status` | Enable or disable a shop member with an audit reason |

The UI does not invent unsupported shop editing, sort, billing, subscription, or deletion endpoints. The legacy irreversible rejection operation is not exposed. Whole-shop deletion stays disabled pending the documented retention, financial and cleanup policy.

## Directory and onboarding behavior

- Search and filters are sent to the server; no cross-tenant client filtering is used.
- Pagination follows the backend opaque cursor and bounded page size.
- The table exposes name, subdomain, primary owner, status, plan, product/customer usage and creation time.
- Loading skeletons, empty results, retryable failures and narrow-screen horizontal table scrolling are included.
- Shop creation validates name, slug, owner identity and password with Zod before submission.
- Reserved/invalid slugs and backend duplicate conflicts receive actionable errors.
- Submission is disabled while pending to prevent accidental duplicate creation.
- Passwords are sent only to the existing authenticated creation endpoint and are never logged, cached or displayed after submission.

## Detail and lifecycle safeguards

- Customer collections are explicitly labelled as merchant funds, not platform revenue.
- Status and member changes require confirmation; suspension/disable actions require a reason.
- Reactivation uses the existing backend state machine and query invalidation refreshes directory, detail and dashboard data.
- Audit history displays actor domain/role, action, target, request ID and time without exposing secrets.
- Destructive deletion is rendered as a disabled policy guard, not a non-functional button.

## Development tenant-origin CORS

Exact configured origins remain accepted in every environment. Development additionally permits exactly one syntactically valid tenant label under `SHOP_BASE_DOMAIN` only when its scheme and port match an explicitly configured origin. Nested subdomains, lookalike suffixes, embedded credentials and unapproved ports are rejected. Production remains exact-origin only.

The browser verified `http://new-shop.localhost:5173` through the Vite/backend path. A lookalike origin received HTTP 403. Unit coverage exercises exact origins, valid development tenant origins and the rejection cases.

## Dashboard refinements included

- Recent shops link to the new detail route.
- Shop registration trends render the full requested date interval, filling omitted daily buckets with zero.
- Sparse/single-point series no longer create an oversized bar, and data points expose date/value tooltips.
- Metric cards are denser and customer grammar correctly distinguishes singular/plural counts.

## Security and data integrity

- Platform tokens continue to use the isolated platform authentication client and cache scope.
- No client-supplied shop ID is trusted for tenant API authorization.
- No lifecycle, member, financial or deletion checks were moved into the browser as an authority.
- Server query bounds, role checks, state transitions and audit recording remain in force.
- Browser verification did not create, suspend, reactivate, disable or delete persistent demo records. Mutation behavior is covered by automated tests.

## Verification

### Automated

- Frontend typecheck: passed.
- Frontend lint: passed.
- Frontend production build: passed (2,363 transformed modules).
- Frontend tests: 29/29 passed across 10 files; 10 tests were added for this milestone.
- Backend typecheck: passed.
- Backend lint: passed.
- Backend build: passed.
- Backend tests: 109/109 passed across 28 files.
- Focused backend CORS tests: 3/3 passed.

The added frontend tests cover API contracts, validation, duplicate-conflict messaging, lifecycle rules, sparse trend normalization, mutation cache invalidation and pending-submit duplicate prevention.

### Browser and HTTP

- Verified authenticated Super Admin session restoration and protected platform routing.
- Verified directory live data, search, status/plan filters, detail navigation, owners/admins, usage, alerts, audit history and deletion guard.
- Verified create-form validation without issuing a persistent write.
- Verified recent-shop dashboard navigation, singular customer grammar and the 30-bucket trend rendering.
- Verified a tenant hostname cannot access `/platform/shops` and is redirected to access denied.
- Verified no full-page horizontal overflow at 320, 390, 768, 1024, 1440 and 1920 CSS-pixel targets; the directory table scrolls internally at narrow widths.
- Verified actual CORS responses for a valid dynamic tenant origin and an invalid lookalike origin.

The demo dataset contained too few shops to exercise an enabled next-cursor control in the browser, although cursor contracts are integrated and the disabled terminal state was verified. Persistent create and lifecycle mutations were intentionally not performed against the preserved demo database.

## Files introduced for this milestone

- `frontend/src/features/platform/shops/*`
- `frontend/tests/platform-shops-api.test.ts`
- `frontend/tests/platform-shops-validation.test.ts`
- `frontend/tests/platform-shops-mutations.test.tsx`
- `frontend/tests/platform-create-shop-page.test.tsx`
- `backend/src/config/cors.ts`
- `backend/tests/cors-origin.test.ts`

The router, platform layout, dashboard components, API query keys, backend app CORS integration, environment example and local-development documentation were updated in place.

## Remaining limitations and next milestone

- Shop editing, advanced sort, subscription/billing management and irreversible deletion are not exposed because matching safe backend contracts are not present in this milestone.
- Browser lifecycle mutations should be exercised later with a disposable dedicated fixture database or explicit approval to create a disposable shop.
- The recommended next milestone is the Super Admin plans, subscriptions and platform billing UI over the existing Phase 8 billing contracts. It should not infer merchant customer collections as platform revenue.
