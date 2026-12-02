import { render, screen } from "@testing-library/react";
import { LayoutDashboard, ShoppingBag } from "lucide-react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { merchantNavigation } from "@/features/shop-admin/shared/navigation";
import { AdminShell } from "@/layouts/shared/admin-shell";

vi.mock("@/services/auth/auth-provider", () => ({
  useAuth: () => ({
    sessions: {
      shop_member: {
        principal: {
          displayName: "Merchant Admin",
          email: "admin@example.test",
          role: "shop_admin",
        },
      },
    },
    logout: vi.fn(),
  }),
}));
vi.mock("@/components/feedback/toast", () => ({
  useToast: () => ({ notify: vi.fn() }),
}));

describe("shop admin navigation", () => {
  it("enables dashboard and catalog navigation while scoping team management to owners", () => {
    const owner = merchantNavigation("shop_owner");
    const admin = merchantNavigation("shop_admin");
    expect(owner.find((item) => item.label === "Dashboard")?.to).toBe("/admin");
    expect(
      owner.filter((item) => !item.disabled).map((item) => item.label),
    ).toEqual([
      "Dashboard",
      "Products",
      "Categories",
      "Inventory",
      "Orders",
      "Customers",
      "Payments",
      "Payment review",
      "Shipping",
      "Returns & refunds",
      "Store settings",
      "Team management",
      "Subscription",
      "Platform billing",
      "Support",
    ]);
    expect(owner.some((item) => item.label === "Team management")).toBe(true);
    expect(admin.some((item) => item.label === "Team management")).toBe(false);
  });

  it("does not keep the dashboard root active on nested admin routes", () => {
    render(
      <MemoryRouter initialEntries={["/admin/orders"]}>
        <Routes>
          <Route
            path="/admin"
            element={
              <AdminShell
                domain="shop_member"
                productLabel="Demo Shop"
                loginPath="/admin/login"
                navItems={[
                  { label: "Dashboard", to: "/admin", icon: LayoutDashboard },
                  { label: "Orders", to: "/admin/orders", icon: ShoppingBag },
                ]}
              />
            }
          >
            <Route path="orders" element={<p>Orders page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    const dashboard = screen.getAllByRole("link", { name: "Dashboard" })[0];
    const ordersLink = screen.getAllByRole("link", { name: "Orders" })[0];
    expect(dashboard).not.toHaveClass("bg-brand-600");
    expect(ordersLink).toHaveClass("bg-brand-600");
  });
});
