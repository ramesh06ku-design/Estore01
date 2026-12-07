import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Spinner } from "@/components/feedback/spinner";
import { HostGuard, ProtectedRoute, RootDispatcher } from "./route-guards";

const AuthLayout = lazy(() =>
  import("@/layouts/auth/auth-layout").then((module) => ({
    default: module.AuthLayout,
  })),
);
const PlatformLayout = lazy(() =>
  import("@/layouts/platform/platform-layout").then((module) => ({
    default: module.PlatformLayout,
  })),
);
const ShopAdminLayout = lazy(() =>
  import("@/layouts/shop-admin/shop-admin-layout").then((module) => ({
    default: module.ShopAdminLayout,
  })),
);
const StorefrontLayout = lazy(() =>
  import("@/layouts/storefront/storefront-layout").then((module) => ({
    default: module.StorefrontLayout,
  })),
);
const CustomerAccountLayout = lazy(() =>
  import("@/layouts/storefront/customer-account-layout").then((module) => ({
    default: module.CustomerAccountLayout,
  })),
);
const LoginPage = lazy(() =>
  import("@/features/auth/login-page").then((module) => ({
    default: module.LoginPage,
  })),
);
const CustomerRegistrationPage = lazy(() =>
  import("@/features/auth/customer-registration-page").then((module) => ({
    default: module.CustomerRegistrationPage,
  })),
);
const PlatformHomePage = lazy(() =>
  import("@/features/platform/platform-home-page").then((module) => ({
    default: module.PlatformHomePage,
  })),
);
const ShopDirectoryPage = lazy(() =>
  import("@/features/platform/shops/shop-directory-page").then((module) => ({
    default: module.ShopDirectoryPage,
  })),
);
const CreateShopPage = lazy(() =>
  import("@/features/platform/shops/create-shop-page").then((module) => ({
    default: module.CreateShopPage,
  })),
);
const ShopDetailPage = lazy(() =>
  import("@/features/platform/shops/shop-detail-page").then((module) => ({
    default: module.ShopDetailPage,
  })),
);
const PlanDirectoryPage = lazy(() =>
  import("@/features/platform/subscriptions/plan-directory-page").then(
    (module) => ({ default: module.PlanDirectoryPage }),
  ),
);
const PlanFormPage = lazy(() =>
  import("@/features/platform/subscriptions/plan-form-page").then((module) => ({
    default: module.PlanFormPage,
  })),
);
const PlanDetailPage = lazy(() =>
  import("@/features/platform/subscriptions/plan-detail-page").then(
    (module) => ({ default: module.PlanDetailPage }),
  ),
);
const SubscriptionDirectoryPage = lazy(() =>
  import("@/features/platform/subscriptions/subscription-directory-page").then(
    (module) => ({ default: module.SubscriptionDirectoryPage }),
  ),
);
const AssignSubscriptionPage = lazy(() =>
  import("@/features/platform/subscriptions/assign-subscription-page").then(
    (module) => ({ default: module.AssignSubscriptionPage }),
  ),
);
const SubscriptionDetailPage = lazy(() =>
  import("@/features/platform/subscriptions/subscription-detail-page").then(
    (module) => ({ default: module.SubscriptionDetailPage }),
  ),
);
const BillingOverviewPage = lazy(() =>
  import("@/features/platform/billing/billing-overview-page").then(
    (module) => ({ default: module.BillingOverviewPage }),
  ),
);
const BillingAccountPage = lazy(() =>
  import("@/features/platform/billing/billing-account-page").then((module) => ({
    default: module.BillingAccountPage,
  })),
);
const LedgerPage = lazy(() =>
  import("@/features/platform/billing/ledger-page").then((module) => ({
    default: module.LedgerPage,
  })),
);
const InvoiceDirectoryPage = lazy(() =>
  import("@/features/platform/billing/invoice-directory-page").then(
    (module) => ({ default: module.InvoiceDirectoryPage }),
  ),
);
const InvoiceDetailPage = lazy(() =>
  import("@/features/platform/billing/invoice-detail-page").then((module) => ({
    default: module.InvoiceDetailPage,
  })),
);
const SupportDirectoryPage = lazy(() =>
  import("@/features/platform/support/support-directory-page").then(
    (module) => ({ default: module.SupportDirectoryPage }),
  ),
);
const TicketDetailPage = lazy(() =>
  import("@/features/platform/support/ticket-detail-page").then((module) => ({
    default: module.TicketDetailPage,
  })),
);
const AuditDirectoryPage = lazy(() =>
  import("@/features/platform/audit-logs/audit-directory-page").then(
    (module) => ({ default: module.AuditDirectoryPage }),
  ),
);
const AuditDetailPage = lazy(() =>
  import("@/features/platform/audit-logs/audit-detail-page").then((module) => ({
    default: module.AuditDetailPage,
  })),
);
const PlatformSettingsPage = lazy(() =>
  import("@/features/platform/settings/platform-settings-page").then(
    (module) => ({ default: module.PlatformSettingsPage }),
  ),
);
const ShopAdminHomePage = lazy(() =>
  import("@/features/shop-admin/shop-admin-home-page").then((module) => ({
    default: module.ShopAdminHomePage,
  })),
);
const ProductDirectoryPage = lazy(() =>
  import("@/features/shop-admin/products/product-directory-page").then(
    (module) => ({ default: module.ProductDirectoryPage }),
  ),
);
const ProductFormPage = lazy(() =>
  import("@/features/shop-admin/products/product-form-page").then((module) => ({
    default: module.ProductFormPage,
  })),
);
const ProductDetailPage = lazy(() =>
  import("@/features/shop-admin/products/product-detail-page").then(
    (module) => ({ default: module.ProductDetailPage }),
  ),
);
const CategoryDirectoryPage = lazy(() =>
  import("@/features/shop-admin/categories/category-directory-page").then(
    (module) => ({ default: module.CategoryDirectoryPage }),
  ),
);
const CategoryFormPage = lazy(() =>
  import("@/features/shop-admin/categories/category-form-page").then(
    (module) => ({ default: module.CategoryFormPage }),
  ),
);
const InventoryPage = lazy(() =>
  import("@/features/shop-admin/inventory/inventory-page").then((module) => ({
    default: module.InventoryPage,
  })),
);
const OrderDirectoryPage = lazy(() =>
  import("@/features/shop-admin/orders/order-directory-page").then(
    (module) => ({ default: module.OrderDirectoryPage }),
  ),
);
const OrderDetailPage = lazy(() =>
  import("@/features/shop-admin/orders/order-detail-page").then((module) => ({
    default: module.OrderDetailPage,
  })),
);
const CustomerDirectoryPage = lazy(() =>
  import("@/features/shop-admin/customers/customer-directory-page").then(
    (module) => ({ default: module.CustomerDirectoryPage }),
  ),
);
const CustomerDetailPage = lazy(() =>
  import("@/features/shop-admin/customers/customer-detail-page").then(
    (module) => ({ default: module.CustomerDetailPage }),
  ),
);
const PaymentDirectoryPage = lazy(() =>
  import("@/features/shop-admin/payments/payment-directory-page").then(
    (module) => ({ default: module.PaymentDirectoryPage }),
  ),
);
const PaymentReviewPage = lazy(() =>
  import("@/features/shop-admin/payments/payment-review-page").then(
    (module) => ({ default: module.PaymentReviewPage }),
  ),
);
const ShipmentDirectoryPage = lazy(() =>
  import("@/features/shop-admin/shipments/shipment-directory-page").then(
    (module) => ({ default: module.ShipmentDirectoryPage }),
  ),
);
const ShipmentDetailPage = lazy(() =>
  import("@/features/shop-admin/shipments/shipment-detail-page").then(
    (module) => ({ default: module.ShipmentDetailPage }),
  ),
);
const ShipmentCreatePage = lazy(() =>
  import("@/features/shop-admin/shipments/shipment-create-page").then(
    (module) => ({ default: module.ShipmentCreatePage }),
  ),
);
const ReturnDirectoryPage = lazy(() =>
  import("@/features/shop-admin/returns/return-directory-page").then(
    (module) => ({ default: module.ReturnDirectoryPage }),
  ),
);
const ReturnDetailPage = lazy(() =>
  import("@/features/shop-admin/returns/return-detail-page").then((module) => ({
    default: module.ReturnDetailPage,
  })),
);
const ShopSettingsPage = lazy(() =>
  import("@/features/shop-admin/settings/shop-settings-page").then(
    (module) => ({ default: module.ShopSettingsPage }),
  ),
);
const TeamDirectoryPage = lazy(() =>
  import("@/features/shop-admin/team/team-directory-page").then((module) => ({
    default: module.TeamDirectoryPage,
  })),
);
const SubscriptionOverviewPage = lazy(() =>
  import("@/features/shop-admin/subscription/subscription-overview-page").then(
    (module) => ({ default: module.SubscriptionOverviewPage }),
  ),
);
const ShopBillingPage = lazy(() =>
  import("@/features/shop-admin/billing/shop-billing-page").then((module) => ({
    default: module.ShopBillingPage,
  })),
);
const TenantSupportDirectoryPage = lazy(() =>
  import("@/features/shop-admin/support/support-directory-page").then(
    (module) => ({ default: module.SupportDirectoryPage }),
  ),
);
const TenantSupportDetailPage = lazy(() =>
  import("@/features/shop-admin/support/support-detail-page").then(
    (module) => ({ default: module.SupportDetailPage }),
  ),
);
const StorefrontHomePage = lazy(() =>
  import("@/features/storefront/storefront-home-page").then((module) => ({
    default: module.StorefrontHomePage,
  })),
);
const CustomerAccountPage = lazy(() =>
  import("@/features/storefront/customer-account-page").then((module) => ({
    default: module.CustomerAccountPage,
  })),
);
const CatalogPage = lazy(() => import("@/features/storefront/storefront-pages").then((module) => ({ default: module.CatalogPage })));
const StorefrontProductDetailPage = lazy(() => import("@/features/storefront/storefront-pages").then((module) => ({ default: module.ProductDetailPage })));
const CartPage = lazy(() => import("@/features/storefront/storefront-pages").then((module) => ({ default: module.CartPage })));
const CheckoutPage = lazy(() => import("@/features/storefront/checkout-page").then((module) => ({ default: module.CheckoutPage })));
const CustomerOrderListPage = lazy(() => import("@/features/storefront/storefront-pages").then((module) => ({ default: module.OrderListPage })));
const CustomerOrderDetailPage = lazy(() => import("@/features/storefront/customer-order-detail-page").then((module) => ({ default: module.CustomerOrderDetailPage })));
const CustomerReturnListPage = lazy(() => import("@/features/storefront/return-list-page").then((module) => ({ default: module.ReturnListPage })));
const CustomerReturnCreatePage = lazy(() => import("@/features/storefront/storefront-pages").then((module) => ({ default: module.ReturnCreatePage })));
const CustomerReturnDetailPage = lazy(() => import("@/features/storefront/return-detail-page").then((module) => ({ default: module.ReturnDetailPage })));
const AccountSettingsPage = lazy(() => import("@/features/storefront/account-settings-page").then((module) => ({ default: module.AccountSettingsPage })));
const PaymentExperiencePage = lazy(() => import("@/features/storefront/payment-experience-page").then((module) => ({ default: module.PaymentExperiencePage })));
const AccessDeniedPage = lazy(() =>
  import("@/features/shared/access-denied-page").then((module) => ({
    default: module.AccessDeniedPage,
  })),
);
const NotFoundPage = lazy(() =>
  import("@/features/shared/not-found-page").then((module) => ({
    default: module.NotFoundPage,
  })),
);

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <main className="flex min-h-screen items-center justify-center">
            <Spinner label="Loading application" />
          </main>
        }
      >
        <Routes>
          <Route path="/access-denied" element={<AccessDeniedPage />} />

          <Route element={<HostGuard mode="platform" />}>
            <Route element={<AuthLayout />}>
              <Route
                path="/platform/login"
                element={<LoginPage domain="platform" />}
              />
            </Route>
            <Route
              element={
                <ProtectedRoute
                  domain="platform"
                  roles={["super_admin"]}
                  loginPath="/platform/login"
                />
              }
            >
              <Route path="/platform" element={<PlatformLayout />}>
                <Route index element={<PlatformHomePage />} />
                <Route path="shops" element={<ShopDirectoryPage />} />
                <Route path="shops/new" element={<CreateShopPage />} />
                <Route path="shops/:shopId" element={<ShopDetailPage />} />
                <Route
                  path="subscription-plans"
                  element={<PlanDirectoryPage />}
                />
                <Route
                  path="subscription-plans/new"
                  element={<PlanFormPage />}
                />
                <Route
                  path="subscription-plans/:planId"
                  element={<PlanDetailPage />}
                />
                <Route
                  path="subscription-plans/:planId/edit"
                  element={<PlanFormPage />}
                />
                <Route
                  path="subscriptions"
                  element={<SubscriptionDirectoryPage />}
                />
                <Route
                  path="subscriptions/new"
                  element={<AssignSubscriptionPage />}
                />
                <Route
                  path="subscriptions/:subscriptionId"
                  element={<SubscriptionDetailPage />}
                />
                <Route path="billing" element={<BillingOverviewPage />} />
                <Route path="billing/ledger" element={<LedgerPage />} />
                <Route
                  path="billing/shops/:shopId"
                  element={<BillingAccountPage />}
                />
                <Route path="invoices" element={<InvoiceDirectoryPage />} />
                <Route
                  path="invoices/:invoiceId"
                  element={<InvoiceDetailPage />}
                />
                <Route path="support" element={<SupportDirectoryPage />} />
                <Route
                  path="support/:ticketId"
                  element={<TicketDetailPage />}
                />
                <Route path="audit-logs" element={<AuditDirectoryPage />} />
                <Route
                  path="audit-logs/:eventId"
                  element={<AuditDetailPage />}
                />
                <Route path="settings" element={<PlatformSettingsPage />} />
              </Route>
            </Route>
          </Route>

          <Route path="/" element={<RootDispatcher />}>
            <Route element={<HostGuard mode="tenant" />}>
              <Route element={<AuthLayout />}>
                <Route path="login" element={<LoginPage domain="customer" />} />
                <Route path="register" element={<CustomerRegistrationPage />} />
                <Route
                  path="admin/login"
                  element={<LoginPage domain="shop_member" />}
                />
              </Route>
              <Route element={<StorefrontLayout />}>
                <Route index element={<StorefrontHomePage />} />
                <Route path="products" element={<CatalogPage />} />
                <Route path="products/:slug" element={<StorefrontProductDetailPage />} />
                <Route
                  element={
                    <ProtectedRoute
                      domain="customer"
                      roles={["customer"]}
                      loginPath="/login"
                    />
                  }
                >
                  <Route path="account" element={<CustomerAccountLayout />}>
                    <Route index element={<CustomerAccountPage />} />
                    <Route path="settings" element={<AccountSettingsPage />} />
                    <Route path="cart" element={<CartPage />} />
                    <Route path="checkout" element={<CheckoutPage />} />
                    <Route path="orders" element={<CustomerOrderListPage />} />
                    <Route path="orders/:id" element={<CustomerOrderDetailPage />} />
                    <Route path="returns" element={<CustomerReturnListPage />} />
                    <Route path="returns/new" element={<CustomerReturnCreatePage />} />
                    <Route path="returns/:id" element={<CustomerReturnDetailPage />} />
                    <Route path="payments/:attemptId" element={<PaymentExperiencePage />} />
                  </Route>
                </Route>
              </Route>
              <Route
                element={
                  <ProtectedRoute
                    domain="shop_member"
                    roles={["shop_owner", "shop_admin"]}
                    loginPath="/admin/login"
                  />
                }
              >
                <Route path="admin" element={<ShopAdminLayout />}>
                  <Route index element={<ShopAdminHomePage />} />
                  <Route path="products" element={<ProductDirectoryPage />} />
                  <Route path="products/new" element={<ProductFormPage />} />
                  <Route path="products/:id" element={<ProductDetailPage />} />
                  <Route
                    path="products/:id/edit"
                    element={<ProductFormPage />}
                  />
                  <Route
                    path="categories"
                    element={<CategoryDirectoryPage />}
                  />
                  <Route path="categories/new" element={<CategoryFormPage />} />
                  <Route
                    path="categories/:id/edit"
                    element={<CategoryFormPage />}
                  />
                  <Route path="inventory" element={<InventoryPage />} />
                  <Route path="orders" element={<OrderDirectoryPage />} />
                  <Route path="orders/:id" element={<OrderDetailPage />} />
                  <Route path="customers" element={<CustomerDirectoryPage />} />
                  <Route
                    path="customers/:id"
                    element={<CustomerDetailPage />}
                  />
                  <Route path="payments" element={<PaymentDirectoryPage />} />
                  <Route
                    path="payments/review"
                    element={<PaymentReviewPage />}
                  />
                  <Route path="shipments" element={<ShipmentDirectoryPage />} />
                  <Route
                    path="shipments/new"
                    element={<ShipmentCreatePage />}
                  />
                  <Route
                    path="shipments/:id"
                    element={<ShipmentDetailPage />}
                  />
                  <Route path="returns" element={<ReturnDirectoryPage />} />
                  <Route path="returns/:id" element={<ReturnDetailPage />} />
                  <Route path="settings" element={<ShopSettingsPage />} />
                  <Route path="team" element={<TeamDirectoryPage />} />
                  <Route
                    path="subscription"
                    element={<SubscriptionOverviewPage />}
                  />
                  <Route path="billing" element={<ShopBillingPage />} />
                  <Route
                    path="support"
                    element={<TenantSupportDirectoryPage />}
                  />
                  <Route
                    path="support/:id"
                    element={<TenantSupportDetailPage />}
                  />
                </Route>
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
