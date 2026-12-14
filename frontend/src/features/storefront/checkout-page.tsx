import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type SubmitEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  Check,
  Truck,
  Store,
  MapPin,
  AlertCircle,
  Package,
  ShoppingBag,
    UserRound,
  Mail,
  Phone,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/services/auth/auth-provider';
import { money, useCart, useCustomerProfile, usePaymentMethods, type Address, type Order } from './storefront-data';

const field = 'sf-checkout-input';
const panel='rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm';
const emptyAddress:Address={recipientName:'',phone:'',line1:'',city:'',state:'',postalCode:'',countryCode:'IN'};

const addressFields = [
  {
    key: 'recipientName',
    label: 'Full name',
    placeholder: 'Enter your full name',
    autoComplete: 'name',
  },
  {
    key: 'phone',
    label: 'Mobile number',
    placeholder: 'Enter mobile number',
    autoComplete: 'tel',
  },
  {
    key: 'line1',
    label: 'House / Flat / Building',
    placeholder: 'House number, building or street',
    autoComplete: 'address-line1',
  },
  {
    key: 'line2',
    label: 'Area / Landmark (optional)',
    placeholder: 'Area, locality or nearby landmark',
    autoComplete: 'address-line2',
  },
  {
    key: 'city',
    label: 'City',
    placeholder: 'Enter city',
    autoComplete: 'address-level2',
  },
  {
    key: 'state',
    label: 'State',
    placeholder: 'Enter state',
    autoComplete: 'address-level1',
  },
  {
    key: 'postalCode',
    label: 'PIN code',
    placeholder: '6-digit PIN code',
    autoComplete: 'postal-code',
  },
] as const;

type Quote={serviceable:boolean;methods:Array<{method:'delivery'|'store_pickup';chargePaise:number}>;unserviceableReason?:{message:string}};


function CheckoutProductImage({
  src,
  name,
}: {
  src?: string | null;
  name: string;
}) {
  const [failedSrc, setFailedSrc] =
    useState<string | null>(null);

  return (
    <div className="sf-checkout-product-image">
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
          size={26}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      )}
    </div>
  );
}


