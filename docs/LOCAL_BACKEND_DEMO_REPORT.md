# EStore Website Local Backend Demo Report

Date: 2026-11-20 (Asia/Kolkata)

## Scope and safety

This report covers a local backend-only development demo. No production database, live payment, refund, shipment, email, billing worker, irreversible deletion, Git commit, or remote push was used. The isolated demo database contains no customer or commerce records.

## Local environment

- Windows PowerShell
- Node.js 22.23.2
- npm 10.9.8
- Backend: TypeScript, Express, Mongoose, native ESM
- Backend URL used: `http://127.0.0.1:4000`
- API prefix: `/api/v1`
- MongoDB: cached MongoDB Community binary 7.0.24 from the repository test infrastructure
- Demo database: `estore_local_demo`
- MongoDB URI used by the demo process: `mongodb://127.0.0.1:27017/estore_local_demo?replicaSet=rs0`

Secrets and tokens were not printed. Cashfree and Razorpay remained disabled, Shiprocket remained disabled, and email remained in development mode.

## MongoDB diagnosis and setup

The original `ECONNREFUSED 127.0.0.1:27017` was caused by the absence of a listening MongoDB server.

- MongoDB service inspection: BLOCKED by local Service Control Manager permissions.
- `mongod`, `mongosh`, and legacy `mongo` on PATH: not installed/found.
- MongoDB Compass in its common Program Files location: not found.
- Docker CLI: installed.
- Docker daemon: not running.
- Port 27017 before setup: no listener.
- Repository MongoDB binary: MongoDB 7.0.24 available under `backend/.cache/mongodb-binaries`.

An isolated MongoDB instance was launched with:

- bind address `127.0.0.1` only;
- port `27017`;
- replica-set name `rs0`;
- dedicated data directory `backend/.cache/local-demo-mongodb`.

Replica-set verification:

- PASS — `rs0` initialized.
- PASS — node reported `isWritablePrimary: true`.
- PASS — MongoDB ping returned `ok: 1`.
- PASS — logical sessions are enabled.
- PASS — an explicit transaction was aborted with zero residual documents.

## Environment configuration

The checked local configuration has development mode, port 4000, localhost shop routing, disabled Cashfree/Razorpay/Shiprocket integrations, and development email behavior. Optional blank provider credentials had already been commented out before this run.

The local `.env` MongoDB URI targets `127.0.0.1:27017` but does not include `replicaSet=rs0` and uses a different database name. It was not overwritten. The demo used a process-local `MONGODB_URI` override so the existing environment file and database selection remained untouched.

## Database initialization and indexes

`npm run db:indexes` completed successfully against `estore_local_demo`.

- PASS — 56 application collections/index namespaces initialized.
- PASS — model indexes created through the repository-supported script.
- PASS — `paymentattempts.unique_successful_direct_upi_reference` exists.
- PASS — the UTR index is unique and partial for string `manualUtr` values where status is `succeeded`.
- PASS — no collection was dropped and no existing data was reset.

## Backend startup

- PASS — Mongoose CommonJS/ESM imports load at runtime.
- PASS — environment validation completes.
- PASS — MongoDB connects.
- PASS — the API listens on port 4000.
- PASS — no port conflict or uncaught startup error occurred.

The backend was running at `http://127.0.0.1:4000` during the HTTP verification below.

## Real HTTP verification

These classifications are based on actual requests sent to the running local server, not on unit-test coverage.

| Area | Request | Result | Evidence |
| --- | --- | --- | --- |
| Infrastructure | `GET /api/v1/health` | PASS | HTTP 200, `alive` |
| Infrastructure | `GET /api/v1/health/ready` | PASS | HTTP 200, `ready` |
| Error handling | unknown route | PASS | HTTP 404, `NOT_FOUND`, request ID present |
| Validation | empty Super Admin login body | PASS | HTTP 400, `VALIDATION_ERROR` with field errors |
| Authorization | unauthenticated platform dashboard | PASS | HTTP 401, `AUTH_REQUIRED` |
| Authorization | unauthenticated platform settings | PASS | HTTP 401, `AUTH_REQUIRED` |
| Authorization | unauthenticated provider-readiness API | PASS | HTTP 401, `AUTH_REQUIRED` |
| Tenant resolution | storefront on unknown subdomain | PASS | HTTP 404, `TENANT_NOT_FOUND` |
| Tenant resolution | admin dashboard on unknown subdomain | PASS | HTTP 404, `TENANT_NOT_FOUND` |
| Payment webhook security | Cashfree webhook without signature | PASS | HTTP 401, `INVALID_WEBHOOK_SIGNATURE` |
| Payment webhook security | Razorpay webhook without signature | PASS | HTTP 401, `INVALID_WEBHOOK_SIGNATURE` |
| Shipping provider safety | Shiprocket webhook while disabled | PASS | HTTP 503, `CARRIER_WEBHOOK_DISABLED` |

