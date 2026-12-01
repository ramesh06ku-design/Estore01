# Phase 8 Milestone 3 — Platform Operations

## Implemented scope

Milestone 3 adds Super Admin global settings, platform-wide maintenance gates, read-only audit history, tenant-isolated support requests, bounded operational evidence, and redacted provider readiness. It does not add a monitoring stack, credential management, financial mutation, customer impersonation, or shop deletion.

## Endpoints

All platform endpoints require `super_admin`:

- `GET|PATCH /api/v1/platform/settings`
- `GET /api/v1/platform/operations/status`
- `GET /api/v1/platform/operations/providers`
- `GET /api/v1/platform/audit`
- `GET /api/v1/platform/support`
- `GET|PATCH /api/v1/platform/support/:id`
- `POST /api/v1/platform/support/:id/messages`

Tenant support endpoints require a host-resolved shop and `shop_owner` or `shop_admin`:

- `POST|GET /api/v1/tenant/admin/support`
- `GET /api/v1/tenant/admin/support/:id`
- `POST /api/v1/tenant/admin/support/:id/messages`

## Global settings and maintenance

The singleton platform settings record supports an explicitly configured display name, HTTPS branding references, support contacts, `Asia/Kolkata`, INR, maintenance status/message, shop-onboarding availability, storefront availability, checkout/payment-initiation controls, the support feature flag, and a bounded support-request limit. Provider credentials, environment variables, billing policy and subscription entitlements are not stored here.

Global maintenance blocks public shop discovery/catalog, customer registration, cart mutation, checkout and new payment initiation. Existing order history/detail, cancellation, tracking, returns, refunds, logout, password/security actions, Shop Admin operations and Super Admin recovery remain available. Independent switches can pause shop onboarding, checkout, payments or all public storefronts without mutating operational records.

## Audit and support

Audit queries provide cursor pagination with shop, actor, exact action, category and date filters. Responses select safe fields and remove metadata keys associated with passwords, credentials, secrets, tokens, payloads, hashes or evidence. Audit events have no update/delete API.

Support tickets are shop-owned. The state machine is `open -> in_progress -> waiting_on_shop|resolved -> in_progress|closed`, with explicit close paths. Only active Super Admins can be assigned. Messages are append-only, contain text only, and are returned in a bounded timeline. Support cannot upload files, impersonate customers, expose payment evidence or post financial adjustments.

## Operational evidence and providers

The status API counts existing persistent payment/refund reconciliation exceptions, due/dead Shiprocket retries, carrier webhook failures, media cleanup work, and returns the 20 most recent safe audit events. Billing/subscription worker last-run health is reported as `unavailable` because the current workers do not persist run evidence. No health claim is inferred from script existence.

Provider output exposes only mode, enabled/configured booleans, production approval gates and `connectivityTested=false` for Cloudinary, Cashfree, Razorpay and Shiprocket. No credential value is returned and no live connectivity test is performed.

## Indexes and security

New indexes support shop ticket history, platform support queues, assignee queues, message timelines, and global audit time pagination. Settings are Zod-allowlisted and every privileged mutation is audited. Tenant ticket reads and writes always include `shopId`; all platform routes enforce Super Admin RBAC.

## Deferred

Persistent worker-run telemetry, alert delivery, attachment scanning, customer support access, provider connectivity probes, credential rotation, external monitoring, and irreversible shop deletion remain deferred.
