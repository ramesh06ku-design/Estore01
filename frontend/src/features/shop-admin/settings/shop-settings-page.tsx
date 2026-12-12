import { useState } from "react";
import { Alert } from "@/components/feedback/alert";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  usePaymentSettings,
  useReturnSettings,
  useSettingsActions,
  useShippingSettings,
  useShopSettings,
} from "./hooks";
import type {
  PaymentSettings,
  ReturnSettings,
  ShippingSettings,
  ShopSettingsResponse,
} from "./types";
const split = (value: string) =>
  value
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
const optionalMoney = (value: string) =>
  value.trim() ? Number(value) : undefined;
export function ShopSettingsPage() {
  const shop = useShopSettings();
  const payment = usePaymentSettings();
  const shipping = useShippingSettings();
  const returns = useReturnSettings();
  const actions = useSettingsActions();
  if (
    shop.isLoading ||
    payment.isLoading ||
    shipping.isLoading ||
    returns.isLoading
  )
    return <Skeleton className="h-[40rem]" />;
  const error = shop.error ?? payment.error ?? shipping.error ?? returns.error;
  if (error || !shop.data || !payment.data || !shipping.data || !returns.data)
    return (
      <ErrorState
        title="Settings unavailable"
        message={error?.message ?? "Settings were not returned"}
        onRetry={() =>
          void Promise.all([
            shop.refetch(),
            payment.refetch(),
            shipping.refetch(),
            returns.refetch(),
          ])
        }
      />
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Store settings"
        description="Business identity, supported branding, checkout, payment, shipping and return policies."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Store settings" },
        ]}
      />
      <Alert>
        Only persisted backend-supported controls are shown. Storefront colours
        and social links are not currently part of the settings contract.
      </Alert>
      <BusinessForm
        key={shop.data.shop.updatedAt ?? shop.data.shop._id}
        value={shop.data}
        save={(input) => actions.shop.mutateAsync(input)}
        loading={actions.shop.isPending}
      />
      <PaymentForm
        value={payment.data}
        save={(input) => actions.payment.mutateAsync(input)}
        loading={actions.payment.isPending}
      />
      <ShippingForm
        value={shipping.data}
        save={(input) => actions.shipping.mutateAsync(input)}
        loading={actions.shipping.isPending}
      />
      <ReturnForm
        value={returns.data}
        save={(input) => actions.returns.mutateAsync(input)}
        loading={actions.returns.isPending}
      />
    </div>
  );
}
function BusinessForm({
  value,
  save,
  loading,
}: {
  value: ShopSettingsResponse;
  save: (input: Record<string, unknown>) => Promise<unknown>;
  loading: boolean;
}) {
  const s = value.shop;
  const [name, setName] = useState(s.name);
  const [description, setDescription] = useState(s.description ?? "");
  const [contactEmail, setContactEmail] = useState(s.contactEmail ?? "");
  const [contactPhone, setContactPhone] = useState(s.contactPhone ?? "");
  const [line1, setLine1] = useState(s.businessAddress?.line1 ?? "");
  const [city, setCity] = useState(s.businessAddress?.city ?? "");
  const [state, setState] = useState(s.businessAddress?.state ?? "");
  const [postalCode, setPostalCode] = useState(
    s.businessAddress?.postalCode ?? "",
  );
  const [logoMediaId, setLogo] = useState(s.logoMediaId ?? "");
  const [bannerMediaId, setBanner] = useState(s.bannerMediaId ?? "");
  const [visible, setVisible] = useState(s.storefrontVisible ?? true);
  const [maintenance, setMaintenance] = useState(s.maintenanceMode ?? false);
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    s.maintenanceMessage ?? "",
  );
  const [notes, setNotes] = useState(
    s.checkoutPreferences?.orderNotesEnabled ?? true,
  );
  const [supportMessage, setSupportMessage] = useState(
    s.checkoutPreferences?.customerSupportMessage ?? "",
  );
  const [message, setMessage] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await save({
        name,
        description,
        contactEmail,
        contactPhone,
        businessAddress: { line1, city, state, postalCode, countryCode: "IN" },
        logoMediaId: logoMediaId || null,
        bannerMediaId: bannerMediaId || null,
        storefrontVisible: visible,
        maintenanceMode: maintenance,
        maintenanceMessage,
        checkoutPreferences: {
          orderNotesEnabled: notes,
          customerSupportMessage: supportMessage,
        },
      });
      setMessage("Business and storefront settings saved.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed");
    }
  }
  return (
    <Card className="p-5">
      <h2 className="font-bold">Business and storefront</h2>
      <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
        {message && (
          <Alert variant={message.includes("saved") ? "success" : "error"}>
            {message}
          </Alert>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          <Input
            required
            minLength={2}
            aria-label="Shop name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Shop name"
          />
          <Input
            type="email"
            aria-label="Contact email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="Contact email"
          />
          <Input
            aria-label="Contact phone"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="Contact phone"
          />
          <Input
            required
            aria-label="Business address"
            value={line1}
            onChange={(e) => setLine1(e.target.value)}
            placeholder="Business address"
          />
          <Input
            required
            aria-label="Business city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City"
          />
          <Input
            required
            aria-label="Business state"
            value={state}
            onChange={(e) => setState(e.target.value)}
            placeholder="State"
          />
          <Input
            required
            pattern="[1-9][0-9]{5}"
            aria-label="Business postal code"
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
            placeholder="Postal code"
          />
          <div />
        </div>
        <textarea
          aria-label="Shop description"
          className="min-h-24 w-full rounded-lg border p-3 text-sm"
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Business description"
        />
        <div className="grid gap-3 md:grid-cols-2">
          <Input
            aria-label="Logo media ID"
            pattern="[a-fA-F0-9]{24}"
            value={logoMediaId}
            onChange={(e) => setLogo(e.target.value)}
            placeholder="Existing ready logo media ID"
          />
          <Input
            aria-label="Banner media ID"
            pattern="[a-fA-F0-9]{24}"
            value={bannerMediaId}
            onChange={(e) => setBanner(e.target.value)}
            placeholder="Existing ready banner media ID"
          />
        </div>
        <div className="overflow-hidden rounded-xl border bg-slate-50">
          <div
            className="h-32 bg-cover bg-center"
            style={
              value.media.banner?.deliveryUrl
                ? { backgroundImage: `url(${value.media.banner.deliveryUrl})` }
                : {}
            }
          />
          <div className="flex items-center gap-4 p-4">
            {value.media.logo?.deliveryUrl ? (
              <img
                alt="Current shop logo"
                className="size-16 rounded-xl object-cover"
                src={value.media.logo.deliveryUrl}
              />
            ) : (
              <div className="grid size-16 place-items-center rounded-xl bg-brand-100 font-bold text-brand-800">
                {name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <p className="font-bold">{name}</p>
              <p className="text-sm text-slate-500">
                {description || "Your storefront description preview"}
              </p>
            </div>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
            />
            Storefront visible
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={maintenance}
              onChange={(e) => setMaintenance(e.target.checked)}
            />
            Maintenance mode
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={notes}
              onChange={(e) => setNotes(e.target.checked)}
            />
            Allow checkout notes
          </label>
        </div>
        <Input
          aria-label="Maintenance message"
          value={maintenanceMessage}
          onChange={(e) => setMaintenanceMessage(e.target.value)}
          placeholder="Maintenance message"
        />
        <Input
          aria-label="Checkout support message"
          value={supportMessage}
          onChange={(e) => setSupportMessage(e.target.value)}
          placeholder="Checkout support message"
        />
        <Button type="submit" loading={loading}>
          Save business settings
        </Button>
      </form>
    </Card>
  );
}
function PaymentForm({
  value,
  save,
  loading,
}: {
  value: PaymentSettings;
  save: (input: Partial<PaymentSettings>) => Promise<unknown>;
  loading: boolean;
}) {
  const [state, setState] = useState(value);
  const [message, setMessage] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await save({
  directUpiEnabled: state.directUpiEnabled,
  directUpiId: state.directUpiId,
  directUpiPayeeName: state.directUpiPayeeName,
  cashfreeUpiEnabled: state.cashfreeUpiEnabled,
  razorpayEnabled: state.razorpayEnabled,
});
      setMessage(
        "Payment methods saved. Provider availability remains platform-controlled.",
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed");
    }
  }
  return (
    <Card className="p-5">
      <h2 className="font-bold">Payment methods</h2>
      <p className="mt-1 text-sm text-slate-500">
        No provider credentials or secrets are returned to this form.
      </p>
      <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
        {message && (
          <Alert variant={message.includes("saved") ? "success" : "error"}>
            {message}
          </Alert>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={state.directUpiEnabled}
              onChange={(e) =>
                setState((v) => ({ ...v, directUpiEnabled: e.target.checked }))
              }
            />
            Direct UPI
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={state.cashfreeUpiEnabled}
              onChange={(e) =>
                setState((v) => ({
                  ...v,
                  cashfreeUpiEnabled: e.target.checked,
                }))
              }
            />
            Cashfree UPI
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={state.razorpayEnabled}
              onChange={(e) =>
                setState((v) => ({ ...v, razorpayEnabled: e.target.checked }))
              }
            />
            Razorpay
          </label>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Input
            aria-label="Direct UPI ID"
            required={state.directUpiEnabled}
            value={state.directUpiId ?? ""}
            onChange={(e) =>
              setState((v) => ({ ...v, directUpiId: e.target.value }))
            }
            placeholder="merchant@upi"
          />
          <Input
            aria-label="Direct UPI payee name"
            required={state.directUpiEnabled}
            value={state.directUpiPayeeName ?? ""}
            onChange={(e) =>
              setState((v) => ({ ...v, directUpiPayeeName: e.target.value }))
            }
            placeholder="Payee name"
          />
        </div>
        <Alert>
          Direct UPI evidence still requires manual bank verification. Customer
          payments and platform billing remain separate.
        </Alert>
        <Button type="submit" loading={loading}>
          Save payment methods
        </Button>
      </form>
    </Card>
  );
}
function ShippingForm({
  value,
  save,
  loading,
}: {
  value: ShippingSettings;
  save: (input: ShippingSettings) => Promise<unknown>;
  loading: boolean;
}) {
  const [state, setState] = useState(value);
  const [supported, setSupported] = useState(
    value.supportedPincodes.join(", "),
  );
  const [excluded, setExcluded] = useState(value.excludedPincodes.join(", "));
  const [free, setFree] = useState(
    value.freeShippingThresholdPaise?.toString() ?? "",
  );
  const [minimum, setMinimum] = useState(
    value.minimumOrderValuePaise?.toString() ?? "",
  );
  const [message, setMessage] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await save({
        ...state,
        supportedPincodes: split(supported),
        excludedPincodes: split(excluded),
        ...(optionalMoney(free) === undefined
          ? {}
          : { freeShippingThresholdPaise: optionalMoney(free) }),
        ...(optionalMoney(minimum) === undefined
          ? {}
          : { minimumOrderValuePaise: optionalMoney(minimum) }),
      });
      setMessage("Shipping settings saved.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed");
    }
  }
  return (
    <Card className="p-5">
      <h2 className="font-bold">Shipping and delivery</h2>
      <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
        {message && (
          <Alert variant={message.includes("saved") ? "success" : "error"}>
            {message}
          </Alert>
        )}
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={state.shippingEnabled}
            onChange={(e) =>
              setState((v) => ({ ...v, shippingEnabled: e.target.checked }))
            }
          />
          Shipping enabled
        </label>
        <div className="grid gap-3 md:grid-cols-2">
          <Input
            type="number"
            min="0"
            aria-label="Default shipping charge in paise"
            value={state.defaultShippingChargePaise}
            onChange={(e) =>
              setState((v) => ({
                ...v,
                defaultShippingChargePaise: Number(e.target.value),
              }))
            }
          />
          <Input
            type="number"
            min="0"
            aria-label="Free shipping threshold in paise"
            value={free}
            onChange={(e) => setFree(e.target.value)}
            placeholder="Free shipping threshold (paise)"
          />
          <Input
            type="number"
            min="0"
            aria-label="Minimum order value in paise"
            value={minimum}
            onChange={(e) => setMinimum(e.target.value)}
            placeholder="Minimum order value (paise)"
          />
          <Input
            aria-label="Supported pincodes"
            value={supported}
            onChange={(e) => setSupported(e.target.value)}
            placeholder="Supported pincodes, comma-separated"
          />
          <Input
            aria-label="Excluded pincodes"
            value={excluded}
            onChange={(e) => setExcluded(e.target.value)}
            placeholder="Excluded pincodes, comma-separated"
          />
        </div>
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={state.storePickup.enabled}
            onChange={(e) =>
              setState((v) => ({
                ...v,
                storePickup: { ...v.storePickup, enabled: e.target.checked },
              }))
            }
          />
          Store pickup enabled
        </label>
        <Button type="submit" loading={loading}>
          Save shipping settings
        </Button>
      </form>
    </Card>
  );
}
function ReturnForm({
  value,
  save,
  loading,
}: {
  value: ReturnSettings;
  save: (input: Partial<ReturnSettings>) => Promise<unknown>;
  loading: boolean;
}) {
  const [state, setState] = useState(value);
  const [message, setMessage] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
  await save(state);
  setMessage("Return and refund policy saved.");
} catch (err) {
  setMessage(err instanceof Error ? err.message : "Save failed");
}
  }
  return (
    <Card className="p-5">
      <h2 className="font-bold">Returns and refunds</h2>
      <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
        {message && (
          <Alert variant={message.includes("saved") ? "success" : "error"}>
            {message}
          </Alert>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={state.enabled}
              onChange={(e) =>
                setState((v) => ({ ...v, enabled: e.target.checked }))
              }
            />
            Returns enabled
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={state.requireApproval}
              onChange={(e) =>
                setState((v) => ({ ...v, requireApproval: e.target.checked }))
              }
            />
            Require approval
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={state.gatewayRefundsEnabled}
              onChange={(e) =>
                setState((v) => ({
                  ...v,
                  gatewayRefundsEnabled: e.target.checked,
                }))
              }
            />
            Gateway refunds enabled
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={state.reversePickupEnabled}
              onChange={(e) =>
                setState((v) => ({
                  ...v,
                  reversePickupEnabled: e.target.checked,
                }))
              }
            />
            Reverse pickup enabled
          </label>
        </div>
        <Input
          type="number"
          min="1"
          max="365"
          aria-label="Return window days"
          value={state.returnWindowDays}
          onChange={(e) =>
            setState((v) => ({
              ...v,
              returnWindowDays: Number(e.target.value),
            }))
          }
        />
        <textarea
          aria-label="Return policy"
          className="min-h-28 w-full rounded-lg border p-3 text-sm"
          maxLength={10000}
          value={state.policyText ?? ""}
          onChange={(e) =>
            setState((v) => ({ ...v, policyText: e.target.value }))
          }
        />
        <Button type="submit" loading={loading}>
          Save return policy
        </Button>
      </form>
    </Card>
  );
}
