# Phase 8 Milestone 2 — Platform Billing

This milestone adds versioned plan definitions, snapshot-based shop subscriptions, an immutable platform billing ledger, draft billing statements, exact manual platform-payment reconciliation, and idempotent daily-fee and commission workers. Customer checkout payments remain separate: no platform fee is deducted from a shop's Razorpay, Cashfree or Direct UPI customer receipts.

No commercial value was inferred. Daily fees and commissions are disabled until a Super Admin submits a complete, explicit policy. Renewal charging, proration, grace periods, mandate charging, tax/GST invoices, partial settlement and automatic provider collection remain unimplemented pending approved policy.

## APIs

All `/api/v1/platform/billing` routes require `super_admin`: plan list/create/update/publish/retire; subscription assign/list/actions; daily-fee and commission policy creation; ledger retrieval and adjustments; statement generation/listing; and exact manual payment confirmation.

All `/api/v1/tenant/admin/billing` routes resolve the shop from the host, require `shop_owner` or `shop_admin`, and are read-only: `/overview`, `/ledger`, and `/invoices`.

Published plan versions cannot be edited. Subscriptions snapshot price, interval, limits and features. Statements cover immutable debit entries for `[periodStart, periodEnd)`, remain `billing_statement` documents with zero tax and `taxConfigurationFinalized=false`, and only accept exact manually verified settlement amounts.

## Workers and consistency

- `npm run worker:subscription-transitions` applies scheduled activation, plan changes, cancellation and expiry; it charges no renewal.
- `npm run worker:daily-fees -- YYYY-MM-DD` uses an explicit Asia/Kolkata billing date and unique shop/date assessments.
- `npm run worker:commission-assessment` assesses the first verified collection per order and posts proportional credits for successful refunds.

All assessment/ledger pairs use MongoDB transactions and unique reference keys. Corrections append entries; history is not overwritten. Indexes cover plan versions, one current subscription, worker scans, ledger history/references, assessments, billing periods, invoice numbers and platform payment references. Run `npm run db:indexes` after deployment.

## Unresolved production decisions

Approve cycles/renewal dates, grace/suspension, proration, eligible daily-fee days, commission rates/methods/basis, refund timing, GST/place-of-supply, invoice issuance/numbering, partial/overpayments, collection provider/mandates, credentials and legal retention before live billing. Until then, keep policies disabled and use draft statements only.
