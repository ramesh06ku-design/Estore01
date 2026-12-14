/* eslint-disable @typescript-eslint/no-base-to-string -- FormData values are narrowed at the URL boundary */
import {
  Menu,
  Search,
  ShoppingBag,
  UserRound,
  X,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useEffect, useRef, useState } from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useNavigate,
  useLocation,
} from "react-router-dom";

import {
  CustomerAuthModal,
} from "@/features/auth/customer-auth-modal";

import {
  safeCustomerPath,
} from "@/features/auth/customer-auth-entry";
import { ErrorState } from '@/components/feedback/error-state';
import { Skeleton } from '@/components/feedback/skeleton';
import { useCart, useCategories } from '@/features/storefront/storefront-data';
import { usePublicShop } from '@/features/storefront/use-shop';
import { useAuth } from '@/services/auth/auth-provider';

function StoreBrand({ name, logoUrl }: { name?: string; logoUrl?: string }) {
  return <Link to="/" className="sf-brand" aria-label={`${name ?? 'Store'} home`}>
    {logoUrl ? <img src={logoUrl} alt="" /> : null}<span>{name ?? <Skeleton className="h-6 w-28" />}</span>
  </Link>;
}

function MenuLinks({
  categories,
  close,
}: {
  categories: Array<{
    _id: string;
    name: string;
  }>;
  close?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !dropdownRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);

        dropdownRef.current
          ?.querySelector("button")
          ?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutside
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutside
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [open]);

  function closeMenu() {
    setOpen(false);
    close?.();
  }

  return (
    <>
      <NavLink
        to="/"
        end
        onClick={closeMenu}
        className="sf-nav-link"
      >
        Home
      </NavLink>

      <NavLink
        to="/products"
        end
        onClick={closeMenu}
        className="sf-nav-link"
      >
        All products
      </NavLink>

      {categories.length > 0 && (
        <div
          ref={dropdownRef}
          className="sf-category-dropdown"
        >
          <button
            type="button"
            className="sf-nav-link sf-category-trigger"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            Categories

            <ChevronDown
              className={`size-4 transition-transform ${
                open ? "rotate-180" : ""
              }`}
            />
          </button>

          {open && (
            <div className="sf-category-dropdown-panel">
              <p className="sf-category-dropdown-heading">
                Shop by category
              </p>

              <div className="sf-category-dropdown-list">
                {categories.map((category) => (
                  <Link
                    key={category._id}
                    to={`/products?categoryId=${category._id}`}
                    onClick={closeMenu}
                    className="sf-category-dropdown-item"
                  >
                    <span>{category.name}</span>

                    <ChevronRight className="size-4 shrink-0" />
                  </Link>
                ))}
              </div>

              <Link
                to="/products"
                onClick={closeMenu}
                className="sf-category-dropdown-all"
              >
                View all products

                <ChevronRight className="size-4" />
              </Link>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function PolicyLinks({ policies }: { policies?: Record<string,string|undefined> }) {
  const available=Object.entries(policies??{}).filter((entry):entry is [string,string]=>Boolean(entry[1]?.trim()));
  if(!available.length)return null;
  return <div><p className="sf-footer-title">Policies</p><div className="sf-footer-links">{available.map(([key,value])=><a key={key} href={`data:text/plain;charset=utf-8,${encodeURIComponent(value)}`} target="_blank" rel="noreferrer">{key[0]?.toUpperCase()}{key.slice(1)}</a>)}</div></div>;
}

export function StorefrontLayout(){
  const[menuOpen,setMenuOpen]=useState(false);const[searchOpen,setSearchOpen]=useState(false);const drawer=useRef<HTMLElement>(null);
  const shop=usePublicShop();const categories=useCategories();const cart=useCart();const{sessions}=useAuth();const navigate=useNavigate();
  const location = useLocation();

const authParams = new URLSearchParams(location.search);

const authMode =
  authParams.get("auth") === "register"
    ? "register"
    : authParams.get("auth") === "login"
      ? "login"
      : null;

function authLink(destination: string) {
  const params = new URLSearchParams(location.search);

  params.set("auth", "login");
  params.set("authNext", destination);

  return location.pathname + "?" + params.toString();
}

function closeAuth() {
  const params = new URLSearchParams(location.search);

  params.delete("auth");
  params.delete("authNext");

  const search = params.toString();

  void navigate(
    location.pathname +
      (search ? "?" + search : "") +
      location.hash,
    { replace: true }
  );
}

function changeAuthMode(mode: "login" | "register") {
  const params = new URLSearchParams(location.search);

  params.set("auth", mode);

  void navigate(
    location.pathname + "?" + params.toString(),
    { replace: true }
  );
}

function finishAuth() {
  const destination = safeCustomerPath(
    authParams.get("authNext"),
    location.pathname
  );

  void navigate(destination, { replace: true });
}
  const count=cart.data?.lines.reduce((total,line)=>total+line.quantity,0)??0;const categoryItems=categories.data?.items??[];const data=shop.data;
  useEffect(()=>{if(!menuOpen)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';drawer.current?.querySelector<HTMLElement>('button,a')?.focus();const key=(event:KeyboardEvent)=>{if(event.key==='Escape')setMenuOpen(false);if(event.key==='Tab'&&drawer.current){const focusable=[...drawer.current.querySelectorAll<HTMLElement>('button,a')];const start=focusable[0],end=focusable.at(-1);if(event.shiftKey&&document.activeElement===start){event.preventDefault();end?.focus()}else if(!event.shiftKey&&document.activeElement===end){event.preventDefault();start?.focus()}}};document.addEventListener('keydown',key);return()=>{document.body.style.overflow=previous;document.removeEventListener('keydown',key)}},[menuOpen]);
  if(shop.isError)return <main className="sf-container sf-section"><ErrorState title="Store unavailable" message={shop.error.message} onRetry={()=>void shop.refetch()}/></main>;
  const accountPath = sessions.customer
  ? "/account"
  : authLink("/account");

const cartPath = sessions.customer
  ? "/account/cart"
  : authLink("/account/cart");
  const contactEmail=data?.shop.supportEmail??data?.shop.contactEmail;const contactPhone=data?.shop.supportPhone??data?.shop.contactPhone;
  return <div className="storefront">
    <header className="sf-header">
      <div className="sf-container sf-header-row">
        <button type="button" className="sf-icon-button sf-menu-action" onClick={()=>setMenuOpen(true)} aria-label="Open navigation" aria-expanded={menuOpen}><Menu className="sf-icon"/></button>
        <StoreBrand name={data?.shop.name} logoUrl={data?.media?.logo?.deliveryUrl}/>
        <nav className="sf-nav sf-desktop-nav" aria-label="Primary navigation"><MenuLinks categories={categoryItems}/></nav>
        <div className="sf-actions">
          <button type="button" onClick={()=>setSearchOpen(value=>!value)} className="sf-icon-button" aria-label="Search products" aria-expanded={searchOpen}><Search className="sf-icon"/></button>
          <Link to={accountPath} className="sf-icon-button sf-account-action" aria-label={sessions.customer?'Customer account':'Sign in'}><UserRound className="sf-icon"/></Link>
          <Link to={cartPath} className="sf-icon-button sf-cart-link" aria-label={`Shopping cart, ${count} ${count===1?'item':'items'}`}><ShoppingBag className="sf-icon"/>{count>0?<span className="sf-cart-count">{count>99?'99+':count}</span>:null}</Link>
        </div>
      </div>
      {searchOpen?<div className="sf-search"><form className="sf-container" role="search" onSubmit={event=>{event.preventDefault();const query=new FormData(event.currentTarget).get('q')?.toString().trim();void navigate(query?`/products?search=${encodeURIComponent(query)}`:'/products')}}><label className="sr-only" htmlFor="store-search">Search this store</label><input id="store-search" autoFocus name="q" className="sf-input" placeholder="Search products"/><button className="sf-button sf-button-primary">Search</button></form></div>:null}
      
    </header>
    {menuOpen?<><button className="sf-drawer-backdrop" onClick={()=>setMenuOpen(false)} aria-label="Close navigation"/><nav ref={drawer} className="sf-drawer" aria-label="Mobile navigation" aria-modal="true"><div className="sf-drawer-head"><StoreBrand name={data?.shop.name} logoUrl={data?.media?.logo?.deliveryUrl}/><button type="button" className="sf-icon-button" onClick={()=>setMenuOpen(false)} aria-label="Close navigation"><X className="sf-icon"/></button></div><div className="sf-drawer-nav"><MenuLinks categories={categoryItems} close={()=>setMenuOpen(false)}/></div><div className="sf-drawer-actions"><Link className="sf-button sf-button-secondary" to={accountPath}><UserRound className="sf-icon"/>Account</Link><Link className="sf-button sf-button-primary" to={cartPath}><ShoppingBag className="sf-icon"/>Cart {count?`(${count})`:''}</Link></div></nav></>:null}
    <main id="main-content">
  <Outlet />
</main>

{authMode && !sessions.customer && (
  <CustomerAuthModal
    mode={authMode}
    shopName={data?.shop.name ?? "Store"}
    logoUrl={data?.media?.logo?.deliveryUrl}
    onClose={closeAuth}
    onModeChange={changeAuthMode}
    onSuccess={finishAuth}
  />
)}
    <footer className="sf-footer"><div className="sf-container sf-footer-grid">
      <div className="sf-footer-brand"><StoreBrand name={data?.shop.name} logoUrl={data?.media?.logo?.deliveryUrl}/>{data?.shop.description?<p className="mt-4 text-sm leading-6 text-white/70">{data.shop.description}</p>:null}</div>
      <div><p className="sf-footer-title">Shop</p><div className="sf-footer-links"><Link to="/products">All products</Link>{categoryItems.slice(0,6).map(category=><Link key={category._id} to={`/products?categoryId=${category._id}`}>{category.name}</Link>)}</div></div>
      <div><p className="sf-footer-title">Customer care</p><div className="sf-footer-links"><Link to={accountPath}>My account</Link><Link to={
        sessions.customer
  ? "/account/orders"
  : authLink("/account/orders")}>Orders</Link><Link to={sessions.customer
  ? "/account/returns"
  : authLink("/account/returns")}>Returns</Link>{contactEmail?<a href={`mailto:${contactEmail}`}>{contactEmail}</a>:null}{contactPhone?<a href={`tel:${contactPhone}`}>{contactPhone}</a>:null}</div></div>
      <PolicyLinks policies={data?.shop.policies}/>
    </div><div className="sf-footer-bottom"><div className="sf-container">© {new Date().getFullYear()} {data?.shop.name??'Store'}. All rights reserved.</div></div></footer>
  </div>;
}
