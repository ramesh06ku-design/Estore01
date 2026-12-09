
import {
  LogOut,
  Package,
  RotateCcw,
  ShoppingBag,
  UserRound,
  LayoutDashboard,
  Settings,
} from 'lucide-react';

import {
  Link,
  NavLink,
  Outlet,
  useNavigate,
} from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/services/auth/auth-provider';

export function CustomerAccountLayout() {
  const { sessions, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const principal = sessions.customer?.principal;

  async function signOut() {
    await logout('customer');
    notify('Signed out successfully');
    void navigate('/', { replace: true });
  }

  const navClass = ({
    isActive,
  }: {
    isActive: boolean;
  }) =>
    `sf-account-nav-link ${
      isActive ? 'is-active' : ''
    }`;

  return (
    <div className="sf-account-shell">

      {/* Breadcrumb */}

      <nav
        className="sf-account-breadcrumb"
        aria-label="Breadcrumb"
      >
        <Link to="/">Home</Link>
        <span>/</span>
        <span>My account</span>
      </nav>

      {/* Account heading */}

      <header className="sf-account-heading">
        <div>
          <p className="sf-eyebrow">
            YOUR PERSONAL SPACE
          </p>

          <h1>My account</h1>

          <p className="sf-account-welcome">
            Welcome back, {principal?.displayName}
          </p>
        </div>

        <div className="sf-account-identity">
          <span className="sf-account-avatar">
            <UserRound className="size-5" />
          </span>

          <div className="min-w-0">
            <p className="truncate font-semibold">
              {principal?.displayName}
            </p>

            <p className="truncate text-xs text-slate-500">
              {principal?.email}
            </p>
          </div>
        </div>
      </header>

      {/* Horizontal account navigation */}

      <div className="sf-account-navigation">

        <nav
          className="sf-account-tabs"
          aria-label="Account navigation"
        >
          <NavLink
            to="/account"
            end
            className={navClass}
          >
            <LayoutDashboard className="size-4" />
            Overview
          </NavLink>

          <NavLink
            to="/account/orders"
            className={navClass}
          >
            <Package className="size-4" />
            Orders
          </NavLink>

          <NavLink
            to="/account/returns"
            className={navClass}
          >
            <RotateCcw className="size-4" />
            Returns
          </NavLink>

          <NavLink
            to="/account/settings"
            className={navClass}
          >
            <Settings className="size-4" />
            Profile & addresses
          </NavLink>

          <NavLink
            to="/account/cart"
            className={navClass}
          >
            <ShoppingBag className="size-4" />
            Cart
          </NavLink>
        </nav>

        <Button
          variant="ghost"
          className="sf-account-signout"
          onClick={() => void signOut()}
        >
          <LogOut className="size-4" />
          Sign out
        </Button>

      </div>

      {/* Dynamic account page content */}

      <div className="sf-account-content">
        <Outlet />
      </div>

    </div>
  );
}
