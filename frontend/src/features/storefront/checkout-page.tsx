import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/services/auth/auth-provider';
import { money, useCart, useCustomerProfile, usePaymentMethods, type Address, type Order } from './storefront-data';

const field='min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#40566D] focus:ring-2 focus:ring-[#D7E4F0]';
const panel='rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm';
const emptyAddress:Address={recipientName:'',phone:'',line1:'',city:'',state:'',postalCode:'',countryCode:'IN'};
type Quote={serviceable:boolean;methods:Array<{method:'delivery'|'store_pickup';chargePaise:number}>;unserviceableReason?:{message:string}};

export function CheckoutPage(){
  const cart=useCart();
  const methods=usePaymentMethods();
  const profile=useCustomerProfile();
  void profile;
  const{authorizedRequest}=useAuth();
  const{notify}=useToast();
  const navigate=useNavigate();
  const[address,setAddress]=useState<Address>(emptyAddress);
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
  return <div className="grid gap-8 lg:grid-cols-[1fr_22rem]"><form onSubmit={submit} className="space-y-6"><div><h1 className="text-3xl font-black text-[#24394d]">Secure checkout</h1><p className="mt-2 text-slate-500">Final pricing and inventory are verified by the server.</p></div><section className={panel}><h2 className="text-xl font-black">Delivery details</h2><div className="mt-5 grid gap-4 sm:grid-cols-2">{(['recipientName','phone','line1','line2','city','state','postalCode'] as const).map(key=><label key={key} className={key==='line1'||key==='line2'?'sm:col-span-2':''}><span className="mb-1 block text-sm font-semibold capitalize">{key.replace(/([A-Z])/g,' $1')}</span><input required={key!=='line2'} className={field} value={address[key]??''} onChange={event=>setAddress(current=>({...current,[key]:event.target.value}))}/></label>)}</div><Button type="button" variant="secondary" className="mt-4 rounded-full" disabled={!/^\d{6}$/.test(address.postalCode)} loading={quoteRequest.isPending} onClick={()=>quoteRequest.mutate()}>Check delivery options</Button>{quote&&<div className="mt-4">{quote.serviceable?<div className="flex flex-wrap gap-2">{quote.methods.map(method=><button type="button" key={method.method} onClick={()=>setShippingMethod(method.method)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${shippingMethod===method.method?'bg-[#40566D] text-white':''}`}>{method.method==='delivery'?'Delivery':'Store pickup'} · {money(method.chargePaise)}</button>)}</div>:<p className="text-sm text-rose-600">{quote.unserviceableReason?.message}</p>}</div>}</section><section className={panel}><h2 className="text-xl font-black">Payment</h2><div className="mt-4 space-y-2">{availableMethods.length?availableMethods.map(method=><label key={method.method} className="flex min-h-12 items-center gap-3 rounded-xl border p-3"><input type="radio" name="payment" checked={paymentMethod===method.method} onChange={()=>setPaymentMethod(method.method)}/><span className="font-semibold">{method.method==='direct_upi'?'Direct UPI — manual verification':method.method==='cashfree_upi'?'Cashfree UPI':'Razorpay'}</span></label>):<p className="text-sm text-rose-600">No payment method is currently available.</p>}</div>{paymentMethod==='direct_upi'&&<p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">UPI proof is reviewed by the shop. Submission does not mark the order as paid.</p>}</section><Button type="submit" className="w-full rounded-full" loading={checkout.isPending} disabled={!cart.data?.lines.length||!availableMethods.length||!quote?.serviceable}>Place order securely</Button></form><aside className={`${panel} h-fit`}><h2 className="text-xl font-black">Summary</h2>{cart.data?.lines.map(line=><div key={line.id} className="mt-4 flex justify-between gap-3 text-sm"><span>{line.quantity} × {line.name}</span><strong>{money(line.lineTotalPaise)}</strong></div>)}<div className="mt-5 flex justify-between border-t pt-4"><strong>Subtotal</strong><strong>{money(cart.data?.subtotalPaise??0)}</strong></div></aside></div>;
}
