# Phase 10 Milestone 4 — Super Admin Billing, Revenue, Ledger and Statements

## Scope and financial boundary

This milestone adds a read-first Super Admin surface over the existing platform-billing domain. It does not create a second ledger, recalculate merchant customer revenue, activate billing workers, call payment providers, or issue tax invoices.

The UI and API deliberately keep these measures separate:

- **Assessed charges:** immutable debit ledger entries for subscription charges, daily platform fees and commission.
- **Adjustments:** explicitly approved debit or credit entries. They are never silently netted into assessed charges.
- **Verified receipts:** platform billing payments confirmed by an authorized Super Admin after independent evidence review. This is not merchant customer revenue.
- **Statement total / paid / outstanding:** the amounts frozen into non-void platform billing statements.
- **Ledger account balance:** debits minus credits across the immutable shop billing ledger. A negative value is merchant credit, not negative revenue.
- **Recognized platform revenue:** intentionally unavailable (`null`). It must not be inferred from assessment or cash receipt until tax and revenue-recognition policy is finalized.

All money is represented as integer paise and currency is INR. Browser formatting uses `en-IN`; stored timestamps remain UTC and date filters use Asia/Kolkata calendar boundaries.

## Super Admin routes

All routes are below `/api/v1/platform/billing`, require a valid platform access token, and require the `super_admin` role.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/overview` | Assessed charge categories, adjustments, verified receipts, statement totals, account balance counts and recent activity |
| GET | `/accounts` | Cursor-paginated shop billing accounts; filters: `search`, `planCode`, `balance`, `limit`, `cursor` |
| GET | `/accounts/:shopId` | One shop, current subscription snapshot, recent ledger, statements, assessments and verified payments |
| GET | `/ledger` | Global immutable ledger; filters: `shopId`, `entryType`, `direction`, `reference`, `from`, `to`, `limit`, `cursor` |
| GET | `/invoices` | Global statement directory; filters: `shopId`, `search`, `status`, `documentKind`, `from`, `to`, `limit`, `cursor` |
| GET | `/invoices/by-id/:id` | Statement line items, referenced ledger entries, shop snapshot and payment history |
| GET | `/assessments/daily-fees` | Cursor-paginated daily-fee assessments |
| GET | `/assessments/commissions` | Cursor-paginated commission assessments |
| GET | `/payments` | Cursor-paginated verified platform billing receipts |
| POST | `/payments/confirm` | Existing audited exact-balance manual reconciliation flow |

Existing tenant routes under `/api/v1/tenant/admin/billing` remain tenant-scoped and read-only. A shop member cannot access the global directories.

### Manual reconciliation request

```json
{
  "invoiceId": "<billing statement id>",
  "method": "manual_bank",
  "reference": "BANK-REFERENCE",
  "amountPaise": 12500,
  "evidenceNote": "Receipt independently verified in the platform bank account"
}
```

Newly generated billing statements are issued immediately with `issuedAt`; there is no separate draft-finalization endpoint. Reconciliation rejects draft, paid and void records. The amount must equal the current issued-statement outstanding amount. The transaction atomically creates one `payment_received` credit entry, creates one verified payment record, marks the statement paid and writes an audit event. Partial and excess payments are rejected. Method/reference uniqueness and the ledger reference key make duplicate reconciliation fail safely. No “mark paid” action exists without evidence fields.

## Frontend routes

| Route | View |
| --- | --- |
| `/platform/billing` | KPI overview, account directory, recent ledger and assessment visibility |
| `/platform/billing/ledger` | Filterable immutable global ledger |
| `/platform/billing/shops/:shopId` | Merchant billing account and subscription snapshot |
| `/platform/invoices` | Statement directory |
| `/platform/invoices/:invoiceId` | Print-friendly statement detail and guarded manual reconciliation |

The reconciliation form uses a review-and-confirm step, accepts INR input only for operator convenience, converts it exactly to integer paise, prevents double submission, and invalidates all billing caches on success. Printing is a browser-derived representation of the authoritative statement; no server-side PDF or tax-invoice claim is made.

## Data integrity and security

- `BillingLedgerEntry` has no update or delete endpoint and has timestamps without `updatedAt`.
- Shop/reference uniqueness prevents the same business event from being assessed twice per shop.
- Statement periods are unique per shop and the line items point to immutable ledger entries.
- `PlatformBillingPayment(method, reference)` is globally unique.
- Billing writes use MongoDB transactions and audit events.
- Global reads batch shop lookup and aggregation; they do not perform per-row queries.
- Pagination limits are validated by Zod and all date ranges are bounded/validated.
- Search strings are escaped before use in regular expressions.
- The UI never exposes customer payment attempts as platform billing receipts.
- Live payment providers, taxation, invoicing workers and billing schedulers remain disabled.

## Indexes

Existing indexes are preserved. Milestone 4 adds:

- `BillingLedgerEntry { entryType: 1, direction: 1, occurredAt: -1, _id: -1 }` (`platform_billing_ledger_directory`)
- `BillingInvoice { status: 1, documentKind: 1, periodStart: -1, _id: -1 }` (`platform_invoice_directory`)

The established shop-scoped history, unique reference, unique period and payment-reference indexes continue to enforce idempotency and tenant reads.

## Tests

Backend integration coverage exercises anonymous and shop-member denial, separated global metrics, account/ledger/statement/payment directories, statement detail, exact-paise reconciliation, and absence of ledger or statement mutation endpoints. Frontend tests cover API serialization, INR validation/paise conversion presentation, and billing-cache invalidation.

## Known limitations

- Recognized revenue, GST/tax, credit notes and tax invoices are not implemented.
- Manual reconciliation supports exact outstanding amounts only; partial allocations are intentionally rejected.
- Statements are printable HTML; generated PDF files and downloads are not implemented.
- Billing and commission workers remain explicit, disabled-by-default operator tasks.
- Cursor navigation in the current UI advances forward; richer saved filters and reverse navigation are future enhancements.

## Isolated browser verification (29 November 2026)

Verification used the disposable MongoDB database `estore_m4_browser_test` on the existing local `rs0` member. The database name was checked before every fixture write and before cleanup; `estore_local_demo` was never used for Milestone 4 fixtures. The isolated data included three shops, one published versioned plan, two active subscription snapshots, subscription/daily-fee/commission ledger fixtures, adjustments, one verified receipt, paid/draft/issued statements and an outstanding account. Disabled workers were not run and no provider was contacted.

Observed through Chrome against the real Express API and Vite proxy:

- Super Admin login, restoration after reload, logout and protected-route redirect.
- Billing sidebar navigation, aggregate separation, populated account directory and no-result empty state.
- Shop billing detail with plan snapshot, assessment totals, statement balance and immutable ledger history.
- Global ledger and commission filter.
- Statement directory, paid/outstanding records, line items, totals, non-tax warning and print control.
- Issued-statement reconciliation form, exact INR input, evidence fields, review/confirm staging and cancellation. The final browser confirmation was intentionally not executed; automated API integration coverage verifies the transaction and duplicate protections.
- Loading states and an invalid-statement validation error with retry control.
- Populated M2/M3 shop, plan and subscription pages. API-level isolated verification also covered duplicate-slug rejection, shop suspension/reactivation and cursor pagination.
- Viewport overrides at 320, 390, 768, 1024, 1440 and 1920 pixels. Every width reported no document-level horizontal overflow. The 320px and 768px views were visually inspected; wide tables retained controlled internal scrolling.
- Browser console: zero warning or error entries after the workflow.

The browser pass identified and fixed a statement-state defect: generated statements had remained `draft` even though no issue transition existed, while the backend could reconcile drafts. Statements now generate as `issued` with `issuedAt`, and reconciliation rejects every non-issued state. Regression coverage was added before the browser pass was repeated.

After verification, only `estore_m4_browser_test` was dropped (56 isolated collections). A read-only check of `estore_local_demo` immediately before cleanup reported 56 collections and 108 records. MongoDB, backend and frontend processes were stopped; ports 27017, 4000 and 5173 were confirmed free.

## Verification results

- Backend typecheck: passed.
- Backend ESLint: passed.
- Backend production build: passed.
- Backend tests: **112/112 passed across 28 files**.
- Frontend typecheck: passed.
- Frontend ESLint: passed.
- Frontend production build: passed (2,384 transformed modules; main entry 387.80 kB / 120.08 kB gzip).
- Frontend tests: **45/45 passed across 17 files**.
- `git diff --check`: passed; only existing Windows LF-to-CRLF conversion warnings were printed.

## Milestone 4 files

Backend changes:

- `backend/src/modules/billing/billing.model.ts`
- `backend/src/modules/billing/billing.routes.ts`
- `backend/src/modules/billing/billing.service.ts`
- `backend/src/modules/billing/billing.validation.ts`
- `backend/tests/phase8-billing.integration.test.ts`

Frontend additions and integration:

- `frontend/src/features/platform/billing/` (API, hooks, types, validation, formatting and five route views)
- `frontend/src/app/router/app-router.tsx`
- `frontend/src/layouts/platform/platform-layout.tsx`
- `frontend/src/services/api/query-keys.ts`
- `frontend/src/features/platform/shops/shop-detail-page.tsx`
- `frontend/src/features/platform/subscriptions/subscription-detail-page.tsx`
- `frontend/src/styles/index.css`
- `frontend/tests/platform-billing-api.test.ts`
- `frontend/tests/platform-billing-validation.test.ts`
- `frontend/tests/platform-billing-mutation.test.tsx`

Documentation:

- `docs/PHASE10_SUPER_ADMIN_M4_BILLING.md`

## Recommended Milestone 5 scope

Proceed with the next approved Super Admin module only after commercial policy decisions are available. Keep platform operations, recognized-revenue policy, tax/GST invoicing, credit-note lifecycle, partial payment allocation, exports and worker activation outside Milestone 4. A future financial-policy milestone should define those rules before adding mutations or statutory document generation.
