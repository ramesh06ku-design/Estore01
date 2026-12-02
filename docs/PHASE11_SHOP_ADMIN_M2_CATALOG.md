# Phase 11 Milestone 2 — Shop Admin Catalog

## Scope and implementation

The protected Shop Owner/Shop Admin workspace now exposes product and category directories, draft product creation and editing, product detail, publication lifecycle actions, category hierarchy management, variant creation/archive, media visibility/removal, subscription limits, and read-only inventory. Inventory mutations remain disabled for Milestone 3.

Frontend routes: `/admin/products`, `/admin/products/new`, `/admin/products/:id`, `/admin/products/:id/edit`, `/admin/categories`, `/admin/categories/new`, and `/admin/categories/:id/edit`.

## Integrated APIs

- `GET/POST /tenant/admin/catalog/products`
- `GET/PATCH /tenant/admin/catalog/products/:id`
- `POST /tenant/admin/catalog/products/:id/publish|unpublish|archive`
- `POST /tenant/admin/catalog/products/:id/variants`
- `PATCH/DELETE /tenant/admin/catalog/products/:productId/variants/:variantId`
- `GET/POST /tenant/admin/catalog/categories`
- `PATCH/DELETE /tenant/admin/catalog/categories/:id`
- `GET /tenant/admin/catalog/entitlements`
- `POST /tenant/admin/catalog/media/authorize`, `POST /media/:id/complete`, `DELETE /media/:id`

The server resolves the shop from the hostname and authenticated principal; the UI never submits a `shopId`. Catalog reads are bounded to 100 records (20 in the product UI) with cursor pagination. Existing tenant slug, SKU-claim, category-cycle, media ownership, publication quota and transaction safeguards remain authoritative.

## Backend read-contract addition

Product detail now returns tenant-scoped variants, inventory items with computed `availableStock = stockOnHand - reservedStock`, and bounded resource media. Admin product lists include batched variant, inventory and primary-image summaries and support `productType` plus available/unavailable filtering. These are read-only projections built from existing collections; no collection or index was added and no N+1 reads are performed.

## Pricing, publication and media

INR text is parsed digit-by-digit into integer paise; compare-at price cannot be below the selling price. Publishing remains an atomic server operation backed by `ShopUsage`; the client only displays the current plan limit. Archived product/variant records are not permanently deleted.

The UI does not activate Cloudinary or claim local previews as uploads. Live-provider upload and deletion verification remains pending until separately authorized credentials are configured. Existing cleanup leases and orphan safeguards are unchanged.

## Security and compatibility

Both `shop_owner` and `shop_admin` use the existing authenticated catalog router. Customers and unauthenticated callers are rejected by route guards and backend middleware. Cross-tenant product, category, variant and media identifiers are rejected by shop-scoped queries. Product descriptions render as text, not HTML. Historical order snapshots are untouched.

## Verification and limitations

Automated checks cover exact paise conversion, client-side validation, and tenant-safe request construction in addition to the existing backend catalog/SKU/media/quota suite. Actual live Cloudinary verification is intentionally unavailable. Variant editing currently exposes safe create/archive operations; existing identifiers are preserved. Category images use the existing media contract but a live-provider upload is not activated. Full inventory adjustment and movement interfaces are Milestone 3.

Final local gates: backend 114/114 tests across 28 files; frontend 60/60 tests across 22 files; both typechecks and production builds passed; both production dependency audits reported zero vulnerabilities. Frontend ESLint passed with two non-blocking React compiler/Fast Refresh warnings in the React Hook Form component. `git diff --check` reported no whitespace errors (only existing Windows LF/CRLF notices). The frontend source measures 359,644 bytes across 127 files; production output measures 750,980 bytes across 97 files.

Actual Chrome and six-viewport verification were not executed in this pass, so no browser or responsive claim is made. No disposable browser database was created, and the preserved `estore_local_demo` database was not touched. Ports 27017, 4000, and 5173 were free at final inspection.

## Recommended Milestone 3

Build role-authorized inventory directory, movement history, adjustments, damaged/non-resellable buckets, concurrency feedback, and variant-level stock workflows using the existing inventory transaction services.

## Continuation completion

