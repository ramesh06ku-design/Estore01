# Phase 10 Milestone 1 — Super Admin Dashboard

## Scope and status

This milestone replaces the authenticated `/platform` foundation placeholder with a real, read-only Super Admin dashboard and refines the shared administration shell. It does not implement shop management, subscriptions, billing, invoices, support, audit-log management, or platform settings.

The implementation reuses the existing React/Vite application, hostname guards, authentication provider, rotating refresh sessions, authenticated API client, TanStack Query cache, Tailwind tokens, and backend Phase 8 platform-summary APIs. No backend business logic or security boundary was changed.

## Application layout

The shared administration shell now provides:

- a dark navy desktop sidebar with an accessible collapse/expand control;
- a keyboard-accessible mobile navigation drawer with overlay and Escape handling;
- active route styling and scrollable navigation;
- a light, bounded workspace with breadcrumbs and consistent page headers;
- an account menu with the signed-in identity, role indicator, and functional logout;
- a corrected high-contrast sidebar Sign out action;
- responsive behavior for mobile, tablet, laptop, desktop, and wide desktop widths.

Only **Overview** is enabled for the platform application. Shops, Subscription plans, Subscriptions, Billing, Invoices, Support, Audit logs, and Platform settings are visible as disabled `Soon` entries, so no unavailable route is presented as functional.

## Dashboard composition

The platform dashboard is split into typed API functions, query hooks, formatting helpers, loading skeletons, metric cards, an accessible trend visualization, and the page view. It includes:

- platform footprint cards for total, active, pending, and suspended shops;
- shop-administrator and customer identity counts;
- merchant commerce cards for gross order value, verified collections, successful refunds, and net customer collections;
- an explicit warning that customer-to-shop commerce is not EStore platform revenue;
- a 7-, 30-, or 90-day shop-registration trend using backend-supported daily ranges;
- non-zero operational alerts with a legitimate zero-alert empty state;
- the ten most recently registered shops returned by the backend;
- shop lifecycle-status distribution;
- loading, request-error, retry, refresh, empty-data, and last-updated states.

The page does not poll, fetch the complete shop directory, or calculate authoritative totals in the browser. Overview and trends are independent cached queries and share stable platform dashboard query keys.

## Integrated API contracts

All calls use the existing `authorizedRequest('platform', ...)` boundary and therefore retain access-token refresh rotation and Super Admin session isolation.

| Method | Endpoint | Use |
| --- | --- | --- |
| `GET` | `/api/v1/platform/admin/dashboard/overview` | Shop, identity, catalog, order, customer-payment, recent-shop, and alert summary |
| `GET` | `/api/v1/platform/admin/dashboard/trends?from=YYYY-MM-DD&to=YYYY-MM-DD&granularity=daily` | IST-aware shop-registration trend for the selected supported range |

The backend protects both routes with `authenticate` and `requireRole('super_admin')`. The frontend does not accept or send a tenant/shop identifier for platform analytics.

## Metric definitions

- **Total/active/pending/suspended shops:** backend lifecycle counts from the shop collection.
- **Gross order value:** backend order summary in integer paise. Cancelled and expired orders are excluded by the backend contract.
- **Verified collections:** the first immutable successful payment evidence per order. Duplicate attempts and webhook events do not add revenue.
- **Successful refunds:** successful immutable refund records in integer paise.
- **Net customer collections:** verified collections minus successful refunds.
- **Operational alerts:** backend counts for pending shop approval, Direct UPI verification, payment/refund exceptions, shipment exceptions, returns awaiting review, and refunds awaiting action. Zero is displayed as a valid state.
- **Shop registration trend:** backend historical aggregation grouped by Asia/Kolkata calendar days converted to UTC query boundaries.

All monetary values remain integer paise until display and are formatted as INR. Dates use backend-supplied ISO timestamps and Asia/Kolkata presentation.

## API limitations

`platformRevenue` is currently `null`. The dashboard therefore labels platform revenue as unavailable and never substitutes gross merchant sales, verified customer collections, subscription fees, commissions, or estimates. The current backend contract also does not expose authoritative outstanding billing, subscription distribution, revenue trends, or a general recent-activity feed, so those metrics are intentionally absent.

The shop-registration chart is the only historical chart in this milestone because it is the historical series supported by the current contract.

## Security and authentication verification

