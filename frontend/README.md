# EStore Website frontend

Phase 9 Milestone 1 establishes the browser application foundation for the EStore Website multi-tenant SaaS backend. It includes platform, shop-admin, storefront, and customer-account shells plus real authentication. Business screens beyond this milestone intentionally remain out of scope.

## Requirements

- Node.js 20.19 or newer (Node.js 22 is supported)
- The backend listening on `http://127.0.0.1:4000`
- A local hostname that identifies the requested surface

## Install and run

```powershell
cd "C:\Users\chetan santoshmestry\Downloads\EStore website\frontend"
npm ci
npm run dev
```

Open `http://localhost:5173/platform/login` for platform administration. For the demo tenant, open `http://demo-store.localhost:5173/`. Vite proxies `/api` to the backend while preserving the browser host so the backend—not the client—resolves tenant context.

Copy `.env.example` to `.env.local` only when the defaults are unsuitable. Never commit `.env.local` or credentials.

## Checks

```powershell
npm run typecheck
npm run lint
npm run build
npm test
```

The production build is written to the ignored `dist` directory. `node_modules`, `dist`, coverage, environment files, and local caches must not be included in source backups.

## Security model

- The client never sends a `shopId` to select a tenant; the request hostname is authoritative.
- Platform, shop-member, and customer sessions use independent storage keys scoped by hostname and authentication domain.
- Access tokens are held in memory. Opaque refresh tokens and the non-secret principal summary use per-tab `sessionStorage` so browser restarts do not silently create durable sessions.
- A failed authorized request performs at most one coordinated refresh and one retry.
- Route guards improve UX only. Backend tenant and role authorization remains authoritative.
- Mutation retries are disabled.

See `../docs/PHASE9_FRONTEND_M1_FOUNDATION.md` and `../docs/PHASE9_FRONTEND_API_CONTRACT.md` for architecture and contracts.
