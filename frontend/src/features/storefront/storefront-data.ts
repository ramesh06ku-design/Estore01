import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api/client';
import { useAuth } from '@/services/auth/auth-provider';

export interface Media { _id?: string; deliveryUrl: string; primary?: boolean; position?: number; mimeType?: string }
export interface InventorySummary { available: number; lowStock?: boolean }
export interface ProductSummary { _id: string; name: string; slug: string; shortDescription?: string; brand?: string; basePricePaise: number; compareAtPricePaise?: number; productType: 'simple'|'variable'; categoryIds: string[]; thumbnailUrl?: string|null; inventory: InventorySummary; priceRangePaise?: {min:number;max:number}|null }
export interface Variant { _id: string; sku: string; optionValues: Record<string,string>; pricePaise: number; availableStock: number }
export interface ProductDetail extends ProductSummary { description?: string; tags?: string[]; variants: Variant[]; media: Media[]; availableStock: number }
export interface Category { _id:string; name:string; slug:string; description?:string; parentId?:string|null; media?:Media[] }
export interface Page<T> { items:T[]; nextCursor:string|null }

export interface CartLine {
  id: string;
  productId: string;
  variantId?: string;
  quantity: number;
  name: string;
  sku?: string;
  optionValues: Record<string, string>;
  thumbnailUrl?: string | null;
  unitPricePaise: number;
  lineTotalPaise: number;
}
export interface Cart { id:string|null; lines:CartLine[]; subtotalPaise:number; expiresAt:string|null }
export interface Address { recipientName:string; phone:string; line1:string; line2?:string; city:string; state:string; postalCode:string; countryCode:'IN' }
export interface Order { _id:string; orderNumber:string; status:string; paymentStatus:string; fulfillmentStatus:string; paymentMethod:string; paymentAttemptReference?:string; lines:Array<{_id:string;name:string;sku?:string;quantity:number;unitPricePaise:number;lineTotalPaise:number}>; subtotalPaise:number;shippingPaise:number;discountPaise:number;taxPaise:number;totalPaise:number;deliveryAddress:Address;createdAt:string;timeline?:Array<{status:string;note?:string;createdAt:string}> }
export interface PaymentMethod { method:'cashfree_upi'|'razorpay'|'direct_upi';available:boolean;reason?:string }
export interface ReturnItem { _id:string; orderLineId:string; quantity:number; requestedQuantity?:number }
export interface ReturnRecord { _id:string;orderId:string;status:string;refundStatus:string;reason:string;createdAt:string;items:ReturnItem[] }
export interface SavedAddress extends Address { _id:string;label:string;isDefault:boolean }
export interface CustomerProfile { id:string;email:string;displayName:string;phone:string;savedAddresses:SavedAddress[] }
export interface Shipment { _id:string;status:string;fulfillmentType:string;courierName?:string;awbNumber?:string;trackingUrl?:string;estimatedDeliveryAt?:string;createdAt:string }
export interface Tracking { shipment:Shipment;events:Array<{status?:string;occurredAt:string;location?:string;message?:string}> }
export interface Refund { _id:string;provider:string;status:string;amountPaise:number;providerStatus?:string;failureMessage?:string;completedAt?:string;createdAt:string }

const customerKey=['customer-storefront'] as const;
export const money=(paise:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(paise/100);
export const date=(value:string)=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(value));

export function useCategories(){return useQuery({queryKey:['storefront','categories'],queryFn:({signal})=>apiRequest<Page<Category>>('/tenant/storefront/categories?limit=100',{signal}),staleTime:300_000});}
export function useProducts(params:URLSearchParams){const query=params.toString();return useQuery({queryKey:['storefront','products',query],queryFn:({signal})=>apiRequest<Page<ProductSummary>>(`/tenant/storefront/products?limit=20${query?`&${query}`:''}`,{signal})});}
export function useProduct(slug?:string){return useQuery({queryKey:['storefront','product',slug],queryFn:({signal})=>apiRequest<ProductDetail>(`/tenant/storefront/products/${encodeURIComponent(slug!)}`,{signal}),enabled:Boolean(slug)});}
export function useCart(){const{sessions,authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'cart'],queryFn:({signal})=>authorizedRequest<Cart>('customer','/tenant/customer/cart',{signal}),enabled:Boolean(sessions.customer)});}
export function useCartActions(){const{authorizedRequest}=useAuth();const client=useQueryClient();const update=(data:Cart)=>client.setQueryData([...customerKey,'cart'],data);return{
 add:useMutation({mutationFn:(body:{productId:string;variantId?:string;quantity:number})=>authorizedRequest<Cart>('customer','/tenant/customer/cart/items',{method:'POST',body}),onSuccess:update}),
 change:useMutation({mutationFn:({id,quantity}:{id:string;quantity:number})=>authorizedRequest<Cart>('customer',`/tenant/customer/cart/items/${id}`,{method:'PATCH',body:{quantity}}),onSuccess:update}),
 remove:useMutation({mutationFn:(id:string)=>authorizedRequest<Cart>('customer',`/tenant/customer/cart/items/${id}`,{method:'DELETE'}),onSuccess:update}),
 clear:useMutation({mutationFn:()=>authorizedRequest<void>('customer','/tenant/customer/cart',{method:'DELETE'}),onSuccess:()=>update({id:null,lines:[],subtotalPaise:0,expiresAt:null})})};}
export function useOrders(){const{authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'orders'],queryFn:({signal})=>authorizedRequest<Page<Order>>('customer','/tenant/customer/orders?limit=50',{signal})});}
export function useOrder(id?:string){const{authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'order',id],queryFn:({signal})=>authorizedRequest<Order>('customer',`/tenant/customer/orders/${id}`,{signal}),enabled:Boolean(id)});}
export function useReturns(){const{authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'returns'],queryFn:({signal})=>authorizedRequest<Page<ReturnRecord>>('customer','/tenant/customer/returns?limit=50',{signal})});}
export function usePaymentMethods(){const{authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'payment-methods'],queryFn:({signal})=>authorizedRequest<PaymentMethod[]>('customer','/tenant/customer/payments/methods',{signal})});}
export function useCustomerProfile(){const{authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'profile'],queryFn:({signal})=>authorizedRequest<CustomerProfile>('customer','/tenant/customer/profile',{signal})});}
export function useOrderShipments(orderId?:string){const{authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'shipments',orderId],queryFn:({signal})=>authorizedRequest<Shipment[]>('customer',`/tenant/customer/orders/${orderId}/shipments`,{signal}),enabled:Boolean(orderId)});}
export function useTracking(shipmentId?:string){const{authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'tracking',shipmentId],queryFn:({signal})=>authorizedRequest<Tracking>('customer',`/tenant/customer/shipments/${shipmentId}/tracking`,{signal}),enabled:Boolean(shipmentId)});}
export function useReturn(id?:string){const{authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'return',id],queryFn:({signal})=>authorizedRequest<ReturnRecord>('customer',`/tenant/customer/returns/${id}`,{signal}),enabled:Boolean(id)});}
export function useReturnRefunds(id?:string){const{authorizedRequest}=useAuth();return useQuery({queryKey:[...customerKey,'return-refunds',id],queryFn:({signal})=>authorizedRequest<Refund[]>('customer',`/tenant/customer/returns/${id}/refunds`,{signal}),enabled:Boolean(id)});}
