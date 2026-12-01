# Phase 11 — Shop Admin Frontend Roadmap

This roadmap sequences the remaining merchant frontend work without expanding Milestone 1. Each milestone must reuse the existing backend APIs, tenant context, permissions, audit rules, and financial/inventory state transitions.

## Milestone 1 — Dashboard, layout, and analytics

Status: complete.

- Merchant shell and role-aware navigation
- Business performance dashboard
- IST date filters
- Inventory and operational summaries
- Populated and empty states
- Responsive and tenant-isolation verification

## Milestone 2 — Catalog and inventory management

- Category hierarchy management
- Product drafts, publication, archival, and quota feedback
- Variant option combinations and tenant-wide SKU conflicts
- Inventory item details, movement history, and safe adjustments
- Media upload, primary image, detachment, and cleanup status

The frontend must call existing catalog, inventory, plan, and media contracts. It must not reproduce SKU claims, quota transactions, image validation, or negative-stock logic in the browser.

## Milestone 3 — Orders, payments, and fulfillment

- Order directory, filters, details, and immutable snapshots
- Direct UPI manual-review queue with explicit unverified state
- Payment/refund exception workflows
- Shipment creation, tracking, partial fulfillment, and RTO states
- Return review, inspection, exchange, and refund workflows

Provider credentials and live collection/refund/shipping operations remain disabled unless separately configured and approved. The UI must never represent a screenshot, UTR, or button click as verified collection.

## Milestone 4 — Customers and reports

- Tenant customer directory and account status controls
- Customer details using minimum necessary PII
- Existing sales, inventory, customer, order, and fulfillment reports
- Export flows only where backend authorization and bounded generation already exist

## Milestone 5 — Shop configuration and team

- Store identity, contact details, policies, maintenance mode, and checkout preferences
- Shipping zones and fulfillment settings
- Payment-method configuration
- Owner-only invitations, member roles, disable/reactivate, and ownership safeguards
- Support ticket workspace

Every mutation needs existing permission checks, validation, confirmation for consequential actions, and audit visibility.

## Milestone 6 — Subscription and platform billing

- Current plan and entitlement usage
- Subscription lifecycle and upgrade/downgrade information
- Platform invoices, ledger, and payment records
- Read-only fee and commission explanations

Merchant order revenue must remain visually and semantically separate from EStore platform billing and revenue.

## Milestone 7 — Final Shop Admin quality pass

- Cross-module integration and regression suite
- Accessibility and keyboard-only audit
- Responsive browser matrix
- Tenant/role abuse tests
- Loading, error, empty, stale, and concurrency states
- Production bundle and dependency review
- Complete API-contract and operator documentation

## Cross-cutting acceptance rules

- No route trusts a browser-supplied shop identifier.
- Only the current tenant hostname and authenticated principal determine scope.
- Financial values remain integer paise until display formatting.
- Analytics remain read-only and use immutable financial/order history.
- Inventory mutations use backend transactional services.
- Future routes stay disabled until their milestone is implemented and tested.
- External providers remain disabled in automated and local-demo verification unless explicitly configured.
# Milestone 2 status

Shop Admin product, category, variant and media management is functionally implemented. Actual Chrome authentication/catalog workflows, representative cross-tenant browser denial, server-side two-tenant authorization, variant/media metadata persistence, a 42-case responsive traversal, and local HTTP measurements have now run. A confirmed 320 px horizontal-overflow defect was corrected and all seven affected routes passed browser recheck.

The current verdict remains **B — Functionally Complete With Narrow Verification Limitations** because three requested viewport dimensions were substituted during the matrix and Chrome file-selection plus several dirty-navigation branches remain browser-unverified. Inventory is displayed read-only; inventory mutations remain explicitly reserved for Milestone 3. See `PHASE11_SHOP_ADMIN_M2_CATALOG.md` for exact evidence and limitations.

