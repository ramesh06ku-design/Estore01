import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  Check,
  Truck,
  Store,
  MapPin,
  AlertCircle,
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

export function CheckoutPage(){
  const cart=useCart();
  const methods=usePaymentMethods();
  const profile=useCustomerProfile();
  const{authorizedRequest}=useAuth();
  const{notify}=useToast();
  const navigate=useNavigate();
  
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
    mutationFn:()=>authorizedRequest<Order>('customer','/tenant/customer/checkout/orders',{method:'POST',headers:{'Idempotency-Key':crypto.randomUUID()},body:{deliveryAddress:address,shippingMethod,paymentMethod}}),
    onSuccess:async(order)=>{
      try{
        const payment=await authorizedRequest<{attempt:{_id:string};upiUri?:string;qrDataUrl?:string;paymentSessionId?:string}>('customer',`/tenant/customer/orders/${order._id}/payments`,{method:'POST',headers:{'Idempotency-Key':crypto.randomUUID()},body:{method:paymentMethod}});
        void navigate(`/account/payments/${payment.attempt._id}`,{state:payment});
      }catch(error){
        notify(error instanceof Error?error.message:'Order created; payment initiation failed','error');
        void navigate(`/account/orders/${order._id}`);
      }
    },
    onError:(error)=>notify(error instanceof Error?error.message:'Checkout failed','error'),
  });
  const availableMethods=methods.data?.filter(method=>method.available)??[];
  function submit(event:FormEvent){event.preventDefault();checkout.mutate()}
  return <div className="sf-checkout-page grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <form onSubmit={submit} className="space-y-6">
      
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
          className="w-full rounded-full"
          loading={checkout.isPending}
          disabled={
            !cart.data?.lines.length ||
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
          Place order securely
        </Button>

      </form>

      <aside className={`${panel} h-fit`}>
        <h2 className="text-xl font-black">
          Summary
        </h2>

        {cart.data?.lines.map(line => (
          <div
            key={line.id}
            className="mt-4 flex justify-between gap-3 text-sm"
          >
            <span>
              {line.quantity} × {line.name}
            </span>

            <strong>
              {money(line.lineTotalPaise)}
            </strong>
          </div>
        ))}

        <div className="mt-5 flex justify-between border-t pt-4">
          <strong>Subtotal</strong>

          <strong>
            {money(cart.data?.subtotalPaise ?? 0)}
          </strong>
        </div>
      </aside>

    </div>;
}
