import { describe, expect, it, vi } from "vitest";
import { catalogApi } from "@/features/shop-admin/catalog/api";
import { inrToPaise, paiseToInr } from "@/features/shop-admin/catalog/money";
import { productFormSchema } from "@/features/shop-admin/catalog/validation";

describe("shop admin catalog contracts", () => {
  it("converts INR to integer paise without floating-point arithmetic", () => {
    expect(inrToPaise("1234.56")).toBe(123456);
    expect(paiseToInr(123456)).toBe("1234.56");
    expect(() => inrToPaise("1.234")).toThrow();
  });

  it("rejects compare-at prices below the selling price and invalid variable options", () => {
    const result = productFormSchema.safeParse({
      name: "Tea",
      slug: "tea",
      description: "",
      shortDescription: "",
      brand: "",
      productType: "variable",
      priceInr: "100.00",
      compareAtInr: "99.00",
      sku: "",
      categoryId: "",
      tags: "",
      optionName: "",
      optionValues: "",
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual(
        expect.arrayContaining(["compareAtInr", "optionValues"]),
      );
  });

  it("sends bounded tenant catalog filters and never includes a shop identifier", async () => {
    const request = vi.fn().mockResolvedValue({ items: [], nextCursor: null });
    await catalogApi.products(request, {
      limit: 20,
      status: "published",
      productType: "simple",
    });
    expect(request).toHaveBeenCalledWith(
      "shop_member",
      "/tenant/admin/catalog/products?limit=20&status=published&productType=simple",
    );
    expect(request.mock.calls[0]?.[1]).not.toContain("shopId");
  });
});
