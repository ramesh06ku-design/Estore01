import {
  ArrowRight,
  Boxes,
  PackageCheck,
  Search,
  ShieldCheck,
  Truck,
} from 'lucide-react';

import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/feedback/error-state';
import { EmptyState } from '@/components/feedback/empty-state';
import { Skeleton } from '@/components/feedback/skeleton';
import { Button } from '@/components/ui/button';

import {
  money,
  useCategories,
  useProducts,
} from './storefront-data';

import { usePublicShop } from './use-shop';

/* ========================================
   Product Image
======================================== */

function ProductImage({
  src,
  name,
}: {
  src?: string | null;
  name: string;
}) {
  return src ? (
    <img
      src={src}
      alt={name}
      loading="lazy"
      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
    />
  ) : (
    <div className="flex h-full items-center justify-center text-[var(--sf-slate)]">
      <PackageCheck
        className="size-12"
        aria-hidden="true"
      />
    </div>
  );
}

/* ========================================
   Product Card
======================================== */

function ProductCard({
  product,
}: {
  product: {
    _id: string;
    slug: string;
    name: string;
    thumbnailUrl?: string | null;
    basePricePaise: number;
    priceRangePaise?: {
      min: number;
      max: number;
    } | null;
    inventory: {
      available: number;
      lowStock?: boolean;
    };
  };
}) {
  const price =
    product.priceRangePaise?.min ??
    product.basePricePaise;

  return (
    <article className="sf-home-product group">
      <Link
        to={`/products/${product.slug}`}
        aria-label={`${product.name}, ${money(price)}`}
      >
        <div className="sf-home-product-media">
          <ProductImage
            src={product.thumbnailUrl}
            name={product.name}
          />
        </div>

        <div className="sf-home-product-copy">
          <h3>{product.name}</h3>

          <p>
            {money(price)}

            {product.priceRangePaise &&
            product.priceRangePaise.max !== price ? (
              <span>
                {' – '}
                {money(product.priceRangePaise.max)}
              </span>
            ) : null}
          </p>

          <span className="sf-home-stock">
            {product.inventory.available > 0
              ? product.inventory.lowStock
                ? 'Low stock'
                : 'Available now'
              : 'Currently unavailable'}
          </span>
        </div>
      </Link>
    </article>
  );
}

/* ========================================
   Storefront Homepage
======================================== */