export function CheckoutPage(){
  const cart=useCart();
  const methods=usePaymentMethods();
  const profile=useCustomerProfile();
  const{authorizedRequest}=useAuth();
  const{notify}=useToast();
  const navigate = useNavigate();

const checkoutLock = useRef(false);

const checkoutAttempt = useRef<{
  key: string;
  fingerprint: string;
} | null>(null);
  
const [addressDraft, setAddressDraft] =
  useState<Address | null>(null);

const [selectedAddressId, setSelectedAddressId] =
  useState<string | null>(null);

const savedAddresses = profile.data?.savedAddresses ?? [];

const defaultAddress =
  savedAddresses.find(item => item.isDefault) ??
  savedAddresses[0];

const activeAddressId =
  selectedAddressId ?? defaultAddress?._id ?? 'new';

const selectedAddress = savedAddresses.find(
  item => item._id === activeAddressId
);

function toDeliveryAddress(item: Address): Address {
  return {
    recipientName: item.recipientName,
    phone: item.phone,
    line1: item.line1,
    line2: item.line2 ?? '',
    city: item.city,
    state: item.state,
    postalCode: item.postalCode,
    countryCode: item.countryCode,
  };
}

const address: Address =
  addressDraft ??
  (selectedAddress
    ? toDeliveryAddress(selectedAddress)
    : emptyAddress);

function setAddress(update: (current: Address) => Address) {
  setAddressDraft(update(address));
  setSelectedAddressId('new');
  setQuote(undefined);
}

function selectAddress(id: string) {
  setSelectedAddressId(id);
  setAddressDraft(null);
  setQuote(undefined);
}

  const[paymentMethod,setPaymentMethod]=useState<'cashfree_upi'|'razorpay'|'direct_upi'>('direct_upi');
  const[shippingMethod,setShippingMethod]=useState<'delivery'|'store_pickup'>('delivery');
  const[quote,setQuote]=useState<Quote>();
  const quoteRequest=useMutation({
    mutationFn:()=>authorizedRequest<Quote>('customer','/tenant/customer/shipping/quote',{method:'POST',body:{deliveryAddress:address}}),
    onSuccess:(result)=>{setQuote(result);if(result.methods[0])setShippingMethod(result.methods[0].method)},
    onError:(error)=>notify(error instanceof Error?error.message:'Unable to quote shipping','error'),
  });
  const checkout=useMutation({
    mutationFn: () => {
  const payload = {
    deliveryAddress: address,
    shippingMethod,
    paymentMethod,
  };

  const fingerprint = JSON.stringify(payload);

  if (
    !checkoutAttempt.current ||
    checkoutAttempt.current.fingerprint !== fingerprint
  ) {
    checkoutAttempt.current = {
      key: crypto.randomUUID(),
      fingerprint,
    };
  }

  return authorizedRequest<Order>(
    'customer',
    '/tenant/customer/checkout/orders',
    {
      method: 'POST',
      headers: {
        'Idempotency-Key': checkoutAttempt.current.key,
      },
      body: payload,
    }
  );
},
    onSuccess: async (order) => {
  checkoutAttempt.current = null;

  try {
        const payment=await authorizedRequest<{attempt:{_id:string};upiUri?:string;qrDataUrl?:string;paymentSessionId?:string}>('customer',`/tenant/customer/orders/${order._id}/payments`,{method:'POST',
         headers: {
  'Idempotency-Key': `checkout-payment:${order._id}`,
},body: {
  method: order.paymentMethod,
}});
        void navigate(`/account/payments/${payment.attempt._id}`,{state:payment});
      }catch(error){
        notify(error instanceof Error?error.message:'Order created; payment initiation failed','error');
        void navigate(`/account/orders/${order._id}`);
      }
    },
    onError: (error) => {
  notify(
    error instanceof Error
      ? error.message
      : 'Unable to confirm your order.',
    'error'
  );
},
  });
  const availableMethods=methods.data?.filter(method=>method.available)??[];

const cartLines = cart.data?.lines ?? [];

const totalItems = cartLines.reduce(
  (total, line) => total + line.quantity,
  0
);

const subtotalPaise =
  cart.data?.subtotalPaise ?? 0;

const selectedShippingOption =
  quote?.serviceable
    ? quote.methods.find(
        method => method.method === shippingMethod
      )
    : undefined;

const shippingPaise =
  selectedShippingOption?.chargePaise;

const estimatedTotalPaise =
  subtotalPaise + (shippingPaise ?? 0);

  
async function submit(event: SubmitEvent<HTMLFormElement>) {
  event.preventDefault();

  if (
    checkoutLock.current ||
    checkout.isPending ||
    quoteRequest.isPending
  ) {
    return;
  }

  if (
    cart.isLoading ||
    cart.isError ||
    !cart.data?.lines.length
  ) {
    notify(
      'Your cart is empty or unavailable.',
      'error'
    );
    return;
  }

  if (
    !address.recipientName.trim() ||
    !address.line1.trim() ||
    !address.city.trim() ||
    !address.state.trim()
  ) {
    notify(
      'Please complete your delivery address.',
      'error'
    );
    return;
  }

  const normalizedPhone = address.phone
    .trim()
    .replace(/[\s-]/g, '');

  if (!/^(?:\+91)?[6-9]\d{9}$/.test(normalizedPhone)) {
    notify(
      'Please enter a valid Indian mobile number.',
      'error'
    );
    return;
  }

  if (!/^[1-9]\d{5}$/.test(address.postalCode)) {
    notify(
      'Please enter a valid 6-digit PIN code.',
      'error'
    );
    return;
  }

  if (
    !quote?.serviceable ||
    !quote.methods.some(
      method => method.method === shippingMethod
    )
  ) {
    notify(
      'Please check and select a valid shipping option.',
      'error'
    );
    return;
  }

  if (
    methods.isLoading ||
    methods.isError ||
    !availableMethods.some(
      method => method.method === paymentMethod
    )
  ) {
    notify(
      'Please select an available payment method.',
      'error'
    );
    return;
  }

  checkoutLock.current = true;

  try {
    await checkout.mutateAsync();
  } catch {
    // Existing mutation onError handles the error.
  } finally {
    checkoutLock.current = false;
  }
}

  return <div className="sf-checkout-page grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <form
  onSubmit={event => {
    void submit(event);
  }}
  className="space-y-6"
>
      
<header className="sf-checkout-header">
  <Link
    to="/account/cart"
    className="sf-checkout-back"
  >
    <ArrowLeft className="size-4" />
    Back to cart
  </Link>

  <div className="sf-checkout-heading">
    <div>
      <p className="sf-eyebrow">
        COMPLETE YOUR PURCHASE
      </p>

      <h1>Checkout</h1>

      <p className="sf-checkout-subtitle">
        Enter your delivery details and choose
        your preferred payment method.
      </p>
    </div>

    <div className="sf-checkout-secure">
      <ShieldCheck className="size-5" />
      Secure checkout
    </div>
  </div>

  <div
    className="sf-checkout-steps"
    aria-label="Checkout progress"
  >
    <Link
      to="/account/cart"
      className="sf-checkout-step is-complete"
    >
      <span><Check className="size-4" /></span>
      Cart
    </Link>

    <div className="sf-checkout-step-line" />

    <div
      className="sf-checkout-step is-current"
      aria-current="step"
    >
      <span>2</span>
      Checkout
    </div>

    <div className="sf-checkout-step-line" />

    <div className="sf-checkout-step">
      <span>3</span>
      Confirmation
    </div>
  </div>
</header>

{/* C2 — Customer information */}

<section className={`${panel} sf-checkout-customer`}>

  <div className="sf-customer-heading">
    <div className="sf-customer-icon">
      <UserRound size={24} strokeWidth={1.7} />
    </div>

    <div>
      <h2>Customer information</h2>
      <p>Your account and contact details</p>
    </div>
  </div>

  {profile.isLoading ? (
    <p className="sf-customer-note">
      Loading your account information...
    </p>
  ) : profile.isError || !profile.data ? (
    <div className="sf-customer-error">
      <AlertCircle className="size-5 shrink-0" />

      <div>
        <strong>Unable to load customer information</strong>

        <button
          type="button"
          onClick={() => void profile.refetch()}
        >
          Try again
        </button>
      </div>
    </div>
  ) : (
    <>
      <div className="sf-customer-grid">

        <div className="sf-customer-detail is-full-width">
          <UserRound size={18} />

          <div>
            <span>Full name</span>
            <strong>
              {profile.data.displayName || 'Not provided'}
            </strong>
          </div>
        </div>

        <div className="sf-customer-detail">
          <Mail size={18} />

          <div>
            <span>Email address</span>
            <strong>
              {profile.data.email || 'Not provided'}
            </strong>
          </div>
        </div>

        <div className="sf-customer-detail">
          <Phone size={18} />

          <div>
            <span>Mobile number</span>
            <strong>
              {profile.data.phone || 'Not provided'}
            </strong>
          </div>
        </div>

      </div>

      <div className="sf-customer-footer">
        <p>
          Delivery contact details can be different
          from your account information.
        </p>

        <Link
          to="/account/settings"
          className="sf-customer-edit"
        >
          Edit profile
        </Link>
      </div>
    </>
  )}

</section>

      <section className={panel}>
        <h2 className="text-xl font-black">Delivery details</h2>

<div className="sf-checkout-address-section">

  <h3>Choose delivery address</h3>

  {profile.isLoading && (
    <p className="sf-checkout-address-note">
      Loading saved addresses...
    </p>
  )}

  {profile.isError && (
    <p className="sf-checkout-address-note">
      Saved addresses could not be loaded.
      You can enter an address manually.
    </p>
  )}

  <div className="sf-checkout-address-grid">

    {savedAddresses.map(item => (
      <button
        type="button"
        key={item._id}
        disabled={quoteRequest.isPending || checkout.isPending}
        aria-pressed={activeAddressId === item._id}
        onClick={() => selectAddress(item._id)}
        className={`sf-checkout-address-card ${
          activeAddressId === item._id
            ? 'is-selected'
            : ''
        }`}
      >
        <div className="sf-checkout-address-top">
          <strong>{item.label}</strong>

          {activeAddressId === item._id && (
            <Check className="size-4" />
          )}
        </div>

        {item.isDefault && (
          <span className="sf-checkout-default-label">
            Default address
          </span>
        )}

        <strong>{item.recipientName}</strong>

        <p>
          {item.line1}
          {item.line2 ? `, ${item.line2}` : ''}
        </p>

        <p>
          {item.city}, {item.state} {item.postalCode}
        </p>

        <p>{item.phone}</p>
      </button>
    ))}

    <button
      type="button"
      disabled={quoteRequest.isPending || checkout.isPending}
      aria-pressed={activeAddressId === 'new'}
      className={`sf-checkout-address-new ${
        activeAddressId === 'new'
          ? 'is-selected'
          : ''
      }`}
      onClick={() => selectAddress('new')}
    >
      <span className="sf-checkout-address-plus">+</span>
      Use a new address
    </button>

  </div>

</div>

        
<div className="sf-checkout-form-section">

  <div className="sf-checkout-form-heading">
    <h3>Delivery address details</h3>
    <p>
      Please provide accurate details for
      successful delivery.
    </p>
  </div>

  <div className="sf-checkout-form-grid">

    {addressFields.map(item => (
      <label
        key={item.key}
        className={`sf-checkout-field ${
          item.key === 'line1' ||
          item.key === 'line2'
            ? 'is-full-width'
            : ''
        }`}
      >
        <span>
          {item.label}
          {item.key !== 'line2' && (
            <span className="sf-required"> *</span>
          )}
        </span>

        <input
          type={item.key === 'phone' ? 'tel' : 'text'}
          inputMode={
            item.key === 'postalCode'
              ? 'numeric'
              : item.key === 'phone'
                ? 'tel'
                : 'text'
          }
          required={item.key !== 'line2'}
          maxLength={
            item.key === 'postalCode' ? 6 : undefined
          }
          pattern={
            item.key === 'postalCode'
              ? '[0-9]{6}'
              : undefined
          }
          className={field}
          placeholder={item.placeholder}
          autoComplete={item.autoComplete}
          disabled={
            quoteRequest.isPending ||
            checkout.isPending
          }
          value={address[item.key] ?? ''}
          onChange={event =>
            setAddress(current => ({
              ...current,
              [item.key]: event.target.value,
            }))
          }
        />
      </label>
    ))}

    <label className="sf-checkout-field">
      <span>Country</span>
      <input
        className={field}
        value="India"
        readOnly
      />
    </label>

  </div>

</div>

        
<div className="sf-shipping-section">

  <div className="sf-shipping-heading">
    <h3>Shipping & delivery</h3>
    <p>
      Check available delivery options for your address.
    </p>
  </div>

  <Button
    type="button"
    className="sf-shipping-check-button"
    disabled={
      !/^\d{6}$/.test(address.postalCode) ||
      !address.recipientName.trim() ||
      !address.phone.trim() ||
      !address.line1.trim() ||
      !address.city.trim() ||
      !address.state.trim() ||
      quoteRequest.isPending ||
      checkout.isPending
    }
    loading={quoteRequest.isPending}
    onClick={() => {
      setQuote(undefined);
      quoteRequest.mutate();
    }}
  >
    <MapPin className="size-4" />
    {quote
      ? 'Check delivery again'
      : 'Check delivery options'}
  </Button>

  {!quote && !quoteRequest.isPending && (
    <p className="sf-shipping-note">
      Complete your address to check shipping
      availability and charges.
    </p>
  )}

  {quote && (
    <div className="sf-shipping-results">

      {quote.serviceable && quote.methods.length > 0 ? (
        <>
          <div className="sf-shipping-success">
            <Check className="size-4" />
            Shipping options available
          </div>

          <div className="sf-shipping-options">

            {quote.methods.map(method => {
              const isSelected =
                shippingMethod === method.method;

              const isPickup =
                method.method === 'store_pickup';

              return (
                <button
                  type="button"
                  key={method.method}
                  disabled={checkout.isPending}
                  aria-pressed={isSelected}
                  className={`sf-shipping-option ${
                    isSelected ? 'is-selected' : ''
                  }`}
                  onClick={() =>
                    setShippingMethod(method.method)
                  }
                >
                  <span className="sf-shipping-icon">
                    {isPickup ? (
                      <Store className="size-5" />
                    ) : (
                      <Truck className="size-5" />
                    )}
                  </span>

                  <span className="sf-shipping-option-info">
                    <strong>
                      {isPickup
                        ? 'Store pickup'
                        : 'Home delivery'}
                    </strong>

                    <small>
                      {isPickup
                        ? 'Collect your order from the store'
                        : 'Delivered to your selected address'}
                    </small>
                  </span>

                  <strong className="sf-shipping-price">
                    {method.chargePaise === 0
                      ? 'FREE'
                      : money(method.chargePaise)}
                  </strong>

                  <span className="sf-shipping-radio">
                    {isSelected && (
                      <Check className="size-3" />
                    )}
                  </span>
                </button>
              );
            })}

          </div>
        </>
      ) : (
        <div className="sf-shipping-unavailable">
          <AlertCircle className="size-5 shrink-0" />

          <div>
            <strong>Delivery unavailable</strong>
            <p>
              {quote.unserviceableReason?.message ??
                'No shipping options are available for this address.'}
            </p>
          </div>
        </div>
      )}

    </div>
  )}

</div>

        
        </section>

        <section className={panel}>
          <h2 className="text-xl font-black">
            Payment
          </h2>

          <div className="mt-4 space-y-2">
            {availableMethods.length ? (
              availableMethods.map(method => (
                <label
                  key={method.method}
                  className="flex min-h-12 items-center gap-3 rounded-xl border p-3"
                >
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === method.method}
                    disabled={checkout.isPending}
                    onChange={() =>
                      setPaymentMethod(method.method)
                    }
                  />

                  <span className="font-semibold">
                    {method.method === 'direct_upi'
                      ? 'Direct UPI — manual verification'
                      : method.method === 'cashfree_upi'
                        ? 'Cashfree UPI'
                        : 'Razorpay'}
                  </span>
                </label>
              ))
            ) : (
              <p className="text-sm text-rose-600">
                No payment method is currently available.
              </p>
            )}
          </div>

          {paymentMethod === 'direct_upi' && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              UPI proof is reviewed by the shop.
              Submission does not mark the order as paid.
            </p>
          )}
        </section>

        
