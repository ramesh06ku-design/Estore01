import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/services/auth/auth-provider";
import { queryKeys } from "@/services/api/query-keys";
import { inventoryApi } from "./api";
import type { AdjustmentInput, InventoryFilters } from "./types";
export function useInventory(filters:InventoryFilters,cursor?:string){const{authorizedRequest}=useAuth();return useQuery({queryKey:queryKeys.shopAdminInventory.directory(filters,cursor),queryFn:()=>inventoryApi.list(authorizedRequest,filters,cursor),placeholderData:keepPreviousData});}
export function useInventoryMovements(cursor?:string){const{authorizedRequest}=useAuth();return useQuery({queryKey:queryKeys.shopAdminInventory.movements(cursor),queryFn:()=>inventoryApi.movements(authorizedRequest,cursor),placeholderData:keepPreviousData});}
export function useAdjustInventory(){const{authorizedRequest}=useAuth();const client=useQueryClient();return useMutation({mutationFn:({itemId,input}:{itemId:string;input:AdjustmentInput})=>inventoryApi.adjust(authorizedRequest,itemId,input),onSuccess:async()=>{await Promise.all([client.invalidateQueries({queryKey:queryKeys.shopAdminInventory.all}),client.invalidateQueries({queryKey:queryKeys.shopAdminCatalog.all}),client.invalidateQueries({queryKey:queryKeys.shopAdminDashboard.all})]);}});}
