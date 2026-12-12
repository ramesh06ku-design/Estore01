
import {
  ArrowLeft,
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  ShieldCheck,
  Package,
} from 'lucide-react';

import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/feedback/error-state';
import { Skeleton } from '@/components/feedback/skeleton';
import { useToast } from '@/components/feedback/toast';
import { useState } from 'react';

import {
  money,
  useCart,
  useCartActions,
} from './storefront-data';



function CartProductImage({
  src,
  name,
}: {
  src?: string | null;
  name: string;
}) {
  const [failedSrc, setFailedSrc] =
    useState<string | null>(null);

  return (
    <div className="sf-cart-product-image">
      {src && failedSrc !== src ? (
        <img
          src={src}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <Package
          size={30}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export function CartPage() {
  const cart = useCart();
  const actions = useCartActions();
  const { notify } = useToast();

  const isBusy =
    actions.change.isPending ||
    actions.remove.isPending ||
    actions.clear.isPending;

  const lines = cart.data?.lines ?? [];

  const totalItems = lines.reduce(
    (total, line) => total + line.quantity,
    0
  );

  function showError(error: unknown) {
    notify(
      error instanceof Error
        ? error.message
        : 'Unable to update your cart',
      'error'
    );
  }

  async function updateQuantity(
    id: string,
    quantity: number
  ) {
    if (isBusy || quantity < 1) return;

    try {
      await actions.change.mutateAsync({
        id,
        quantity,
      });
    } catch (error) {
      showError(error);
    }
  }

  async function removeItem(id: string) {
    if (isBusy) return;

    try {
      await actions.remove.mutateAsync(id);
      notify('Item removed from cart');
    } catch (error) {
      showError(error);
    }
  }

  async function clearCart() {
    if (isBusy) return;

    if (!window.confirm(
      'Remove all items from your cart?'
    )) return;

    try {
      await actions.clear.mutateAsync();
      notify('Cart cleared');
    } catch (error) {
      showError(error);
    }
  }

  if (cart.isLoading) {
    return (
      <div className="sf-cart-page">
        <Skeleton className="h-12 rounded-xl" />
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (cart.isError) {
    return (
      <ErrorState
        title="Cart unavailable"
        message={cart.error.message}
        onRetry={() => void cart.refetch()}
      />
    );
  }

  return (
    <div className="sf-cart-page">

      {/* Breadcrumb */}
      <nav
        className="sf-cart-breadcrumb"
        aria-label="Breadcrumb"
      >
        <Link to="/">Home</Link>
        <span>/</span>
        <span aria-current="page">
          Shopping cart
        </span>
      </nav>

      {/* Page header */}
      <header className="sf-cart-header">
        <div>
          <p className="sf-eyebrow">
            YOUR SHOPPING BAG
          </p>

          <h1>Shopping cart</h1>

          <p className="sf-cart-header-description">
            {totalItems} {totalItems === 1 ? 'item' : 'items'} in your cart
          </p>
        </div>

        <Link
          to="/products"
          className="sf-cart-continue"
        >
          <ArrowLeft size={17} />
          Continue shopping
        </Link>
      </header>

      {lines.length === 0 ? (

        /* Empty cart */
        <section className="sf-cart-empty">
          <div className="sf-cart-empty-icon">
            <ShoppingBag size={38} strokeWidth={1.5} />
          </div>

          <h2>Your cart is empty</h2>

          <p>
            Explore our collection and find
            something you love.
          </p>

          <Link
            to="/products"
            className="sf-button sf-button-primary"
          >
            Explore products
            <ArrowRight size={17} />
          </Link>
        </section>

      ) : (

        <div className="sf-cart-layout">

          {/* Cart products */}
          <section
            className="sf-cart-items"
            aria-label="Cart items"
            aria-busy={isBusy}
          >

            <div className="sf-cart-table-header">
              <span>Product</span>
              <span>Quantity</span>
              <span>Total</span>
            </div>

            {lines.map((line) => {
              const options = Object.values(
                line.optionValues
              ).join(' / ');

              return (
                <article
                  key={line.id}
                  className="sf-cart-item"
                >

                  <div className="sf-cart-product">

                    
<CartProductImage
  src={line.thumbnailUrl}
  name={line.name}
/>

                    <div className="sf-cart-product-info">
                      <h2>{line.name}</h2>

                      {options && (
                        <p>{options}</p>
                      )}

                      {line.sku && (
                        <small>SKU: {line.sku}</small>
                      )}

                      <strong>
                        {money(line.unitPricePaise)}
                      </strong>
                    </div>

                  </div>

                  <div className="sf-cart-item-actions">

                    <div className="sf-cart-quantity">

                      <button
                        type="button"
                        disabled={
                          isBusy || line.quantity <= 1
                        }
                        aria-label={`Decrease quantity of ${line.name}`}
                        onClick={() =>
                          void updateQuantity(
                            line.id,
                            line.quantity - 1
                          )
                        }
                      >
                        <Minus size={15} />
                      </button>

                      <span aria-live="polite">
                        {line.quantity}
                      </span>

                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Increase quantity of ${line.name}`}
                        onClick={() =>
                          void updateQuantity(
                            line.id,
                            line.quantity + 1
                          )
                        }
                      >
                        <Plus size={15} />
                      </button>

                    </div>

                    <button
                      type="button"
                      className="sf-cart-remove"
                      disabled={isBusy}
                      aria-label={`Remove ${line.name}`}
                      onClick={() =>
                        void removeItem(line.id)
                      }
                    >
                      <Trash2 size={15} />
                      Remove
                    </button>

                  </div>

                  <div className="sf-cart-line-total">
                    <span>Item total</span>

                    <strong>
                      {money(line.lineTotalPaise)}
                    </strong>
                  </div>

                </article>
              );
            })}

            <div className="sf-cart-bottom">
              <button
                type="button"
                disabled={isBusy}
                className="sf-cart-clear"
                onClick={() => void clearCart()}
              >
                <Trash2 size={16} />
                Clear cart
              </button>
            </div>

          </section>

          {/* Order summary */}
          <aside className="sf-cart-summary">

            <h2>Order summary</h2>

            <div className="sf-cart-summary-row">
              <span>Items</span>
              <strong>{totalItems}</strong>
            </div>

            <div className="sf-cart-summary-row">
              <span>Subtotal</span>
              <strong>
                {money(cart.data?.subtotalPaise ?? 0)}
              </strong>
            </div>

            {/* Coupon code */}
<div className="sf-cart-coupon">
  <label htmlFor="cart-coupon">
    Have a coupon code?
  </label>

  <div className="sf-cart-coupon-field">
    <input
      id="cart-coupon"
      type="text"
      placeholder="Enter coupon code"
      autoComplete="off"
      disabled
    />

    <button type="button" disabled>
      Apply
    </button>
  </div>

  <small>
    Coupon redemption is not available yet.
  </small>
</div>

<div className="sf-cart-summary-row">
  <span>Discount</span>
  <small>Not applied</small>
</div>

<div className="sf-cart-summary-row">
  <span>Shipping</span>
  <small>At checkout</small>
</div>

<div className="sf-cart-summary-row">
  <span>Applicable taxes</span>
  <small>At checkout</small>
</div>

            <div className="sf-cart-summary-divider" />

            <div className="sf-cart-summary-total">
              <span>Subtotal</span>

              <strong>
                {money(cart.data?.subtotalPaise ?? 0)}
              </strong>
            </div>

            <p className="sf-cart-summary-note">
              Shipping, applicable taxes and final
              totals are calculated at checkout.
            </p>

            {isBusy ? (
              <Button
                className="sf-cart-checkout"
                disabled
              >
                Updating cart...
              </Button>
            ) : (
              <Link
                to="/account/checkout"
                className="sf-button sf-button-primary sf-cart-checkout"
              >
                Proceed to checkout
                <ArrowRight size={18} />
              </Link>
            )}

            <div className="sf-cart-secure">
              <ShieldCheck size={18} />
              <span>Server-verified pricing</span>
            </div>

          </aside>

        </div>
      )}

    </div>
  );
}
