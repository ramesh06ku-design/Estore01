# Phase 9 frontend API contract reference

This reference records only the backend contracts consumed by the Phase 9 Milestone 1 frontend. The implementation uses the relative base URL `/api/v1`, which allows the browser hostname to reach the backend unchanged through the development proxy.

## Response envelopes

Successful requests return `{ "success": true, "data": ... }`. Errors return `{ "success": false, "error": { "code": string, "message": string, "details"?: unknown }, "requestId"?: string }`. Validation details may contain `fieldErrors`, which the frontend maps to React Hook Form fields.

Authenticated requests use `Authorization: Bearer <accessToken>`. Refresh tokens are opaque strings sent only in refresh request bodies. The frontend does not infer authorization from token contents.

## Platform authentication

| Method | Endpoint | Request | Consumed result |
| --- | --- | --- | --- |
| POST | `/platform/auth/login` | `{ email, password }` | `{ admin, accessToken, refreshToken }` |
| POST | `/platform/auth/refresh` | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| POST | `/platform/auth/logout` | Bearer token | No response data required |

The frontend maps `admin` to a principal with role `super_admin`. There is deliberately no public super-admin registration route.

## Shop-member authentication

These calls must be made on a tenant hostname.

| Method | Endpoint | Request | Consumed result |
| --- | --- | --- | --- |
| POST | `/tenant/auth/shop-admin/login` | `{ email, password }` | `{ member, accessToken, refreshToken }` |
| POST | `/tenant/auth/shop-admin/refresh` | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| POST | `/tenant/auth/logout` | Bearer token | No response data required |

`member.role` must be `shop_owner` or `shop_admin` before the client renders the shop-admin shell. The backend still performs the decisive permission check.

## Customer authentication

These calls must be made on a tenant hostname. Customer identity is shop-scoped.

| Method | Endpoint | Request | Consumed result |
| --- | --- | --- | --- |
| POST | `/tenant/auth/customers/register` | `{ displayName, email, password }` | `{ customer, accessToken, refreshToken }` |
| POST | `/tenant/auth/customers/login` | `{ email, password }` | `{ customer, accessToken, refreshToken }` |
| POST | `/tenant/auth/customers/refresh` | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| POST | `/tenant/auth/logout` | Bearer token | No response data required |

Passwords are validated as 12–128 characters; emails are normalized and validated by the server. The same email can represent independent customer accounts in different shops.

## Shop context

| Method | Endpoint | Authorization | Result |
| --- | --- | --- | --- |
| GET | `/tenant/shop` | Public, eligible tenant required | `{ shop: { shopId, slug, name, status } }` |
| GET | `/tenant/shop/admin` | Shop member | `{ shop: { shopId, slug, name, status } }` |

No request accepts a client-selected `shopId`. Unknown, suspended, deleting, or otherwise ineligible shops are handled by backend tenant middleware and displayed through the shared API error state.

## Client error rules

- Non-JSON responses become `INVALID_RESPONSE`.
- Network failures become `NETWORK_ERROR`.
- A bearer request receiving 401 may refresh once, with concurrent refresh attempts coalesced per auth domain.
- A successful rotated refresh token replaces the previously persisted token before subsequent requests.
- Failed refresh clears only that domain's session.
- Login, registration, and logout clear TanStack Query data so cached private data cannot cross identities.
- Mutations are never retried automatically.