- `/platform` remains wrapped by the platform hostname guard and `super_admin` protected route.
- A tenant hostname navigating to `/platform` was redirected to `/access-denied`.
- An unauthenticated platform tab navigating to an administrative route was redirected to `/platform/login`.
- Reloading the authenticated dashboard restored the Super Admin session through the existing session mechanism.
- Logout removed the platform session and a subsequent direct `/platform` navigation returned to `/platform/login`.
- Existing Shop Owner, Shop Admin, and Customer browser sessions were reloaded successfully on the tenant hostname after the change.
- No demo password, access token, or refresh token was written to source, logs, screenshots, tests, or the production bundle.
- Browser console inspection reported no warnings or errors for the live platform dashboard run.

Automated authentication regressions continue to cover concurrent refresh coalescing, rotated-token retry, login/logout query-cache clearing, and per-domain session-storage isolation.

## Responsive browser verification

The live application was tested in Google Chrome against the local Vite proxy, Express API, and the preserved `estore_local_demo` MongoDB replica set.

| Width | Result |
| ---: | --- |
| 320 px | Mobile header/drawer active; content geometry remained inside the viewport; no DOM horizontal overflow |
| 390 px | Mobile drawer open/close and controls verified; no DOM horizontal overflow |
| 768 px | Tablet layout retained mobile navigation and readable bounded content; no DOM horizontal overflow |
| 1024 px | Desktop sidebar activated and mobile trigger was hidden; no DOM horizontal overflow |
| 1440 px | Expanded/collapsed sidebar, account menu, chart, cards, and table verified |
| 1920 px | Workspace respected the maximum content width and remained centered without overflow |

Live controls verified: desktop sidebar collapse/expand, mobile drawer open/close, account dropdown, 7-day date filter, manual data refresh, session restoration, logout, and protected-route redirect. Loading, request-error, retry, and empty-series states are deterministic component-test scenarios; the real browser run used successful non-empty backend data and did not fabricate an API failure.

The Vite development proxy forwarded real platform API traffic from `localhost:5173`. Tenant pages on `demo-store.localhost:5173` continued to resolve the shop from the hostname and loaded real tenant data.

## Automated verification

Final commands executed on 27 November 2026:

| Project | Command | Result |
| --- | --- | --- |
| Frontend | `npm run typecheck` | Passed |
| Frontend | `npm run lint` | Passed |
| Frontend | `npm run build` | Passed; 2,350 modules transformed |
| Frontend | `npm test -- --run` | 6 files, 19/19 tests passed |
| Backend | `npm test -- --run` | 27 files, 106/106 tests passed |

Seven dashboard-specific tests were added. They cover real endpoint paths and query serialization, paise/IST formatting, supported metric rendering, merchant-versus-platform revenue labeling, zero and non-zero alerts, range/refresh controls, bounded recent-shop empty state, and empty historical trend handling.

The first backend test attempt was blocked before collection by the execution sandbox denying an ephemeral localhost replica-set connection. After localhost network permission was granted, the unchanged full backend suite passed. This was not an application or test failure.

## Files created

- `frontend/src/features/platform/dashboard/api.ts`
- `frontend/src/features/platform/dashboard/dashboard-skeleton.tsx`
- `frontend/src/features/platform/dashboard/format.ts`
- `frontend/src/features/platform/dashboard/metric-card.tsx`
- `frontend/src/features/platform/dashboard/platform-dashboard-view.tsx`
- `frontend/src/features/platform/dashboard/trend-chart.tsx`
- `frontend/src/features/platform/dashboard/types.ts`
- `frontend/src/features/platform/dashboard/use-platform-dashboard.ts`
- `frontend/tests/platform-dashboard-api.test.ts`
- `frontend/tests/platform-dashboard.test.tsx`
- `docs/PHASE10_SUPER_ADMIN_M1_DASHBOARD.md`

## Files modified

- `frontend/src/features/platform/platform-home-page.tsx`
- `frontend/src/layouts/platform/platform-layout.tsx`
- `frontend/src/layouts/shared/admin-shell.tsx`
- `frontend/src/services/api/query-keys.ts`

No backend source file was modified for this milestone.

## Remaining limitations and next milestone

- Recognized SaaS/platform revenue and outstanding billing remain unavailable until the backend exposes an authoritative contract.
- Future platform navigation entries remain disabled.
- The current recent-shop result is the backend-bounded top ten; no shop-management interaction is included.
- Live error-state rendering was not forced against the real API because doing so would intentionally disrupt a healthy local environment; automated tests cover the state.

Recommended Phase 10 Milestone 2 scope: implement the Super Admin **Shop Management** frontend against the existing platform shop directory/detail/lifecycle APIs, including server pagination, search and filters, safe lifecycle actions, member views, audit history, and the same platform RBAC and hostname protections. Billing and subscriptions should remain separate later milestones.