export function StorefrontHomePage() {
  const shop = usePublicShop();
  const categories = useCategories();

  const products = useProducts(
    new URLSearchParams(
      'sort=newest&available=true'
    )
  );

  const items = products.data?.items ?? [];
  

  const categoryItems =
    categories.data?.items ?? [];

  /* Dynamic hero image:
     1. Shop Admin banner
     2. Featured product image
     3. Default placeholder
  */

  const heroImage =
  shop.data?.media?.banner?.deliveryUrl;

  return (
    <div className="sf-home">

      {/* ========================================
          Hero Section
      ======================================== */}

      <section
  className="sf-container"
  aria-label="Store promotional banner"
>
  {heroImage ? (
    <div className="relative w-full overflow-hidden rounded-2xl sm:rounded-[2rem]">

      <img
        src={heroImage}
        alt={`${shop.data?.shop.name ?? "Store"} promotional banner`}
        className="block h-auto w-full"
        loading="eager"
        fetchPriority="high"
      />

      <Link
        to="/products"
        className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full bg-[#24394D] px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-[#40566D] sm:bottom-6 sm:left-6 sm:px-6 sm:py-3 sm:text-sm lg:bottom-10 lg:left-10"
      >
        Shop now
        <ArrowRight className="size-4" />
      </Link>

    </div>
  ) : (
    <div className="flex min-h-32 items-center justify-center rounded-2xl bg-[#D7E4F0] p-6">
      <Link
        to="/products"
        className="inline-flex items-center gap-2 rounded-full bg-[#24394D] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#40566D]"
      >
        Shop now
        <ArrowRight className="size-4" />
      </Link>
    </div>
  )}
</section>

      {/* ========================================
          Categories Section
      ======================================== */}

      <section
        className="sf-container sf-home-section"
        aria-labelledby="categories-title"
      >
        <div className="sf-home-section-head">
          <div>
            <p className="sf-eyebrow">
              Discover
            </p>

            <h2
              id="categories-title"
              className="sf-section-title"
            >
              Shop by category
            </h2>
          </div>

          <Link
            className="sf-home-inline-link"
            to="/products"
          >
            View all
            <ArrowRight className="size-4" />
          </Link>
        </div>

        {categories.isLoading ? (
          <div className="sf-home-category-grid">
            {[1, 2, 3].map((i) => (
              <Skeleton
                key={i}
                className="aspect-[1.15] rounded-[1.5rem]"
              />
            ))}
          </div>
        ) : categories.isError ? (
          <ErrorState
            title="Categories unavailable"
            message={categories.error.message}
            onRetry={() => void categories.refetch()}
          />
        ) : categoryItems.length ? (
          <div className="sf-home-category-grid">
            {categoryItems.map((category) => (
              <Link
                key={category._id}
                to={`/products?categoryId=${category._id}`}
                className="sf-home-category-card"
              >
                <div className="sf-home-category-media">
                  {category.media?.[0]?.deliveryUrl ? (
                    <img
                      src={category.media[0].deliveryUrl}
                      alt=""
                      loading="lazy"
                    />
                  ) : (
                    <Boxes
                      className="size-10"
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div>
                  <h3>{category.name}</h3>

                  {category.description ? (
                    <p>{category.description}</p>
                  ) : null}
                </div>

                <ArrowRight
                  className="size-4"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Boxes}
            title="No categories yet"
            description="Browse all published products from this store."
          />
        )}
      </section>

      {/* ========================================
          Featured Products
      ======================================== */}

      <section
        className="sf-container sf-home-section"
        aria-labelledby="products-title"
      >
        <div className="sf-home-section-head">
          <div>
            <p className="sf-eyebrow">
              Curated for you
            </p>

            <h2
              id="products-title"
              className="sf-section-title"
            >
              Featured products
            </h2>
          </div>

          <Link
            className="sf-home-inline-link"
            to="/products"
          >
            Shop all
            <ArrowRight className="size-4" />
          </Link>
        </div>

        {products.isLoading ? (
          <div className="sf-home-product-grid">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton
                key={i}
                className="aspect-square rounded-[1.5rem]"
              />
            ))}
          </div>
        ) : products.isError ? (
          <ErrorState
            title="Products unavailable"
            message={products.error.message}
            onRetry={() => void products.refetch()}
          />
        ) : items.length ? (
          <div className="sf-home-product-grid">
            {items.slice(0, 4).map((product) => (
              <ProductCard
                key={product._id}
                product={product}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Search}
            title="No published products yet"
            description="This store has not published products for the storefront."
          />
        )}
      </section>

      {/* ========================================
          Promotional Section
      ======================================== */}

      <section
        className="sf-container sf-home-promo"
        aria-label="Store information"
      >
        <div>
          <p className="sf-eyebrow">
            A considered way to shop
          </p>

          <h2 className="sf-section-title">
            Good products, clearly presented.
          </h2>

          <p>
            Explore the catalogue with live prices,
            availability and store-configured checkout
            information.
          </p>
        </div>

        <Link to="/products">
          <Button className="sf-button sf-button-primary">
            Browse products
            <ArrowRight className="size-4" />
          </Button>
        </Link>
      </section>

      {/* ========================================
          Store Benefits
      ======================================== */}

      <section
        className="sf-container sf-home-benefits"
        aria-label="Store features"
      >
        <div>
          <ShieldCheck className="size-6" />

          <h2>Secure checkout</h2>

          <p>
            Prices and payment status are verified
            by the server.
          </p>
        </div>

        <div>
          <Truck className="size-6" />

          <h2>Configured delivery</h2>

          <p>
            Delivery options reflect this store’s
            settings.
          </p>
        </div>

        <div>
          <PackageCheck className="size-6" />

          <h2>Live availability</h2>

          <p>
            Only published products with current
            stock are shown.
          </p>
        </div>
      </section>

    </div>
  );
}