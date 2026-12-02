import {
  Boxes,
  CircleDollarSign,
  CreditCard,
  Headphones,
  LayoutDashboard,
  Package,
  PackageCheck,
  ReceiptText,
  RotateCcw,
  Settings,
  ShoppingBag,
  Tags,
  Truck,
  UserRoundCog,
  UsersRound,
} from "lucide-react";
import type { ShellNavItem } from "@/layouts/shared/admin-shell";
import type { AuthRole } from "@/services/auth/types";

type MerchantNavItem = ShellNavItem & { ownerOnly?: boolean };
const plannedNavigation: MerchantNavItem[] = [
  { label: "Dashboard", to: "/admin", icon: LayoutDashboard },
  { label: "Products", to: "/admin/products", icon: Package },
  { label: "Categories", to: "/admin/categories", icon: Tags },
  { label: "Inventory", to: "/admin/inventory", icon: Boxes },
  { label: "Orders", to: "/admin/orders", icon: ShoppingBag },
  { label: "Customers", to: "/admin/customers", icon: UsersRound },
  { label: "Payments", to: "/admin/payments", icon: CreditCard },
  {
    label: "Payment review",
    to: "/admin/payments/review",
    icon: CircleDollarSign,
  },
  { label: "Shipping", to: "/admin/shipments", icon: Truck },
  { label: "Returns & refunds", to: "/admin/returns", icon: RotateCcw },
  { label: "Store settings", to: "/admin/settings", icon: Settings },
  {
    label: "Team management",
    icon: UserRoundCog,
    to: "/admin/team",
    ownerOnly: true,
  },
  { label: "Subscription", to: "/admin/subscription", icon: PackageCheck },
  { label: "Platform billing", to: "/admin/billing", icon: ReceiptText },
  { label: "Support", to: "/admin/support", icon: Headphones },
];
export function merchantNavigation(role?: AuthRole): ShellNavItem[] {
  return plannedNavigation.filter(
    (item) => !item.ownerOnly || role === "shop_owner",
  );
}
