import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { catalogApi } from "@/features/shop-admin/catalog/api";
import { MediaManager } from "@/features/shop-admin/media/media-manager";
import { VariantEditor } from "@/features/shop-admin/products/variant-editor";
import { useUnsavedChanges } from "@/features/shop-admin/shared/use-unsaved-changes";
const request = vi.fn();
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
);
describe("catalog continuation workflows", () => {
  it("persists primary image and gallery position through the tenant API", async () => {
    request.mockResolvedValueOnce({});
    await catalogApi.updateMedia(request, "media-1", {
      primary: true,
      position: 2,
    });
    expect(request).toHaveBeenCalledWith(
      "shop_member",
      "/tenant/admin/catalog/media/media-1",
      { method: "PATCH", body: { primary: true, position: 2 } },
    );
  });
  it("validates image selection and labels a valid file as a local preview", async () => {
    const create = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:preview");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    render(
      <MediaManager
        resourceType="product"
        resourceId="507f1f77bcf86cd799439011"
        assets={[]}
        limit={3}
        request={request}
      />,
      { wrapper },
    );
    const input = screen.getByLabelText("Select images");
    fireEvent.change(input, {
      target: {
        files: [new File(["text"], "bad.txt", { type: "text/plain" })],
      },
    });
    expect(
      await screen.findByText(/unsupported image type/),
    ).toBeInTheDocument();
    fireEvent.change(input, {
      target: {
        files: [
          new File([new Uint8Array([255, 216, 255])], "photo.jpg", {
            type: "image/jpeg",
          }),
        ],
      },
    });
    expect(
      await screen.findByText(/Local preview · photo.jpg/),
    ).toBeInTheDocument();
    create.mockRestore();
  });
  it("updates an existing variant without replacing its identity", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(
      <VariantEditor
        variant={{
          _id: "variant-1",
          sku: "TEA-S",
          optionValues: { Size: "Small" },
          pricePaise: 10000,
          status: "active",
          mediaIds: [],
        }}
        options={[{ name: "Size", values: ["Small", "Large"] }]}
        onSave={save}
        onArchive={vi.fn()}
      />,
      { wrapper },
    );
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText("Variant SKU"));
    await user.type(screen.getByLabelText("Variant SKU"), "TEA-S-NEW");
    await user.click(screen.getByRole("button", { name: "Save variant" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          sku: "TEA-S-NEW",
          pricePaise: 10000,
          optionValues: { Size: "Small" },
        }),
      ),
    );
    expect(
      screen.getByText(/Inventory quantities and historical order snapshots/),
    ).toBeInTheDocument();
  });
  it("blocks internal navigation while dirty and allows staying on the form", () => {
    const confirmation = vi.spyOn(window, "confirm").mockReturnValue(false);
    function Harness() { useUnsavedChanges(true); return <a href="/admin/products">Leave</a>; }
    render(<Harness />);
    expect(fireEvent.click(screen.getByRole("link", { name: "Leave" }))).toBe(false);
    expect(confirmation).toHaveBeenCalledWith(expect.stringContaining("Discard"));
    confirmation.mockRestore();
  });
});
