# Phase 3 API

All routes require a server-resolved active tenant. Admin routes additionally require a shop owner/admin access token.

## Admin catalog

- `POST/GET /api/v1/tenant/admin/catalog/categories`
- `PATCH/DELETE /api/v1/tenant/admin/catalog/categories/:id`
- `POST/GET /api/v1/tenant/admin/catalog/products`
- `GET/PATCH /api/v1/tenant/admin/catalog/products/:id`
- `POST /products/:id/publish|unpublish|archive`
- `POST /products/:id/variants`
- `PATCH/DELETE /products/:productId/variants/:variantId`
- `POST /inventory/:itemId/adjust`
- `GET /entitlements`
- `POST /media/authorize`
- `POST /media/:id/complete`
- `DELETE /media/:id`

## Storefront

- `GET /api/v1/tenant/storefront/categories`
- `GET /api/v1/tenant/storefront/products`
- `GET /api/v1/tenant/storefront/products/:slug`

Public product queries expose published products and active variants only. Filters include category, price, availability, search, sorting, and bounded pagination.

## Collections and indexes

Phase 3 adds `plans`, `shopusages`, `categories`, `products`, `productvariants`, `skuclaims`, `inventoryitems`, `inventorymovements`, `mediaassets`, `mediaquotas`, and `mediacleanups`. Controlled creation remains `npm run db:indexes`. Indexes cover tenant slugs, SKU ownership, variant combinations, storefront filters/text search, inventory history, resource media order, quota counters, and cleanup scheduling.

## Known limitation

Cloudinary code is provider-complete but automated tests use the development provider. A credentialed staging smoke test remains required before production Cloudinary activation.

## Phase 6 return inventory extension

Return inspection adds `damagedStock` and `nonResellableStock` buckets. Only an authorized transactional inspection can increment them or return resellable units to `stockOnHand`; submission and approval never change inventory. Each inspected return item has one immutable inspection record and at most one movement.
