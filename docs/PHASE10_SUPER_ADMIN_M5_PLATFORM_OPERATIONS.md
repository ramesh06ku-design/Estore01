# Phase 10 Milestone 5 — Super Admin Platform Operations

## Status and scope

Milestone 5 adds the protected Super Admin support, audit-log and platform-settings workspaces. It reuses the Phase 8 `PlatformSettings`, `SupportTicket`, `SupportMessage` and immutable `AuditEvent` collections. It does not add merchant support UI, notification providers, commercial pricing controls, automated workers, live provider activation or shop deletion execution.

Frontend routes:

- `/platform/support`
- `/platform/support/:ticketId`
- `/platform/audit-logs`
- `/platform/audit-logs/:eventId`
- `/platform/settings`

All routes remain behind the platform-host guard, platform authentication and the `super_admin` protected-route boundary. The server independently enforces the same role.

## API contracts

All paths below are relative to `/api/v1` and require a Super Admin bearer token.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/platform/support` | Bounded ticket directory; supports `limit`, `cursor`, `search`, `status`, `priority`, `category`, `shopId`, `assignedTo`, `from`, and `to` |
| `GET` | `/platform/support/assignees` | Bounded active-platform-admin assignment choices |
| `GET` | `/platform/support/:id` | Ticket, tenant/requester/assignee context and chronological messages (maximum 100) |
| `PATCH` | `/platform/support/:id` | Supported status and/or assignment update with mandatory note |
| `POST` | `/platform/support/:id/messages` | Add a validated platform response |
| `GET` | `/platform/audit` | Immutable bounded directory; supports cursor, shop, actor, role, action/category, resource and date filters |
| `GET` | `/platform/audit/:id` | One immutable event with resolved actor/shop context and sanitized metadata |
| `GET` | `/platform/settings` | Current global settings and revision |
| `PATCH` | `/platform/settings` | Validated partial update; optional `expectedRevision` produces a 409 on stale writes |
| `GET` | `/platform/operations/status` | Evidence-based queue and worker status |
| `GET` | `/platform/operations/providers` | Redacted provider readiness; never returns credentials |

The existing tenant support routes are unchanged. Support status transitions remain:

- `open` → `in_progress`, `closed`
- `in_progress` → `waiting_on_shop`, `resolved`, `closed`
- `waiting_on_shop` → `in_progress`, `resolved`, `closed`
- `resolved` → `in_progress`, `closed`
- `closed` → no transitions

Ticket priority editing, internal notes, attachments and notification dispatch are not modeled and therefore are not exposed.

## Support management

The support directory performs server-side filtering and cursor pagination. Its response resolves shops, requesters and assignees in three bounded batch queries rather than per-row population. The detail page renders message bodies only as React text with whitespace preservation; it never injects HTML. Replies validate 2–5,000 characters. Lifecycle changes require a 3–500 character operational note and significant transitions use a confirmation dialog. Pending mutations disable repeat submission and invalidate support and audit queries.

## Audit logs and sanitization

Audit routes are read-only; no edit or delete route exists. Metadata is recursively copied through a bounded depth and array limit. Keys matching passwords, secrets, tokens, credentials, authorization headers, cookies, sessions, API/private keys, evidence payloads or hashes are removed on the server for both directory and detail responses. Shops and known platform/shop-member actors are resolved in bounded batch queries; customer actors remain identifier-only to avoid unnecessary personal-data exposure. The frontend renders sanitized metadata as escaped JSON text.

Supported filters use existing indexes:

- `audit_by_shop_time`
- `audit_by_actor_time`
- `audit_by_target_time`
- `audit_by_action_time`
- `platform_audit_time`

The optional retention TTL remains unchanged. This milestone does not rewrite historical audit documents.

## Platform settings

Editable fields are limited to those in the existing model: display/support branding and contact values, maintenance mode/message, onboarding/storefront/checkout/payment-initiation flags, support-ticket availability, and the per-shop open-support limit. INR and Asia/Kolkata are displayed as fixed platform constraints. Empty optional contact/branding values are stored as nulls.

Nested updates are translated to MongoDB dot paths so changing one branding or operational field does not erase its sibling. The UI sends the loaded `revision`; a stale revision returns `SETTINGS_REVISION_CONFLICT` (HTTP 409). Every successful update and its supplied reason is recorded transactionally in the audit log. Unsaved browser navigation is guarded with `beforeunload` and significant changes require confirmation.

Provider secrets, environment variables, tax configuration, subscription prices, commission rates, daily fees and retention policy are not editable. No raw JSON editor exists.

## Operational and deletion safety

Shop detail already presents the actual shop state and bounded counts for orders, payments, refunds, returns and fulfillment alerts. The backend has a deletion-safety design but no approved deletion-eligibility evaluator or irreversible deletion service. Milestone 5 therefore does not label any shop as deletion-ready and adds no destructive button or worker. `deletion_requested`, `deleting` and `deleted` remain explicit lifecycle states only.

## Financial and provider safeguards

Customer Direct UPI collections remain separate from platform billing. Settings do not deduct commissions or daily fees from customer collections and do not mutate historical pricing snapshots or ledger records. Billing assessment, subscription-transition, daily-fee and commission workers remain unavailable/manual. Cashfree, Razorpay, Shiprocket and Cloudinary readiness is read-only and redacted; this UI cannot activate live operations.

## MongoDB query changes

Support tickets add `platform_support_filtered` on `{ category, status, priority, createdAt, _id }` for the new operational filter path. All directory limits remain at most 100, cursors use descending immutable `_id`, ticket conversations are capped at 100 messages, and the assignee list is capped at 100. No analytics counter or duplicate audit/support collection was introduced.

## Testing and verification

Added backend integration coverage verifies server authorization, tenant isolation, ticket filtering/context, assignee discovery, nested metadata sanitization, audit detail access and stale settings conflicts. Frontend contract tests cover support and audit endpoints, the exact lifecycle, validation, revision-aware nested settings updates and HTTPS-only URLs.

The real-browser pass used the disposable `estore_m5_browser_test` database with Cashfree, Razorpay and Shiprocket live operations disabled. It created one synthetic shop and three support tickets through supported HTTP contracts. Chrome verified Super Admin login, dashboard/session state, populated support navigation, safe literal rendering of `<script>alert(1)</script>`, a successful platform reply, the resulting immutable audit event, the populated audit directory, settings/provider readiness, settings confirmation and save, and logout/protected redirect. The settings mutation produced its audit record. No real provider, billing worker or financial transaction was invoked.

The disposable database contained 56 collections during the test and was positively identified by name before `dropDatabase`; a subsequent `listDatabases` check confirmed it absent and `estore_local_demo` still present. Backend, frontend and MongoDB processes started for the pass were then stopped.

The desktop browser workspace was visually checked at the available 1,536-pixel Chrome window and showed no document-level horizontal overflow; support and audit tables intentionally use contained horizontal scrolling. Automated compilation exercises the responsive Tailwind breakpoints, but exact live Chrome viewport checks at 320, 390, 768, 1,024, 1,440 and 1,920 pixels were not completed because the available Windows automation surface does not expose deterministic viewport resizing. This remains an explicit Milestone 6 visual-audit item rather than inferred evidence.

Final verification results:

- backend typecheck, lint and production build: passed
- backend tests: 114/114 across 28 files
- frontend typecheck, lint and production build: passed
- frontend tests: 49/49 across 18 files
- `git diff --check`: passed; Windows line-ending conversion warnings only

## Known limitations and Milestone 6 recommendations

- Support messages have no attachments, internal-note visibility or notification delivery.
- Ticket priority is creation-time data and cannot be changed by the current backend.
- Audit actor names are resolved for platform admins and shop members; customer actors remain identifier/role based to avoid unnecessary personal-data exposure.
- No backend deletion-eligibility computation exists, so the UI does not claim readiness.
- Worker status is intentionally “unavailable” where no durable run evidence exists.
- Actual browser fixture verification and the final M4 payment-confirmation browser action should be included in the Phase 10 Milestone 6 final audit without real financial transactions.
