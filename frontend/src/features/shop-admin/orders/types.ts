export type OrderStatus="pending_payment"|"payment_review"|"confirmed"|"processing"|"shipped"|"delivered"|"cancelled"|"expired";
export interface Address{recipientName:string;phone:string;line1:string;line2?:string;city:string;state:string;postalCode:string;countryCode:string}
export interface OrderLine{_id:string;productId:string;variantId?:string;name:string;sku?:string;optionValues:Record<string,string>;quantity:number;unitPricePaise:number;lineTotalPaise:number}
export interface Order{_id:string;customerId:string;orderNumber:string;status:OrderStatus;paymentStatus:string;fulfillmentStatus:string;paymentMethod:string;deliveryAddress:Address;lines:OrderLine[];subtotalPaise:number;shippingPaise:number;discountPaise:number;taxPaise:number;totalPaise:number;createdAt:string;updatedAt:string}
export interface TimelineEntry{_id:string;fromStatus?:OrderStatus;toStatus:OrderStatus;actorRole:string;note?:string;createdAt:string}
export interface OrderDetail extends Order{timeline:TimelineEntry[]}
export interface OrderFilters{limit:number;search?:string;status?:OrderStatus;from?:string;to?:string}
export interface CursorPage<T>{items:T[];nextCursor:string|null}
export interface OrderStat{_id:OrderStatus;count:number;totalPaise:number}
