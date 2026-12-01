# Phase 8 Milestone 1 — Super Admin Dashboard and Shop Management API

All endpoints are under `/api/v1`, require a valid server-side platform session, and require the `super_admin` role. Shop Admin and customer tokens receive `403`; unauthenticated callers receive `401`. No endpoint impersonates a tenant identity or exposes password hashes, invitation tokens, payment credentials, proof URLs, or provider secrets.

## Platform dashboard

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/platform/admin/dashboard/overview` | Platform shop, identity, catalog, order, customer-payment and alert summary |
| GET | `/platform/admin/dashboard/trends` | IST-aware shop-registration and order trends |

Trends accept `from`, `to`, and `granularity=daily|weekly|monthly`; the maximum range is 366 days. `YYYY-MM-DD` values represent `Asia/Kolkata` calendar days and are converted to UTC `[from,toExclusive)` query boundaries.

Metric definitions:

- `grossOrderValuePaise`: order snapshot totals excluding cancelled and expired orders.
- `verifiedCustomerCollectionPaise`: the first immutable successful payment evidence per order (`payment_success|manual_approval`). Duplicate attempts/events do not add collection.
- `successfulCustomerRefundsPaise`: successful refund evidence grouped by refund request (`provider_succeeded|manual_succeeded`).
- `netCustomerCollectionPaise = verifiedCustomerCollectionPaise - successfulCustomerRefundsPaise`.
- These are customer-to-shop commerce metrics, not platform revenue. `platformRevenue` is explicitly `null`; commissions, SaaS fees and billing are outside this milestone.

Overview alerts count pending shop approvals, Direct UPI verification, payment/refund exceptions, shipment exceptions, returns awaiting review and refunds awaiting action. Lists remain in the relevant tenant operational APIs.

## Shop directory and detail

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/platform/shops` | Enriched bounded shop directory |
| GET | `/platform/shops/:identifier` | Shop profile, plan reference, counts, customer-payment summary, admins/invitations and alerts |
| GET | `/platform/shops/:shopId/analytics` | Reuses Phase 7 shop overview and sales definitions |
| GET | `/platform/shops/:shopId/audit` | Bounded tenant audit history |
| GET | `/platform/shops/:shopId/admins` | Bounded Shop Admin/owner list and pending invitations |

Directory filters: `limit` (1–100), ObjectId `cursor`, `status`, `planCode`, text `search`, and optional IST `from`/`to` registration dates. Results include safe owner summary, administrator/customer/product counts, lifecycle, visibility, maintenance and plan references. Detail queries use set-based aggregations and bounded related lists.

Example dashboard response excerpt:

```json
{
  "success": true,
  "data": {
    "shops": { "total": 12, "active": 9, "suspended": 1, "pending": 2 },
    "customerPayments": {
      "verifiedCustomerCollectionPaise": 125000,
      "successfulCustomerRefundsPaise": 5000,
      "netCustomerCollectionPaise": 120000
    },
    "platformRevenue": null
  }
}
```

## Lifecycle and Shop Admin access

| Method | Endpoint | Purpose |
|---|---|---|
| PATCH | `/platform/shops/:shopId/status` | Approve/activate, suspend or reactivate using target status |
| PATCH | `/platform/shops/:shopId/admins/:memberId/status` | Disable/reactivate Shop Admin or owner access |

Shop status body:

```json
{ "status": "suspended", "reason": "Risk review" }
```

Supported status transitions:

- `pending → active` (approval)
- `active → suspended` (reason required)
- `suspended → active` (reactivation)

Existing legacy approve/reject/suspend/reactivate endpoints remain backward compatible. Repeated or conflicting transitions return `409`. Rejected/deleting/deleted shops cannot be activated through the new endpoint. Status changes and audit events share a MongoDB transaction; no tenant data is deleted.

Member status changes require `{status:"active|disabled",reason}`. Disabling is tenant/member scoped, revokes all active shop-member sessions in the transaction and appends a platform audit event. Reactivation never revives old sessions; the administrator must authenticate again. No impersonation or password shortcut exists.

## Suspension behavior

Suspended tenants resolve only so existing obligations and authorized administrative resolution can continue. The shared storefront guard blocks public catalog access, new registration, cart additions/updates, shipping quotes, checkout and payment initiation. Existing customer login/security, cart clearing, order history, eligible cancellation, tracking, payment status/proof for existing attempts, returns and refunds remain available. Shop Admin operational APIs remain available for resolution. Public `GET /tenant/shop` continues returning `403 TENANT_SUSPENDED`.

Deletion-requested/deleting/deleted and other inactive lifecycle states retain their stricter existing tenant rejection behavior.

## Audit and security

- Host-derived tenant identity remains authoritative for tenant APIs; platform APIs explicitly scope every tenant object by validated shop ID.
- Platform routes require `super_admin`, including all reads.
- Strict Zod schemas reject unknown fields and invalid ObjectIds/statuses/ranges.
- Lifecycle and member mutations are transactional and audited.
- Financial records, order snapshots and provider evidence remain immutable.
- Administrative projections intentionally include Shop Admin account emails but exclude credentials, hashes and tokens.

## Indexes

Added for platform access patterns:

- shops `{status:1,_id:-1}` and `{planCode:1,_id:-1}`
- orders `{createdAt:-1,_id:-1}`
- payment transactions `{type:1,occurredAt:1,orderId:1}`
- refund transactions `{type:1,occurredAt:1,refundRequestId:1}`

Existing text, lifecycle, tenant member, audit and operational indexes are reused. Production applies them through `npm run db:indexes`.

## Known limitations

- Subscription records, commissions, SaaS revenue, invoices, settlement and billing are not implemented here.
- Irreversible shop deletion remains unavailable.
- Dashboard queries source-of-truth collections; no analytics rollup/warehouse was introduced.
- Global dashboard alert counts are summaries rather than exportable queues.
- Live Cloudinary, Cashfree production, Razorpay, Shiprocket and gateway-refund verification still depends on external credentials and provider staging approval.