## Authentication and role APIs

After explicit approval, disposable identities and data were created only in `estore_local_demo`. Generated passwords are stored in the Git-ignored `backend/.cache/local-demo-credentials.json`; passwords and bearer tokens were not written to application logs or this report.

| Area | Result | Evidence |
| --- | --- | --- |
| Super Admin login | PASS | HTTP 200 using the provisioned local Super Admin. |
| Super Admin dashboard, directory and shop detail | PASS | Authenticated HTTP requests returned 200 before and after onboarding. |
| Platform settings, operations and provider status | PASS | Authenticated HTTP requests returned 200; providers remained disabled. |
| Platform billing plan and audit listings | PASS | Authenticated HTTP requests returned 200. |
| Shop Owner administrative login | PASS | HTTP 200 with `shop_owner` role. |
| Dedicated Shop Admin login | PASS | HTTP 200 with `shop_admin` role. |
| Shop Admin dashboard, catalog and member listing | PASS | Authenticated HTTP requests returned 200. |
| Shop Admin privilege boundary | PASS | A `shop_admin` role could not change the owner role; HTTP 403. |
| Customer registration and login | PASS | Registration returned 201 and login returned 200 on the demo tenant. |
| Cross-tenant token protection | PASS | Demo-shop administrator token used on the isolation fixture tenant returned HTTP 403. |

No real identity, password, access token, or refresh token was committed.

## Disposable sample-data inventory

| Record | Count | Notes |
| --- | ---: | --- |
| Super Admin | 1 | Created through `npm run admin:create`. |
| Primary demo shop | 1 | Created pending, approved by Super Admin, later suspended/reactivated for safeguards. |
| Isolation fixture shop | 1 | Minimal second tenant used only for cross-tenant authorization. |
| Shop owners | 2 | One owner for each local shop. |
| Dedicated Shop Admin | 1 | Created through invitation and acceptance application services, then verified through HTTP login. |
| Categories | 2 | Parent and child hierarchy. |
| Products | 2 | One simple and one variable product; both published. |
| Variants | 2 | Size S and M variants. |
| Inventory items | 4 | Includes product and variant inventory; one HTTP stock adjustment was recorded. |
| Customer | 1 | Fictional tenant-scoped customer. |
| Cart | 1 | Two cart lines before checkout. |
| Order | 1 | Total `184700` paise, status `payment_review`. |
| Direct UPI attempt | 1 | Fictional evidence submitted; status `requires_review`. |
| Verified payment transactions | 0 | No payment was marked collected. |

## End-to-end workflow

The authenticated run executed 81 live HTTP checks with 81 PASS and 0 FAIL.

| Workflow | Result | Actual outcome |
| --- | --- | --- |
| Super Admin login and dashboard | PASS | Authenticated dashboard returned 200. |
| Shop onboarding | PASS | Pending shop created, listed, approved and retrieved. |
| Shop Owner and Shop Admin access | PASS | Both administrative roles logged in and accessed permitted APIs. |
| Category hierarchy | PASS | Parent and child categories created through HTTP. |
| Product and variant management | PASS | Simple product, variable product and two variants created and published. |
| Inventory management | PASS | Simple product stock adjusted by 12 through the inventory adjustment API. |
| Storefront browsing | PASS | Published categories, listings, availability filter and product detail returned 200. |
| Customer registration/login | PASS | Fictional customer registered and logged in. |
| Cart | PASS | Simple and variant lines added; cart returned two lines. |
| Shipping quote | PASS | Server-calculated delivery quote returned 200 for pincode 400001. |
| Checkout | PASS | Server-priced order created with an idempotency key. |
| Direct UPI initiation | PASS | Exact order total was snapshotted in a pending local Direct UPI attempt. |
| Fictional UTR submission | PASS | Attempt moved to `requires_review`; no collection was asserted. |
| Unsafe fulfillment prevention | PASS | Processing an unpaid order was rejected with HTTP 409. |
| Shop Admin order management | PASS | Listing, detail and an internal note succeeded. |
| Customer order history | PASS | Listing and detail returned the tenant-owned order. |
| Shop dashboard/reporting updates | PASS | Order/customer/product/UPI-review counts updated; verified revenue remained zero. |
| Tenant isolation | PASS | Cross-tenant Shop Admin token returned HTTP 403. |
| Maintenance safeguards | PASS | Storefront returned 503 while authenticated order history remained accessible. |
| Suspension safeguards | PASS | Suspended storefront was unavailable while Shop Admin obligations remained accessible; reactivation restored storefront access. |
| Paid fulfillment workflow | BLOCKED | Intentionally not run because the only payment remains unverified and no live/mock trusted payment-success endpoint is exposed by the running local API. |

