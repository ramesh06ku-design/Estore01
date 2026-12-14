import { Navigate, useLocation } from "react-router-dom";
import type { CustomerAuthMode } from "./customer-auth-modal";

export function safeCustomerPath(
  value: string | null | undefined,
  fallback = "/"
): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return fallback;
  }

  try {
    const url = new URL(value, window.location.origin);

    if (url.origin !== window.location.origin) {
      return fallback;
    }

    const allowed =
      url.pathname === "/" ||
      url.pathname === "/products" ||
      url.pathname.startsWith("/products/") ||
      url.pathname === "/account" ||
      url.pathname.startsWith("/account/");

    if (!allowed) {
      return fallback;
    }

    url.searchParams.delete("auth");
    url.searchParams.delete("authNext");

    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

export function CustomerAuthEntry({
  mode,
}: {
  mode: CustomerAuthMode;
}) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);

  const state = location.state as {
    from?: string;
  } | null;

  const destination = safeCustomerPath(
    params.get("returnTo") ?? state?.from,
    "/account"
  );

  const url = new URL("/", window.location.origin);

  url.searchParams.set("auth", mode);
  url.searchParams.set("authNext", destination);

  return (
    <Navigate
      to={url.pathname + url.search}
      replace
    />
  );
}