Existing variants can now be edited in place for the fields supported by the backend: SKU, option values, integer-paise selling price, and active/disabled state. Updates retain the variant `_id`, inventory relationship, and historical order snapshots. Unsupported compare-at price, weight, dimensions, and alternative text were not added because those fields are absent from the current schemas.

Product and category media now share an accessible media manager. It validates JPEG/PNG/GIF/WebP and the 10 MB limit before authorization, displays explicitly labelled local previews, permits removal before upload, supports retry after failure, registers through the existing authorize/complete flow, revokes object URLs, and exposes persisted primary selection, ordering buttons, and safe deletion. `PATCH /tenant/admin/catalog/media/:id` is the only new mutation contract; it updates existing `MediaAsset` metadata transactionally, clears sibling primary flags, remains tenant-scoped, and records an audit event. No provider secret or new collection is introduced. Category lists receive a bounded batched media projection so editing can display the registered category image.

Product and category forms now protect dirty internal anchor navigation as well as refresh/tab close. Variant editors use the same confirmation protection. Successful saves clear or leave the dirty state through the existing form/query lifecycle. React Hook Form's non-memoizable `watch` call was replaced with `useWatch`, and product mapping moved out of the component module; frontend ESLint now passes with zero warnings.

### Continuation verification

- Backend: typecheck, ESLint, production build, and **115/115 tests across 28 files** passed.
- Frontend: typecheck, ESLint with zero warnings, production build, and **64/64 tests across 23 files** passed.
- Combined: **179/179 tests passed**.
- Both production dependency audits: zero vulnerabilities.
- `git diff --check`: no whitespace errors; the repository continues to emit existing Windows LF/CRLF notices.
- Source: 373,818 bytes across 131 files (partial baseline: 359,644 bytes / 127 files).
- Production output: 760,244 bytes across 99 files (partial baseline: 750,980 bytes / 97 files).
- Main JavaScript: 346.26 kB / 104.87 kB gzip (partial baseline: 346.17 kB / 104.81 kB gzip).

The isolated `estore_p11_m2_browser_test` environment was not started in this continuation, so no persistent synthetic data was written and `estore_local_demo` remained untouched. Actual Chrome workflows, the six deterministic viewport matrix, two-tenant browser checks, and local HTTP performance measurements remain unverified. Live Cloudinary staging also remains pending. Final verdict: **B — Functionally Complete With Verification Limitations**. Milestone 3 must not begin until the remaining environmental verification is completed or explicitly accepted.

## Final verification continuation — 1 December 2026

### Isolated environment and browser preflight

Chrome automation, deterministic viewport overrides, DOM inspection, JavaScript dialogs, console logs, screenshots, and real local navigation were available. Verification used only `estore_p11_m2_browser_test`; the connected database name was positively checked before fixture writes. Two shops, owner/admin/customer principals, parent/child categories, simple and variable products, draft/published/archived records, inventory, registered development-media metadata, a publication-quota scenario, and an immutable historical order snapshot were created. Cloudinary, payments, shipping, external email, and billing workers remained disabled.

### Actual Chrome results

Passed: Shop Owner login, Shop Admin login, session restoration after reload, Products/Categories navigation, logout, protected-route redirect, populated directory, search, category/type/availability/status filters, cursor pagination, draft creation, product editing/detail, publication confirmation, mobile navigation, variant price update persistence, primary-image persistence, gallery ordering persistence, and representative browser cross-tenant denial. The persisted variant retained its identifier and inventory relationship. The second shop saw `Product unavailable / Product not found` for a first-shop product identifier.

Unsaved product navigation displayed a real confirmation dialog; choosing **stay** retained the unsaved value. The second discard attempt, browser back/forward protection, category/variant dirty-state confirmation, pending-media dirty protection, and successful-save dirty reset were not all completed in Chrome. Their component coverage remains green, but they are recorded as browser-unverified rather than inferred.

File selection through the attached Chrome automation could not reuse the browser-generated disposable download path in a subsequent file chooser. Consequently valid/invalid/oversize selection, local preview/removal, multi-select limits, provider-failure recovery, and category preview remain actual-Chrome-unverified. Existing registered-media display, primary selection, accessible arrow ordering controls, safe API ownership, and persisted ordering were verified. Live Cloudinary remains intentionally deferred.

