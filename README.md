# EStore Website

EStore Website is a multi-tenant eCommerce SaaS platform. Each shop is an independent tenant resolved from its subdomain; it is not a centralized multi-vendor marketplace.

Phases 1 and 2 provide the production-oriented backend foundation: tenant isolation, authentication and revocable sessions, account recovery and email verification, shop teams, audited shop lifecycle operations, health checks, logging, graceful shutdown, and database-backed security tests.

## Repository layout

- `backend/` — Node.js, TypeScript, Express, Mongoose REST API
- `docs/ARCHITECTURE.md` — binding architecture and security decisions
- `docs/MODULES.md` — later-module roadmap and payment constraints

See [`backend/README.md`](backend/README.md) for setup, API routes, environment variables, and commands.

## Phase boundary

Razorpay, Direct UPI, billing, taxation, shipping, and irreversible deletion processing are intentionally not implemented. The retained design requirements are documented so those modules can be added without weakening tenant isolation or financial auditability.