<Button
  type="submit"
  className="sf-checkout-place-order"
  loading={checkout.isPending}
  disabled={
    cart.isLoading ||
    cart.isError ||
    !cart.data?.lines.length ||
    methods.isLoading ||
    methods.isError ||
    !availableMethods.some(
      method => method.method === paymentMethod
    ) ||
    !quote?.serviceable ||
    !quote?.methods.some(
      method => method.method === shippingMethod
    ) ||
    quoteRequest.isPending ||
    checkout.isPending
  }
>
  <ShieldCheck className="size-5" />

  {checkout.isPending
    ? 'Processing your order...'
    : 'Place order securely'}
</Button>

{checkout.isError && (
  <div
    role="alert"
    className="mt-3 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
  >
    <AlertCircle className="size-5 shrink-0" />

    <div>
      <strong>Unable to confirm your order</strong>

      <p className="mt-1">
        Please check your order history before
        placing another order. Your previous
        request may have been processed.
      </p>

      <Link
        to="/account/orders"
        className="mt-2 inline-block font-semibold underline"
      >
        Check my orders
      </Link>
    </div>
  </div>
)}

      </form>

      
<aside className="sf-checkout-summary">

  <div className="sf-checkout-summary-header">
    <div>
      <h2>Order summary</h2>
      <p>
        {totalItems} {totalItems === 1 ? 'item' : 'items'}
        {' '}in your order
      </p>
    </div>

    <div className="sf-checkout-summary-icon">
      <ShoppingBag size={22} strokeWidth={1.7} />
    </div>
  </div>

  <div className="sf-checkout-summary-products">

    {cart.isLoading ? (
      <p className="sf-checkout-summary-message">
        Loading your order...
      </p>
    ) : cart.isError ? (
      <div className="sf-checkout-summary-message">
        Unable to load your cart.

        <button
          type="button"
          onClick={() => void cart.refetch()}
        >
          Try again
        </button>
      </div>
    ) : cartLines.length === 0 ? (
      <p className="sf-checkout-summary-message">
        Your cart is empty.
      </p>
    ) : (
      cartLines.map(line => (
        <div
          key={line.id}
          className="sf-checkout-summary-product"
        >
          <div className="sf-checkout-product-media">

            <CheckoutProductImage
              src={line.thumbnailUrl}
              name={line.name}
            />

            <span className="sf-checkout-product-quantity">
              {line.quantity}
            </span>

          </div>

          <div className="sf-checkout-product-info">
            <h3>{line.name}</h3>

            <p>
              Qty: {line.quantity}
            </p>
          </div>

          <strong className="sf-checkout-product-price">
            {money(line.lineTotalPaise)}
          </strong>
        </div>
      ))
    )}

  </div>

  <Link
    to="/account/cart"
    className="sf-checkout-edit-cart"
  >
    Edit shopping cart
  </Link>

  <div className="sf-checkout-price-breakdown">

    <div className="sf-checkout-price-row">
      <span>Subtotal</span>
      <strong>
        {cart.data ? money(subtotalPaise) : '—'}
      </strong>
    </div>

    <div className="sf-checkout-price-row">
      <span>
        {selectedShippingOption?.method === 'store_pickup'
          ? 'Store pickup'
          : 'Shipping'}
      </span>

      {shippingPaise === undefined ? (
        <small>Not calculated</small>
      ) : shippingPaise === 0 ? (
        <strong className="sf-checkout-free">
          FREE
        </strong>
      ) : (
        <strong>{money(shippingPaise)}</strong>
      )}
    </div>

  </div>

  <div
    className="sf-checkout-total"
    aria-live="polite"
  >
    <div>
      <h3>Estimated total</h3>
      <small>INR</small>
    </div>

    <strong>
      {cart.data && shippingPaise !== undefined
        ? money(estimatedTotalPaise)
        : '—'}
    </strong>
  </div>

  <p className="sf-checkout-total-note">
    Final pricing, applicable taxes and discounts
    are verified when your order is placed.
  </p>

  <div className="sf-checkout-summary-secure">
    <ShieldCheck size={22} strokeWidth={1.7} />

    <div>
      <strong>Secure checkout</strong>
      <p>
        Your order details are verified by the server.
      </p>
    </div>
  </div>

</aside>
    </div>;
}
