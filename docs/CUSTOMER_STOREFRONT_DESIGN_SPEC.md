# Customer Storefront Design Specification

## Scope and separation

This specification defines the future Phase 12 customer-facing storefront only. It does not change the Super Admin or Shop Admin design systems and does not authorize frontend implementation in Phase 10.

EStore Website is a multi-tenant SaaS platform. Every storefront must render the resolved tenant's real branding, logo, categories, products, variants, inventory availability, policies and supported configuration. The default theme must never hardcode Juicera branding, juice products, reference prices, fabricated reviews or unverified marketing claims.

## Default palette

| Token | Value | Intended use |
| --- | --- | --- |
| Cloud White | `#F7FAFC` | Page background, navigation and spacious content surfaces |
| Powder Blue | `#D7E4F0` | Feature sections, subtle cards, badges and secondary emphasis |
| Slate Blue | `#40566D` | Primary controls, headings, navigation emphasis and accessible foregrounds |

Tenant theme settings may override supported brand tokens. Overrides must retain WCAG AA contrast for normal text and visible focus indicators.

## Visual direction

- Premium, minimal navigation with tenant logo, categories, search, account and cart access.
- Large product-focused hero banners using real tenant media and optional configured copy.
- Bold premium typography with a restrained type scale and readable body text.
- Soft blue feature and benefit sections separated by generous but not excessive spacing.
- Clean collection grids and professional cards with consistent image ratios, price, availability and variants.
- Clear promotional calls to action driven by configured tenant content rather than platform-authored claims.
- Genuine verified customer reviews only when a future review model and moderation workflow support them.

## Required customer experiences

### Catalog and discovery

- Responsive home, category, collection and search views.
- Product cards use immutable display pricing from current product data and never infer discounts.
- Availability states distinguish in stock, low stock, out of stock and unavailable variants.
- Category and product URLs remain tenant scoped.

### Product detail

- Product image gallery with accessible thumbnails and descriptive alternative text.
- Variant and option selection that cannot add an invalid combination.
- Quantity selector bounded by the backend cart and available-stock rules.
- Add-to-cart feedback that does not claim reservation until the backend confirms it.
- Product benefits and descriptive sections use genuine shop-authored content.

### Cart and checkout

- Premium responsive cart with quantities, line totals and explicit server recalculation.
- Checkout always treats server-calculated integer-paise totals as authoritative.
- Razorpay and Direct UPI experiences must follow the established payment security rules.
- Direct UPI submission never represents payment as collected before Shop Admin verification.
- Shipping, taxes and discounts are shown only when returned by supported backend contracts.

### Identity and account

- Customer login and registration match the storefront theme while remaining distinct from admin authentication.
- Customer identities stay isolated per shop even when the same email exists in another tenant.
- Account views cover supported profile, addresses, orders, fulfillment, returns and refunds without exposing internal platform data.

## Responsive and interaction requirements

- Mobile-first layouts at 320px and above, then tablet and desktop enhancements.
- Touch targets remain at least 40–44 CSS pixels where practical.
- Navigation collapses into an accessible drawer with focus management and Escape dismissal.
- Product grids adapt without horizontal page overflow.
- Tables or dense order details use controlled internal scrolling or stacked mobile layouts.
- Loading, empty, offline, error and retry states are first-class experiences.
- Motion is subtle, respects `prefers-reduced-motion`, and never blocks shopping actions.
- Keyboard navigation, labels, focus visibility, semantic headings and live feedback are required.

## Content and data integrity

- Use actual tenant logo and branding with a safe platform fallback.
- Use actual product names, images, variants, prices, categories and inventory.
- Do not create fake ratings, scarcity, testimonials, claims or crossed-out prices.
- Keep INR calculations in integer paise until presentation formatting.
- Store timestamps in UTC and format customer-visible dates using the shop's supported timezone, currently Asia/Kolkata.
- Preserve hostname-based tenant resolution; client-provided shop identifiers never establish authority.

## Phase 12 implementation guidance

Phase 12 should begin with a contract audit of storefront, catalog, media, cart, checkout, customer account and fulfillment APIs. It should define theme tokens that can be safely tenant-configured, establish reusable storefront primitives, and add real-browser coverage for tenant isolation, cart totals, payment-state language, responsive layouts and accessibility before visual expansion.
