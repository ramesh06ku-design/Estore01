# Phase 11 Milestone 1 — Shop Admin Dashboard

## Status

Implemented and verified on 30 November 2026. This milestone adds the read-only Shop Admin dashboard and merchant workspace navigation. It does not add catalog, order, payment, fulfillment, billing, or settings mutations.

## Routes and access

| Frontend route | Access | Purpose |
| --- | --- | --- |
| `/admin/login` | Public tenant route | Shop owner and shop admin sign-in |
| `/admin` | `shop_owner`, `shop_admin` | Tenant-scoped business dashboard |
| `/` | Public tenant route | Storefront link from the dashboard |

The tenant is resolved from the request hostname. The frontend never accepts a `shopId` query parameter or request-body override. Authentication remains in the `shop_member` domain and is separate from platform and customer sessions.

## Backend API contracts used

All calls use the existing `/api/v1` prefix, the bearer token managed by `AuthProvider`, and the current tenant hostname.

| Method and path | Query | Dashboard use |
| --- | --- | --- |
| `GET /tenant/shop/admin` | none | Shop name, slug, and lifecycle status in the shell |
| `GET /tenant/admin/dashboard/overview` | none | Lifetime shop totals and current operational counts |
| `GET /tenant/admin/dashboard/sales` | `from`, `to`, `granularity` | Selected-period sales, payments, refunds, methods, statuses, and trends |
| `GET /tenant/admin/dashboard/inventory` | `from`, `to`, `limit=8` | Stock totals, low/out-of-stock items, movements, and publication quota |
| `GET /tenant/admin/dashboard/orders` | `limit=8` | Bounded recent and operational order queues |
| `GET /tenant/admin/dashboard/alerts` | `limit=20` | Bounded, prioritized merchant alerts |

The dashboard intentionally does not call write endpoints. Query keys are rooted at `['shop-member', 'dashboard']`, so manual refresh invalidates only Shop Admin dashboard data. Login and logout still clear the complete query cache to prevent identity-to-identity data retention.

## Metric definitions

- **Gross order value:** Sum of non-cancelled, non-expired order totals. It is not collected cash, platform revenue, or profit.
- **Orders:** Unique order records within the selected IST calendar range.
- **Verified collections:** One verified successful payment amount per order. Repeated provider/webhook transaction records do not multiply revenue.
- **Successful refunds:** Deduplicated successful refund transactions only.
- **Net verified collections:** Verified collections minus successful refunds. The UI explicitly says this is not profit.
- **Average order value:** Gross order value divided by unique non-cancelled/non-expired orders.
- **Available stock:** `stockOnHand - reservedStock`.
- **Low stock:** Positive available stock at or below the configured threshold.
- **Out of stock:** Available stock less than or equal to zero.
- **Lifetime overview:** Overview cards use all-time shop data; selected-period cards and charts use the active date filter. The two scopes are labelled separately.

Money is returned and calculated in integer paise and formatted as INR only at presentation time. No client-side financial aggregation replaces backend definitions.

## Date filters

The presets are Today, 7 days, 30 days, This month, and Custom. Date keys are generated with the `Asia/Kolkata` timezone and sent as inclusive `YYYY-MM-DD` values. The backend converts IST calendar boundaries to UTC for MongoDB queries. Granularity is selected as daily up to 60 days, weekly through 180 days, and monthly beyond 180 days.

## Layout and responsive behavior

- Shared merchant shell with real shop name, slug, lifecycle status, member identity, and role.
- Dashboard is the only enabled milestone route. Later modules are visible as disabled “Soon” entries and cannot navigate to unfinished pages.
- Team management appears only for `shop_owner`.
- Mobile navigation is a labelled modal dialog, closes safely, and preserves focus behavior supplied by the shared shell.
- Tables and charts scroll inside their own bounded containers. The page itself has no horizontal overflow.
- Loading skeletons, API error retry, legitimate empty states, refresh state, and last-updated time are present.
- Customer references in recent orders are masked; customer names, emails, phones, and addresses are not exposed by this dashboard.

## Browser verification

Real Chrome browser verification used the isolated database `estore_p11_m1_browser_test` with two active fictional shops:

- Populated shop: owner and admin access, two orders, one verified collection, a duplicate payment event, products, inventory, a Direct UPI review, and low stock.
- Empty shop: zero orders, customers, products, inventory, payments, refunds, and alerts.

Observed results:

- Owner and admin login both reached `/admin` and loaded the same tenant-scoped business data.
- Owner navigation included Team management; admin navigation did not.
- Verified collections remained ₹750 even though the fixture contained two successful transaction events for the same ₹750 order.
- The populated dashboard showed two orders and ₹1,650 gross order value.
- The empty tenant showed all-zero metrics and explicit empty states, with no populated-tenant records.
- Signing out and requesting `/admin` redirected to `/admin/login`.
- Today filtering used the IST date boundary.
- Exact viewport checks passed at 320×700, 390×844, 768×1024, 1024×768, 1440×900, and 1920×1080. Each viewport reported page width at or below the viewport width; mobile navigation appeared below 1024 px and desktop navigation at 1024 px and above.

Direct HTTP checks were performed separately from browser checks: health `200`, readiness `200`, same-tenant dashboard `200`, and reusing the populated tenant token against the empty tenant hostname `403`.

## Tests

`frontend/tests/shop-admin-dashboard.test.tsx` covers IST dates, inclusive presets, endpoint serialization, bounded limits, financial wording, masked customer references, populated rendering, and empty states.

`frontend/tests/shop-admin-navigation.test.tsx` covers the single enabled route, owner-only team navigation, and correct active navigation on nested `/admin/*` paths.

Existing backend dashboard integration tests continue to cover metric accuracy, verified payment/refund deduplication, tenant isolation, unauthorized access, IST boundaries, inventory availability, queues, and invalid filters.

## Security and performance safeguards

- Server-resolved tenant context and role middleware remain authoritative.
- No backend security control or route permission was weakened.
- No client-supplied tenant identifier is used.
- API calls are bounded (`8` rows for inventory/orders and `20` alerts).
- The UI performs no analytics writes and no N+1 follow-up requests.
- Existing indexed backend aggregations and immutable order/payment/refund records remain the source of truth.
- Access tokens remain in memory; only refresh-token session material follows the existing storage implementation.

## Known limitations

- Product, category, inventory, order, customer, payment, fulfillment, returns, settings, subscription, billing, and support workspaces are planned but disabled in this milestone.
- Recent order data does not include a customer display name; the dashboard intentionally shows a masked identifier rather than fetching or inventing PII.
- Trend visualization is a dependency-free bar chart and does not provide drill-down interactions.
- Live external payment, Cloudinary, email, shipping, and billing providers were not activated.
- Windows wildcard tenant hostnames use `<slug>.localhost`, which modern browsers resolve locally. If a local environment does not resolve wildcard localhost names, add explicit hosts-file entries or use the documented local proxy/hostname setup; do not fall back to a client-provided shop identifier.

## Local startup

From the project root in PowerShell:

```powershell
.\scripts\Start-Dev.ps1
.\scripts\Get-DevStatus.ps1
```

Then open `http://<shop-slug>.localhost:5173/admin/login`. Stop all verified EStore development services with:

```powershell
.\scripts\Stop-Dev.ps1
```

