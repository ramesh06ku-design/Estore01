# Backend Production Readiness Checklist

Unchecked items are deployment blockers or explicit acceptance decisions. Local test success does not satisfy them.

## Build and release

- [ ] Pin an approved Node.js 20.19+ runtime and reproducible `npm ci` build image.
- [ ] Run typecheck, lint, build, full tests and production dependency audit in CI.
- [ ] Deploy database indexes with `npm run db:indexes` before application traffic; verify `unique_successful_direct_upi_reference` exists.
- [ ] Define immutable artifact versioning, migration order, rollback and smoke-test procedures.
- [ ] Run as a non-root identity with a read-only application filesystem where practical.

## MongoDB

- [ ] Use Atlas/replica-set or sharded MongoDB with transaction support; reject standalone topology.
- [ ] Validate TLS, IP/network controls, least-privilege database credentials and connection limits.
- [ ] Verify every expected index and review query plans against production-scale data.
- [ ] Configure encrypted backups, retention, point-in-time recovery and cross-region policy.
- [ ] Complete and record a restore drill, including financial consistency verification.
- [ ] Configure capacity, slow-query, replication-lag and connection-pool alerts.

## Secrets and network edge

- [ ] Store JWT, token-HMAC, MongoDB, email and provider credentials in an approved secret manager; never bake them into images or logs.
- [ ] Rotate all pre-production credentials before launch and document emergency rotation.
- [ ] Terminate HTTPS at an approved proxy/load balancer and set `TRUST_PROXY=true` only for the trusted topology.
- [ ] Validate hostname forwarding because tenant resolution depends on the Host header.
- [ ] Configure exact production CORS origins, body limits and rate limits using load-test evidence.
- [ ] Verify Helmet/CSP requirements with the frontend and infrastructure teams.
- [ ] Protect admin/provider endpoints with network/WAF controls where supported.

## Identity and operations

- [ ] Provision initial Super Admin accounts through the offline command and enforce operational MFA/SSO externally until application MFA is implemented.
- [ ] Validate email verification, password reset and invitations through the production email provider.
- [ ] Define session incident response, audit access, support staffing and privilege-review cadence.
- [ ] Configure structured-log collection with documented redaction validation and restricted access.
- [ ] Add error-rate, latency, readiness, saturation, reconciliation backlog, dead-letter and security-event alerts.

## Workers

- [ ] Schedule every required worker with a supervisor: reservation expiry, payment/refund/shipment reconciliation, webhook retries, media cleanup, subscription transitions, daily fees and commissions.
- [ ] Prevent unsafe overlapping executions or add distributed claims for every provider queue.
- [ ] Add durable worker run records, heartbeat/failure metrics and alerts; do not infer health from script existence.
- [ ] Define retry/backoff/dead-letter runbooks and manual replay authorization.
- [ ] Verify timezone handling for Asia/Kolkata daily assessment schedules while storing timestamps in UTC.

## Providers

- [ ] Cloudinary: verify signed upload/inspection/deletion, quotas, retry behavior and account restrictions in staging.
- [ ] Cashfree: complete merchant/settlement approval, signature tests, webhook registration, replay tests, reconciliation and refund certification.
- [ ] Razorpay: keep disabled until credentials, webhook signature/replay, refunds and approved settlement integration are staged.
- [ ] Shiprocket: keep live operations disabled until serviceability, order/AWB/pickup/tracking/webhook/RTO and charge behavior are certified.
- [ ] Confirm provider webhook URLs, TLS certificates, source controls and secret rotation.
- [ ] Record evidence; a configured flag is not connectivity proof.

## Financial and legal

- [ ] Approve subscription cycles, renewal/grace/proration rules, daily-fee eligibility and commission basis/rates/refund treatment.
- [ ] Approve GST/tax, seller responsibility, place-of-supply, invoice numbering, credit-note and record-retention requirements.
- [ ] Approve platform-payment collection, partial/overpayment and mandate policy before enabling automatic collection.
- [ ] Reconcile customer collections separately from platform billing in operational reports.
- [ ] Keep statements draft and all unapproved fee policies disabled until sign-off.

## Security validation

- [ ] Commission an independent penetration test covering tenant isolation, RBAC, IDOR, webhook replay, rate limits and support/billing APIs.
- [ ] Run SAST, dependency/license policy, secret scanning and container/image scanning in CI.
- [ ] Perform production-like concurrency/load tests for checkout, UPI approval, webhooks, refunds and workers.
- [ ] Validate no sensitive fields enter logs, traces, audit summaries or support messages.
- [ ] Establish vulnerability disclosure, patch SLA and incident-response procedures.

## Shop deletion and privacy

- [ ] Approve the decisions listed in `SHOP_DELETION_SAFETY_DESIGN.md`.
- [ ] Define tenant data inventory ownership, legal holds, PII anonymization, backup erasure, exports, external media evidence and slug/domain reuse.
- [ ] Do not expose an irreversible deletion executor until idempotent recovery and verification have been independently reviewed.

## Launch decision

- [ ] All Critical findings are closed.
- [ ] High production prerequisites are verified with evidence or explicitly accepted by accountable owners.
- [ ] Disaster recovery, rollback, provider staging and worker monitoring have passed.
- [ ] Final go/no-go approval is recorded.