### Responsive browser evidence

One real SPA session traversed all seven routes at six deterministic sizes (42 combinations), confirming the expected headings and route identities. The executed sizes were `320x720`, `390x844`, `768x1024`, `1024x768`, `1280x800`, and `1536x900`. This exposed a real Windows-scrollbar defect at 320 px: global `min-width: 320px` forced document-level horizontal scrolling. The smallest correction changed the root/body minimum width to zero. All seven 320 px route cases were repeated and reported equal document `clientWidth`/`scrollWidth` with no horizontal overflow.

The exact requested matrix (`320x800`, `390x844`, `768x1024`, `1024x768`, `1440x900`, `1920x1080`) was therefore not fully executed: three of the six dimensions differ. The completed matrix is useful browser evidence but is not represented as the exact acceptance matrix.

### Two-tenant HTTP authorization

Actual authenticated HTTP results: same-tenant product read `200`; other-tenant product read/edit/archive `404`; other-tenant category edit `404`; other-tenant variant edit `404`; other-tenant media authorize/primary/reorder/remove `404`; cross-tenant token reuse `403`; customer merchant-API access `403`; unauthenticated access `401`. Shop B's product name, status, SKU, and two-media association were unchanged after the attempts.

### Local HTTP measurements

Each endpoint received one warm-up and ten sequential measured requests against 29 active catalog fixtures. Values are local development observations, not production guarantees.

| Request | HTTP | Min ms | Median ms | p95/max ms | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Product directory | 200 | 14.68 | 16.39 | 21.24 | 13,050 |
| Search | 200 | 15.89 | 17.28 | 24.77 | 13,015 |
| Product type | 200 | 12.82 | 15.24 | 18.72 | 734 |
| Availability | 200 | 18.65 | 19.42 | 22.26 | 9,248 |
| Cursor page | 200 | 13.09 | 14.58 | 16.62 | 4,070 |
| Product detail (variants/media/inventory) | 200 | 13.36 | 13.87 | 16.19 | 2,973 |
| Category directory | 200 | 13.45 | 15.21 | 18.47 | 828 |

Catalog summaries use bounded batched variant/inventory/media queries and the detail response returns those resources together; no request-per-row N+1 pattern was observed and no index change was justified.

### Defect correction and verdict

Confirmed defect: `html`/`body` minimum width combined with the Windows vertical scrollbar to create horizontal scrolling at a 320 px viewport. Fixed in `frontend/src/styles/index.css`; all seven affected routes passed an actual 320 px browser recheck.

Final verdict remains **B — Functionally Complete With Narrow Verification Limitations** because the exact six-size matrix and the listed file-selection/dirty-navigation Chrome cases were not completed. No critical or high-severity security or data-integrity defect remains. Milestone 3 should begin only after these browser-only acceptance checks are completed or explicitly accepted.

On 2 December 2026 the remaining browser-only checks were explicitly accepted for deferral to the Milestone 9 final audit. The exact `320x800`, `1440x900`, and `1920x1080` seven-route matrix was completed without document-level horizontal overflow before the closure environment was removed. Chrome media file selection remained blocked by the automation extension's local-file permission, and the unfinished dirty-navigation branches remain unclaimed. Verdict B is intentionally preserved while Fast Development Mode proceeds.

### Final automated gates and cleanup

- Backend typecheck, ESLint (zero warnings), production build, **115/115 tests across 28 files**, and production audit passed; audit reported zero vulnerabilities.
- Frontend typecheck, ESLint (zero warnings), production build, **64/64 tests across 23 files**, and production audit passed; audit reported zero vulnerabilities.
- Combined automated result: **179/179 passing**.
- `git diff --check` reported no whitespace errors; only the repository's existing Windows LF/CRLF conversion notices were emitted.
- `estore_p11_m2_browser_test` was positively identified and removed. `estore_local_demo` was positively confirmed present after cleanup.
- Temporary fixture credentials, seed script, and disposable media page were removed. Backend, frontend, and MongoDB processes started for verification were stopped.
