# Phase 9 Milestone 1 — Frontend architecture and foundation

## Scope

This milestone adds a new `frontend` workspace without changing backend business logic. It provides production-oriented application plumbing and deliberately stops before catalog, cart, checkout, dashboard, or management feature implementation.

## Technology

- React 19 and strict TypeScript 5.9
- Vite 8 with route-level chunks
- Tailwind CSS 4 design tokens
- React Router 7
- TanStack Query 5
- React Hook Form with Zod schemas
- Lucide icons
- Vitest, Testing Library, jsdom, and ESLint typed rules

Dependencies are pinned in `frontend/package-lock.json`. The package requires Node.js 20.19 or newer.

## Application surfaces and routes

| Surface | Host | Public routes | Protected routes |
| --- | --- | --- | --- |
| Platform | configured platform host (`localhost` by default) | `/platform/login` | `/platform` (`super_admin`) |
| Storefront | tenant subdomain | `/`, `/login`, `/register` | `/account`, `/account/cart` (`customer`) |
| Shop admin | tenant subdomain | `/admin/login` | `/admin` (`shop_owner` or `shop_admin`) |

Unknown routes render a 404 state. A surface opened on the wrong kind of host renders access denied. Unauthorized protected routes retain their requested location and redirect to the correct login.

## Tenant resolution

`VITE_PLATFORM_HOST` and `VITE_TENANT_BASE_DOMAIN` distinguish platform and tenant hosts. On `*.localhost`, the first subdomain is treated as the tenant slug. The frontend uses this only for routing and labels; the backend resolves and authorizes the tenant from the actual request hostname.

During development, Vite proxies `/api` to `127.0.0.1:4000` with `changeOrigin: false`. This is essential: changing the origin host would collapse every tenant request into `localhost` and defeat server-resolved tenant context.

## Design system and UX foundation

The CSS token layer defines brand, semantic status, surface, radius, shadow, focus, typography, and responsive behavior. Shared primitives cover buttons, inputs, passwords, cards, badges, alerts, skeletons, empty/error states, toasts, breadcrumbs, and page headers.

Platform and shop-admin shells include responsive navigation, identity display, and logout. The storefront shell includes the real shop name, customer navigation, and footer. Loading, empty, error, forbidden, and not-found states are explicit. Forms have labels, autocomplete hints, inline validation, visible focus, and keyboard-operable controls.

No placeholder orders, revenue, products, or other business metrics are presented as real data. Foundation pages clearly identify features that belong to later milestones.

## Authentication and data access

The API client understands the backend success/error envelopes and Zod field errors. Platform, shop-member, and customer authentication use the existing login, registration, refresh, and logout endpoints.

Sessions are separated by hostname and auth domain. Access tokens stay in memory. The opaque refresh token and principal summary live in per-tab `sessionStorage`; they are not placed in URLs, logs, or source. Refresh requests are coalesced to protect rotating refresh tokens, and an authorized request retries only once after a 401. TanStack Query has bounded read retries and no mutation retries.

Client guards are presentation safeguards, not a security boundary. Every protected API call still relies on backend role and tenant enforcement.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api/v1` | API prefix; relative is recommended for hostname preservation |
| `VITE_PLATFORM_HOST` | `localhost` | Host allowed to render platform administration |
| `VITE_TENANT_BASE_DOMAIN` | `localhost` | Base domain under which tenant subdomains are resolved |

Configuration is parsed by Zod on startup. Use an ignored `.env.local` for local overrides. Vite variables are public browser configuration and must never contain secrets.

## Local operation

Start the preserved single-node MongoDB replica set in its own PowerShell terminal:

```powershell
cd "C:\Users\chetan santoshmestry\Downloads\EStore website\backend"
$mongoExe = (Resolve-Path ".\.cache\mongodb-binaries\mongod-x64-win32-7.0.24.exe").Path
& $mongoExe --dbpath ".\.cache\local-demo-mongodb" --port 27017 --bind_ip 127.0.0.1 --replSet rs0 --logpath ".\.cache\local-demo-mongod.log" --logappend
```

The existing data directory already contains the initialized `rs0` configuration; do not run `replSetInitiate` again. Start the API in a second terminal:

```powershell
cd "C:\Users\chetan santoshmestry\Downloads\EStore website\backend"
$env:MONGODB_URI = "mongodb://127.0.0.1:27017/estore_local_demo?replicaSet=rs0"
$env:SHOP_BASE_DOMAIN = "localhost"
npm run dev
```

Then start the frontend in a third terminal:

```powershell
cd "C:\Users\chetan santoshmestry\Downloads\EStore website\frontend"
npm ci
npm run dev
```

Verified router URLs are:

- Super Admin: `http://localhost:5173/platform/login`
- Demo storefront: `http://demo-store.localhost:5173/`
- Shop Admin: `http://demo-store.localhost:5173/admin/login`
- Customer login: `http://demo-store.localhost:5173/login`
- Customer registration: `http://demo-store.localhost:5173/register`

Use separately provisioned demo credentials; do not embed them in scripts or documentation.

### Windows wildcard localhost behavior

Chromium resolves `*.localhost` to the loopback interface and the verified browser URL is `http://demo-store.localhost:5173/`. Some Windows command-line DNS clients, including PowerShell on the verified machine, do not resolve wildcard localhost names. This is a client resolver limitation, not a reason to replace the tenant hostname with `localhost`.

For command-line checks, preserve the tenant `Host` header explicitly:

```powershell
curl.exe --resolve demo-store.localhost:4000:127.0.0.1 http://demo-store.localhost:4000/api/v1/tenant/shop
```

If a browser also fails to resolve the name, add `127.0.0.1 demo-store.localhost` to the Windows hosts file from an elevated editor, then retry. Production must use real DNS wildcard records for the configured shop base domain.

## Validation commands

```powershell
npm run typecheck
npm run lint
npm run build
npm test
```

The final suite contains 12 tests across four files. It covers hostname/tenant parsing, backend envelopes, validation errors, authorization headers, network failures, domain-isolated session storage, malformed-session rejection, refresh-token coalescing, rotated-token retries, logout cleanup, and authentication-aware query-cache clearing. Live verification additionally exercised platform, shop-admin, and customer authentication against the local backend.

Browser verification is distinct from direct API verification:

- Browser: responsive storefront rendering, real tenant name/status, invalid-login feedback, and protected-route redirects.
- Direct local HTTP API: platform login/dashboard/logout, shop-owner login/dashboard/logout, customer login/logout, health, and readiness.

## Performance and storage

Routes and shells are lazy-loaded. The build emits cacheable hashed assets, and no source map is produced by default. TanStack Query prevents duplicate shop-context requests. `node_modules`, `dist`, coverage, caches, and all environment files are ignored and should be excluded from backups.

## Deferred work

- Catalog and product browsing UI
- Production cart and checkout flows
- Customer order history and account management
- Shop and platform dashboards and management screens
- Password reset/MFA UX (no matching public contract was added here)
- Production deployment headers, CDN policy, CSP, and observability integration

These are later milestones; the current foundation is structured to add them by feature without replacing routing, authentication, tenant resolution, or the design system.
