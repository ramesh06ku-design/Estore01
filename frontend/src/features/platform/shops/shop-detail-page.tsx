import { AlertTriangle, ArrowLeft, CalendarDays, ExternalLink, LockKeyhole, Package, ReceiptIndianRupee, Store, UserRound, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState } from '@/components/feedback/error-state';
import { Skeleton } from '@/components/feedback/skeleton';
import { useToast } from '@/components/feedback/toast';
import { PageHeader } from '@/components/navigation/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatCount, formatIstDateTime, formatPaise, titleCase } from '@/features/platform/dashboard/format';
import { ApiError } from '@/services/api/client';
import { ActionDialog } from './action-dialog';
import { shopAdminUrl, storefrontUrl } from './format';
import { useMemberPasswordMutation, useMemberStatusMutation, useShopAudit, useShopDetail, useShopStatusMutation } from './hooks';
import { shopLifecycleActions, type ShopLifecycleAction } from './lifecycle';
import { ShopStatusBadge } from './shop-status-badge';
import type { ShopMember } from './types';
import { Eye, EyeOff, KeyRound } from 'lucide-react';

type ShopAction = null | ShopLifecycleAction;
type MemberAction = null | { member: ShopMember; target: 'active' | 'disabled' };

export function ShopDetailPage() {
  const { shopId = '' } = useParams();
  const detail = useShopDetail(shopId);
  const audit = useShopAudit(shopId);
  const shopMutation = useShopStatusMutation(shopId);
  const memberMutation = useMemberStatusMutation(shopId);
  const passwordMutation = useMemberPasswordMutation(shopId);

const [passwordMember, setPasswordMember] = useState<ShopMember | null>(null);
const [newPassword, setNewPassword] = useState('');
const [showPassword, setShowPassword] = useState(false);
  const { notify } = useToast();
  const [shopAction, setShopAction] = useState<ShopAction>(null);
  const [memberAction, setMemberAction] = useState<MemberAction>(null);

  if (detail.isLoading) return <div className="space-y-5"><Skeleton className="h-24" /><Skeleton className="h-72" /><Skeleton className="h-64" /></div>;
  if (detail.isError || !detail.data) return <ErrorState title="Shop unavailable" message={detail.error instanceof Error ? detail.error.message : 'Unable to load the shop'} onRetry={() => void detail.refetch()} />;
  const data = detail.data; const shop = data.shop;

  const actions = shopLifecycleActions(shop.status);

  async function applyShopStatus(reason?: string) {
    if (!shopAction) return;
    try { await shopMutation.mutateAsync({ status: shopAction.target, reason }); notify(`${shop.name} is now ${shopAction.target}`); setShopAction(null); }
    catch (error) { notify(error instanceof ApiError ? error.message : 'Unable to update shop status', 'error'); }
  }
  async function applyMemberPassword() {
  if (!passwordMember || passwordMutation.isPending) return;

  if (newPassword.length < 12 || newPassword.length > 128) {
    notify('Password must be 12-128 characters', 'error');
    return;
  }

  try {
    await passwordMutation.mutateAsync({
      memberId: passwordMember._id,
      password: newPassword,
    });

    passwordMutation.reset();
    setPasswordMember(null);
    setNewPassword('');
    setShowPassword(false);

    notify('Password changed successfully');
  } catch (error) {
    passwordMutation.reset();
    notify(
      error instanceof ApiError
        ? error.message
        : 'Unable to change password',
      'error'
    );
  }
}
  async function applyMemberStatus(reason?: string) {
    if (!memberAction || !reason) return;
    try { await memberMutation.mutateAsync({ memberId: memberAction.member._id, status: memberAction.target, reason }); notify(`${memberAction.member.displayName} is now ${memberAction.target}`); setMemberAction(null); }
    catch (error) { notify(error instanceof ApiError ? error.message : 'Unable to update administrator status', 'error'); }
  }

  return <div className="space-y-6">
    <PageHeader title={shop.name} description={`${shop.slug}.localhost · Registered ${formatIstDateTime(shop.createdAt)}`} breadcrumbs={[{ label: 'Platform', href: '/platform' }, { label: 'Shops', href: '/platform/shops' }, { label: shop.name }]} action={<div className="flex flex-wrap gap-2"><Link to="/platform/shops"><Button variant="secondary"><ArrowLeft className="size-4" />Back</Button></Link>{actions.map((action) => <Button key={action.target} variant={action.danger ? 'danger' : 'primary'} onClick={() => setShopAction(action)}>{action.label}</Button>)}</div>} />

    <Card className="p-5 shadow-sm sm:p-6"><div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start"><div className="flex items-start gap-4"><span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Store className="size-7" /></span><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-bold text-slate-950">{shop.name}</h2><ShopStatusBadge status={shop.status} /></div><p className="mt-1 text-sm text-slate-500">Plan: {data.plan?.name ?? titleCase(shop.planCode)} · {shop.currency} · {shop.timezone}</p>{shop.statusReason && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">Reason: {shop.statusReason}</p>}</div></div><div className="flex flex-wrap gap-2"><a href={storefrontUrl(shop.slug)} target="_blank" rel="noreferrer"><Button variant="secondary">Storefront <ExternalLink className="size-4" /></Button></a><a href={shopAdminUrl(shop.slug)} target="_blank" rel="noreferrer"><Button variant="secondary">Admin login <ExternalLink className="size-4" /></Button></a></div></div></Card>

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Shop overview"><Summary label="Customers" value={formatCount(data.counts.customers)} icon={UsersRound} /><Summary label="Products" value={formatCount(data.counts.products)} icon={Package} /><Summary label="Orders" value={formatCount(data.counts.totalOrders)} icon={ReceiptIndianRupee} /><Summary label="Gross order value" value={formatPaise(data.counts.grossOrderValuePaise)} icon={CalendarDays} /></section>

    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)]"><div className="space-y-6">
      <Card className="overflow-hidden shadow-sm"><div className="border-b border-slate-100 p-5"><h2 className="font-bold text-slate-950">Owner and administrators</h2><p className="mt-1 text-sm text-slate-500">Account access is distinct from tenant lifecycle status.</p></div><div className="divide-y divide-slate-100">{data.administrators.map((member) => <div key={member._id} className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"><div className="flex items-start gap-3"><span className="flex size-9 items-center justify-center rounded-full bg-slate-100 text-slate-600"><UserRound className="size-4" /></span><div><div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-900">{member.displayName}</p><Badge>{titleCase(member.role)}</Badge><Badge className={member.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}>{titleCase(member.status)}</Badge></div><p className="text-sm text-slate-500">{member.emailNormalized}</p><p className="mt-1 text-xs text-slate-400">Joined {formatIstDateTime(member.createdAt)} · Last login {member.lastLoginAt ? formatIstDateTime(member.lastLoginAt) : 'Never'}</p></div></div>
      <Button
  variant="secondary"
  onClick={() => {
    setPasswordMember(member);
    setNewPassword('');
    setShowPassword(false);
  }}
>
  <KeyRound className="size-4" />
  Change Password
</Button>
      <Button variant={member.status === 'active' ? 'danger' : 'secondary'} onClick={() => setMemberAction({ member, target: member.status === 'active' ? 'disabled' : 'active' })}>{member.status === 'active' ? 'Disable access' : 'Reactivate access'}</Button></div>)}</div>{data.invitations.length > 0 && <div className="border-t border-slate-100 bg-slate-50 p-5"><h3 className="text-sm font-semibold text-slate-800">Pending invitations</h3>{data.invitations.map((invitation) => <p key={invitation._id} className="mt-2 text-sm text-slate-600">{invitation.emailNormalized} · {titleCase(invitation.role)} · expires {formatIstDateTime(invitation.expiresAt)}</p>)}</div>}</Card>

      <Card className="overflow-hidden shadow-sm"><div className="border-b border-slate-100 p-5"><h2 className="font-bold text-slate-950">Audit history</h2><p className="mt-1 text-sm text-slate-500">Latest bounded platform and tenant events.</p></div>{audit.isLoading ? <div className="space-y-3 p-5"><Skeleton /><Skeleton /><Skeleton /></div> : audit.isError ? <div className="p-5"><ErrorState title="Audit unavailable" message={audit.error instanceof Error ? audit.error.message : 'Unable to load audit history'} onRetry={() => void audit.refetch()} /></div> : !audit.data?.items.length ? <p className="p-5 text-sm text-slate-500">No audit events are available.</p> : <div className="divide-y divide-slate-100">{audit.data.items.map((event) => <div key={event._id} className="p-5"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium text-slate-800">{titleCase(event.action.replaceAll('.', '_'))}</p><time className="text-xs text-slate-500">{formatIstDateTime(event.createdAt)}</time></div><p className="mt-1 text-xs text-slate-500">{titleCase(event.actorRole)} · {event.targetType}</p></div>)}</div>}</Card>
    </div><aside className="space-y-6">
      <Card className="p-5 shadow-sm"><h2 className="font-bold text-slate-950">Plan and usage</h2><dl className="mt-4 space-y-3 text-sm"><Row label="Plan" value={data.plan?.name ?? titleCase(shop.planCode)} /><Row label="Monthly price" value={data.plan ? formatPaise(data.plan.monthlyPricePaise) : 'Unavailable'} /><Row label="Published products" value={`${formatCount(data.usage?.publishedProducts ?? 0)}${data.plan ? ` / ${formatCount(data.plan.limits.publishedProducts)}` : ''}`} /><Row label="Images per product" value={data.plan ? formatCount(data.plan.limits.imagesPerProduct) : 'Unavailable'} /></dl><div className="mt-4 flex flex-col items-start gap-2"><Link className="text-sm font-semibold text-brand-700 hover:underline" to={`/platform/subscriptions?search=${encodeURIComponent(shop.slug)}`}>View subscription history</Link><Link className="text-sm font-semibold text-brand-700 hover:underline" to={`/platform/billing/shops/${shop._id}`}>Open platform billing account</Link></div></Card>
      <Card className="p-5 shadow-sm"><h2 className="font-bold text-slate-950">Merchant commerce</h2><p className="mt-1 text-xs text-slate-500">Customer-to-shop values, not platform revenue.</p><dl className="mt-4 space-y-3 text-sm"><Row label="Verified collections" value={formatPaise(data.customerPayments.verifiedCustomerCollectionPaise)} /><Row label="Successful refunds" value={formatPaise(data.customerPayments.successfulCustomerRefundsPaise)} /><Row label="Net collections" value={formatPaise(data.customerPayments.netCustomerCollectionPaise)} /></dl></Card>
      <Card className="p-5 shadow-sm"><div className="flex gap-3"><AlertTriangle className="mt-0.5 size-5 text-amber-600" /><div><h2 className="font-bold text-slate-950">Operational alerts</h2><p className="mt-1 text-sm text-slate-600">UPI review {data.alerts.pendingDirectUpiVerification} · payment exceptions {data.alerts.openPaymentExceptions} · shipment exceptions {data.alerts.shipmentExceptions} · returns {data.alerts.returnsAwaitingReview}</p></div></div></Card>
      <Card className="border-rose-200 p-5 shadow-sm"><div className="flex gap-3"><LockKeyhole className="mt-0.5 size-5 text-rose-600" /><div><h2 className="font-bold text-slate-950">Deletion unavailable</h2><p className="mt-2 text-sm leading-6 text-slate-600">Irreversible whole-shop deletion is disabled until financial, legal, retention and external-media policies are approved. No frontend bypass or cascade action is provided.</p></div></div></Card>
    </aside></div>

    {passwordMember && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
      className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
    >
      <h2
        id="change-password-title"
        className="text-xl font-bold text-slate-900"
      >
        Change Password
      </h2>

      <p className="mt-2 text-sm text-slate-500">
        {passwordMember.displayName}
      </p>

      <p className="text-sm text-slate-500">
        {passwordMember.emailNormalized}
      </p>

      <div className="mt-5">
        <label
          htmlFor="new-shop-password"
          className="text-sm font-semibold text-slate-700"
        >
          New Password
        </label>

        <div className="relative mt-2">
          <input
            id="new-shop-password"
            type={showPassword ? 'text' : 'password'}
            value={newPassword}
            onChange={(event) =>
              setNewPassword(event.target.value)
            }
            placeholder="Enter new password"
            autoComplete="new-password"
            maxLength={128}
            disabled={passwordMutation.isPending}
            className="w-full rounded-lg border border-slate-300 px-4 py-3 pr-12 outline-none focus:border-blue-500"
          />

          <button
            type="button"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
          >
            {showPassword ? (
              <EyeOff className="size-5" />
            ) : (
              <Eye className="size-5" />
            )}
          </button>
        </div>

        <p className="mt-2 text-xs text-slate-500">
          Minimum 12 characters required.
        </p>
      </div>

      <div className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
        Existing login sessions will be revoked.
        The administrator must log in using the new password.
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <Button
          variant="secondary"
          disabled={passwordMutation.isPending}
          onClick={() => {
            setPasswordMember(null);
            setNewPassword('');
            setShowPassword(false);
            passwordMutation.reset();
          }}
        >
          Cancel
        </Button>

        <Button
          variant="primary"
          disabled={
            newPassword.length < 12 ||
            newPassword.length > 128 ||
            passwordMutation.isPending
          }
          onClick={() => void applyMemberPassword()}
        >
          {passwordMutation.isPending
            ? 'Saving...'
            : 'Save Password'}
        </Button>
      </div>
    </div>
  </div>
)}
    <ActionDialog open={Boolean(shopAction)} title={shopAction?.title ?? ''} description={shopAction?.description ?? ''} confirmLabel={shopAction?.label ?? 'Confirm'} danger={shopAction?.danger} reasonRequired={shopAction?.reasonRequired} loading={shopMutation.isPending} onCancel={() => setShopAction(null)} onConfirm={(reason) => void applyShopStatus(reason)} />
    <ActionDialog open={Boolean(memberAction)} title={`${memberAction?.target === 'disabled' ? 'Disable' : 'Reactivate'} administrator access?`} description={memberAction?.target === 'disabled' ? 'All active sessions for this administrator will be revoked. Reactivation will not revive those sessions.' : 'The administrator may authenticate again, but previous sessions remain revoked.'} confirmLabel={memberAction?.target === 'disabled' ? 'Disable access' : 'Reactivate access'} danger={memberAction?.target === 'disabled'} reasonRequired loading={memberMutation.isPending} onCancel={() => setMemberAction(null)} onConfirm={(reason) => void applyMemberStatus(reason)} />
  </div>;
}

function Summary({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Store }) { return <Card className="p-4 shadow-sm"><div className="flex items-center justify-between gap-3"><div><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-xl font-bold text-slate-950">{value}</p></div><span className="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Icon className="size-4" /></span></div></Card>; }
function Row({ label, value }: { label: string; value: string }) { return <div className="flex items-start justify-between gap-4"><dt className="text-slate-500">{label}</dt><dd className="text-right font-semibold text-slate-800">{value}</dd></div>; }