Dashboard evidence after checkout:

- total orders: 1;
- gross order value: 184700 paise;
- verified collected amount: 0 paise;
- pending Direct UPI verification: 1;
- customers: 1;
- active products: 2.

No real provider operation was attempted. Detailed machine-readable HTTP results are stored in the ignored local file `backend/.cache/local-demo-e2e-results.json`.

## Automated verification

| Command | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS |
| `npm test` | PASS — 103 tests across 26 files |
| `npm audit --omit=dev` | PASS — 0 production vulnerabilities |
| `git diff --check` | PASS — only existing LF/CRLF working-copy warnings |

## Issues discovered and fixes

1. MongoDB was not running. An isolated localhost MongoDB 7.0.24 single-node replica set was started from the existing cached test binary; no software installation or system-service modification was needed.
2. The configured `.env` URI lacked `replicaSet=rs0`. The file was preserved and a process-local demo URI was used.
3. No new backend code defect was found during startup or live smoke testing. The previously fixed Mongoose CommonJS/ESM model-registry imports operated correctly.
4. No backend defect was found during the authenticated 81-request workflow; no business logic or source code change was required.
5. The first final lint attempt inspected the temporary ignored `.cache` demo harnesses and reported Node globals as undefined. The execution-only scripts were removed after use; `npm run lint` and `npm run build` were rerun successfully. Application source was unchanged.

## External-provider limitations

- Cashfree: disabled; no sandbox or live call executed.
- Razorpay: disabled; no sandbox or live call executed.
- Direct UPI: initiation and fictional evidence submission were tested. The attempt remains `requires_review`; manual approval was deliberately not performed and verified revenue remains zero.
- Shiprocket: disabled; no shipment action executed.
- Email: development mode; no external delivery executed.
- Cloudinary/media staging: not verified with live credentials.

## Restart commands

Run these commands from `C:\Users\chetan santoshmestry\Downloads\EStore website\backend` in separate PowerShell terminals.

### Terminal 1 — MongoDB

```powershell
$mongoExe = (Get-ChildItem -LiteralPath '.\.cache\mongodb-binaries' -Filter 'mongod*.exe' -File | Select-Object -First 1).FullName
New-Item -ItemType Directory -Path '.\.cache\local-demo-mongodb' -Force | Out-Null
& $mongoExe --dbpath '.\.cache\local-demo-mongodb' --port 27017 --bind_ip 127.0.0.1 --replSet rs0 --logpath '.\.cache\local-demo-mongod.log' --logappend
```

The existing demo data directory already contains the initialized `rs0` configuration. Do not run `replSetInitiate` again unless a new empty data directory is intentionally created.

### Terminal 2 — indexes and backend

```powershell
$env:MONGODB_URI = 'mongodb://127.0.0.1:27017/estore_local_demo?replicaSet=rs0'
npm run db:indexes
npm run dev
```

### Health checks

```powershell
Invoke-RestMethod 'http://127.0.0.1:4000/api/v1/health'
Invoke-RestMethod 'http://127.0.0.1:4000/api/v1/health/ready'
```

## Accessing demo credentials safely

The credentials file is local and ignored by Git:

`backend/.cache/local-demo-credentials.json`

It contains entries for `superAdmin`, `shopOwner`, `shopAdmin`, `customer`, and `isolationOwner`. To copy a password without printing it to the terminal or command history:

```powershell
$demoCredentials = Get-Content '.\.cache\local-demo-credentials.json' -Raw | ConvertFrom-Json
$demoCredentials.shopAdmin.email
Set-Clipboard -Value $demoCredentials.shopAdmin.password
```

Replace `shopAdmin` with `superAdmin`, `shopOwner`, or `customer` as required. Clear the clipboard after use:

```powershell
Set-Clipboard -Value ''
```

The tenant hostname for Shop Admin and customer requests is `demo-store.localhost:4000`. Frontend development should send tenant requests to that hostname rather than trusting a client-provided shop ID.

## Current readiness

The backend runtime, MongoDB replica set, indexes, transaction support, authenticated platform/tenant/customer APIs, catalog, inventory, cart, checkout, unverified-payment handling, dashboards, reporting, tenant isolation, maintenance controls, suspension controls and disabled-provider safeguards are ready for local frontend integration.

Paid fulfillment remains blocked by design until an authorized payment is genuinely verified or a clearly isolated trusted provider mock is added to the live local runtime. The current order must not be presented as paid or fulfilled.
