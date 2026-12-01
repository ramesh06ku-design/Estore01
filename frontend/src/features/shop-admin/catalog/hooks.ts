import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/services/auth/auth-provider";
import { queryKeys } from "@/services/api/query-keys";
import { catalogApi } from "./api";
import type { ProductInput } from "./types";
export function useProducts(filters: Record<string, unknown>) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminCatalog.products(filters),
    queryFn: () => catalogApi.products(authorizedRequest, filters),
    placeholderData: keepPreviousData,
  });
}
export function useProduct(id: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminCatalog.product(id),
    queryFn: () => catalogApi.product(authorizedRequest, id),
    enabled: !!id,
  });
}
export function useCategories(
  filters: Record<string, unknown> = { limit: 100, status: "active" },
) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminCatalog.categories(filters),
    queryFn: () => catalogApi.categories(authorizedRequest, filters),
    placeholderData: keepPreviousData,
  });
}
export function useEntitlements() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminCatalog.entitlements,
    queryFn: () => catalogApi.entitlements(authorizedRequest),
  });
}
export function useCatalogMutations() {
  const { authorizedRequest } = useAuth();
  const q = useQueryClient();
  const invalidate = async () => {
    await Promise.all([
      q.invalidateQueries({ queryKey: queryKeys.shopAdminCatalog.all }),
      q.invalidateQueries({ queryKey: queryKeys.shopAdminDashboard.all }),
    ]);
  };
  return {
    createProduct: useMutation({
      mutationFn: (x: ProductInput) =>
        catalogApi.createProduct(authorizedRequest, x),
      onSuccess: invalidate,
    }),
    updateProduct: useMutation({
      mutationFn: ({
        id,
        input,
      }: {
        id: string;
        input: Partial<ProductInput>;
      }) => catalogApi.updateProduct(authorizedRequest, id, input),
      onSuccess: invalidate,
    }),
    transition: useMutation({
      mutationFn: ({
        id,
        action,
      }: {
        id: string;
        action: "publish" | "unpublish" | "archive";
      }) => catalogApi.transition(authorizedRequest, id, action),
      onSuccess: invalidate,
    }),
    createCategory: useMutation({
      mutationFn: (x: Parameters<typeof catalogApi.createCategory>[1]) =>
        catalogApi.createCategory(authorizedRequest, x),
      onSuccess: invalidate,
    }),
    updateCategory: useMutation({
      mutationFn: ({
        id,
        input,
      }: {
        id: string;
        input: Parameters<typeof catalogApi.updateCategory>[2];
      }) => catalogApi.updateCategory(authorizedRequest, id, input),
      onSuccess: invalidate,
    }),
    archiveCategory: useMutation({
      mutationFn: (id: string) =>
        catalogApi.archiveCategory(authorizedRequest, id),
      onSuccess: invalidate,
    }),
    addVariant: useMutation({
      mutationFn: ({
        id,
        input,
      }: {
        id: string;
        input: Parameters<typeof catalogApi.addVariant>[2];
      }) => catalogApi.addVariant(authorizedRequest, id, input),
      onSuccess: invalidate,
    }),
    updateVariant: useMutation({
      mutationFn: ({
        pid,
        id,
        input,
      }: {
        pid: string;
        id: string;
        input: Parameters<typeof catalogApi.updateVariant>[3];
      }) => catalogApi.updateVariant(authorizedRequest, pid, id, input),
      onSuccess: invalidate,
    }),
    archiveVariant: useMutation({
      mutationFn: ({ pid, id }: { pid: string; id: string }) =>
        catalogApi.archiveVariant(authorizedRequest, pid, id),
      onSuccess: invalidate,
    }),
    removeMedia: useMutation({
      mutationFn: (id: string) => catalogApi.removeMedia(authorizedRequest, id),
      onSuccess: invalidate,
    }),
    authorizedRequest,
  };
}
