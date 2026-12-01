# EStore Website

EStore Website is a multi-tenant eCommerce SaaS platform. Each shop is an independent tenant resolved from its subdomain; it is not a centralized multi-vendor marketplace.

Phases 1–5 provide the production-oriented tenant, identity, catalog, inventory, media, transactional commerce, and payment foundations. Phase 6 adds tenant shipping settings, deterministic pincode serviceability, transactional fulfillment, tracking, and a disabled-by-default Shiprocket foundation.

## Repository layout

- `backend/` — Node.js, TypeScript, Express, Mongoose REST API
- `docs/ARCHITECTURE.md` — binding architecture and security decisions
- `docs/MODULES.md` — later-module roadmap and payment constraints

See [`backend/README.md`](backend/README.md) for setup, API routes, environment variables, and commands.

## Local development lifecycle (Windows PowerShell)

From the repository root, use the managed scripts instead of starting three independent terminals:

```powershell
.\scripts\Start-Dev.ps1
.\scripts\Get-DevStatus.ps1
.\scripts\Stop-Dev.ps1
```

`Start-Dev.ps1` reuses verified healthy EStore services, rejects unrelated port owners, starts the preserved local `rs0` member with database `estore_local_demo` when necessary, and waits for MongoDB, backend readiness and the Vite frontend. Running it again is safe and does not create duplicate services.

`Stop-Dev.ps1` stops only verified EStore frontend/backend process trees and shuts MongoDB down with its supported admin command. It never deletes database files or force-kills MongoDB. `Get-DevStatus.ps1` reports health, port ownership, replica-set readiness and URLs.

Runtime PID state and bounded logs are stored under `backend/.cache/dev-runtime/`. That directory is ignored by Git and excluded from source backups.

Local URLs:

- Platform login: `http://localhost:5173/platform/login`
- Demo storefront: `http://demo-store.localhost:5173/`
- Shop Admin login: `http://demo-store.localhost:5173/admin/login`
- Customer login: `http://demo-store.localhost:5173/login`
- Customer registration: `http://demo-store.localhost:5173/register`
- Backend health: `http://127.0.0.1:4000/api/v1/health`
- Backend readiness: `http://127.0.0.1:4000/api/v1/health/ready`

Wildcard `*.localhost` resolution depends on the Windows/browser environment. The supported local fallback is an explicit hosts entry for the demo tenant, or using a browser that resolves `demo-store.localhost` to `127.0.0.1`.

For frontend development, list the platform origin (normally `http://localhost:5173`) in backend `CORS_ORIGINS`. Development mode derives strict one-label tenant origins such as `http://demo-store.localhost:5173` from that approved scheme/port and `SHOP_BASE_DOMAIN=localhost`. Production never enables this derivation and requires exact origins.

## Phase boundary

Live carrier/refund activation, billing, taxation, exchanges, irreversible deletion processing, and later milestones are not implemented. Phase 6 Milestone 3 now provides policy-controlled returns, reverse logistics, inspection-only inventory disposition, and immutable Cashfree/Razorpay/Direct UPI refund accounting. Provider-paid reverse pickups and gateway refunds remain disabled until explicit production approval.

Phase 7 Milestone 1 adds tenant-scoped, read-only Shop Admin overview, sales, inventory, operations, and alert APIs without introducing a duplicate analytics datastore.

Phase 7 Milestone 2 adds tenant-scoped customer management, IST-aware operational reports, and audited customer-facing shop settings. It preserves immutable financial history and keeps platform lifecycle, plan, billing, and credentials outside Shop Admin control.

Phase 7 Milestone 3 completes the Shop Admin backend audit and integration-hardening pass. New-order boundaries now consistently honor storefront visibility and maintenance state, while existing customer obligations remain accessible. See `docs/PHASE7_SHOP_ADMIN_FINAL_AUDIT.md`.

Phase 8 Milestone 1 adds the Super Admin platform dashboard, enriched shop oversight, safe shop lifecycle management, Shop Admin access controls, and suspension behavior that preserves existing customer obligations without allowing new purchases.

Phase 8 Milestone 2 adds versioned plans, snapshot-based subscriptions, an immutable platform ledger, draft billing statements, and idempotent fee/commission assessment. Commercial policies remain disabled until explicitly approved and configured. See `docs/PHASE8_SUPER_ADMIN_M2_BILLING.md`.

Phase 8 Milestone 3 adds audited global settings, platform maintenance controls, safe audit access, tenant-isolated support requests, and evidence-based operational/provider visibility. Irreversible deletion remains design-only. See `docs/PHASE8_SUPER_ADMIN_M3_OPERATIONS.md` and `docs/SHOP_DELETION_SAFETY_DESIGN.md`.

Phase 8 Milestone 4 completes the backend integration/security audit and production-readiness review. See `docs/PHASE8_FINAL_BACKEND_AUDIT.md` and `docs/BACKEND_PRODUCTION_READINESS_CHECKLIST.md`. Local implementation is complete; production verification remains pending.
