import type { RequestOptions } from "@/services/api/types";
import type { AdjustmentInput, CursorPage, InventoryFilters, InventoryMovement, InventoryRow } from "./types";
type Request = <T>(domain:"shop_member",path:string,options?:RequestOptions)=>Promise<T>;
const query=(values:Record<string,string|number|undefined>)=>new URLSearchParams(Object.entries(values).flatMap(([key,value])=>value===undefined?[]:[[key,String(value)]])).toString();
export const inventoryApi={
  list:(request:Request,filters:InventoryFilters,cursor?:string)=>request<CursorPage<InventoryRow>>("shop_member",`/tenant/admin/catalog/inventory?${query({...filters,cursor})}`),
  movements:(request:Request,cursor?:string)=>request<CursorPage<InventoryMovement>>("shop_member",`/tenant/admin/reports/inventory?${query({limit:20,cursor,sort:"newest"})}`),
  adjust:(request:Request,itemId:string,input:AdjustmentInput)=>request<InventoryRow>("shop_member",`/tenant/admin/catalog/inventory/${encodeURIComponent(itemId)}/adjust`,{method:"POST",body:input}),
};
