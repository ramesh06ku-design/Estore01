# Shop Deletion Safety Design

No deletion executor or irreversible API is implemented. This document defines the approval and recovery boundary; retention periods must be supplied by approved legal, tax and financial policy.

## Authorization and lifecycle

Deletion is Super Admin-only and requires re-authentication, a typed shop slug/id confirmation, a reason, an idempotency key, and a second explicit execute step. The shop first enters `deletion_requested`, then must be suspended. Execution is blocked while active checkout reservations, unpaid/partially fulfilled orders, shipments, returns, refunds, reconciliation exceptions, subscriptions, invoices, or billing balances require resolution.

An immutable deletion plan snapshots the shop identity, collection-by-collection counts, external assets, blockers, approved retention classifications, actor and timestamps. Execution uses a durable step ledger and lease so retries resume rather than repeat completed work. New tenant jobs and writes are rejected once execution begins; existing workers must check the deletion state before claiming work.

## Data inventory and classification

Before implementation, every tenant-bearing collection must be classified as retain, anonymize, delete, or externally clean up. Inventory includes shop/member/customer/session records; catalog, SKU, inventory and movement history; media and cleanup jobs; carts/reservations; orders and status history; customer payments, verification, webhooks and exceptions; shipping, shipments and tracking; returns/refunds; plan usage, subscriptions, platform ledger, statements and platform payments; audit; reports/settings; and support tickets/messages.

- Orders, verified payment/refund evidence, invoices, billing ledger and required audit history must be retained or anonymized according to approved legal policy. Financial entries are never rewritten or silently removed.
- Customer/member personal data is anonymized only under an approved field-level policy that preserves required referential and financial evidence. Shared identities or platform resources are never deleted merely because one shop references them.
- Catalog, carts, active inventory, storefront settings and tenant-only operational data may be deleted after blockers clear and policy authorizes it.
- Media cleanup must enumerate Cloudinary public IDs, enqueue idempotent external deletion, verify provider results, and retain retry/dead-letter evidence. Database records are not marked fully removed before external cleanup is confirmed or formally waived.

No retention duration is defined here.

## Execution and recovery

Each step uses shop-scoped filters, bounded batches, deterministic idempotency keys and recorded before/after counts. Cross-shop references are checked before every destructive step. Failures record the step, safe error code, attempt count and next retry; operators can retry or pause, never skip financial/legal retention checks silently.

Recommended sequence: freeze writes/jobs; revoke tenant sessions; resolve external jobs; export/lock retained evidence; anonymize approved PII; remove tenant-only operational data; clean external media; release reusable slug/domain only if policy permits; verify zero prohibited active resources; mark `deleted`; append the final audit event. Rollback is allowed only before irreversible cleanup and must be represented as an explicit state transition.

## Completion verification

Completion requires collection count reconciliation, no active sessions/jobs/reservations/provider operations, no live storefront/domain routing, all external assets deleted or in an acknowledged dead-letter state, retained records linked to the deletion plan, and an independently repeatable verification report. The shop is never reported deleted while mandatory steps are incomplete.

## Decisions required before implementation

Legal/tax retention periods, invoice and payment evidence rules, customer erasure/anonymization fields, dispute/legal-hold handling, support/audit retention, backup deletion behavior, slug/domain reuse, external-provider evidence requirements, approval quorum, export requirements, and acceptable dead-letter/waiver policy must be approved first.
