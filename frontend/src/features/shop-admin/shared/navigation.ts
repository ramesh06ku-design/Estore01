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
  { label: "Inventory", icon: Boxes, disabled: true },
  { label: "Orders", icon: ShoppingBag, disabled: true },
  { label: "Customers", icon: UsersRound, disabled: true },
  { label: "Payments", icon: CreditCard, disabled: true },
  { label: "Payment review", icon: CircleDollarSign, disabled: true },
  { label: "Shipping", icon: Truck, disabled: true },
  { label: "Returns & refunds", icon: RotateCcw, disabled: true },
  { label: "Store settings", icon: Settings, disabled: true },
  {
    label: "Team management",
    icon: UserRoundCog,
    disabled: true,
    ownerOnly: true,
  },
  { label: "Subscription", icon: PackageCheck, disabled: true },
  { label: "Platform billing", icon: ReceiptText, disabled: true },
  { label: "Support", icon: Headphones, disabled: true },
];
export function merchantNavigation(role?: AuthRole): ShellNavItem[] {
  return plannedNavigation.filter(
    (item) => !item.ownerOnly || role === "shop_owner",
  );
}
