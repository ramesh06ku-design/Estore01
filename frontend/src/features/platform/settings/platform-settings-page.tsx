import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, LockKeyhole, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErrorState } from '@/components/feedback/error-state';
import { Skeleton } from '@/components/feedback/skeleton';
import { FormField } from '@/components/forms/form-field';
import { PageHeader } from '@/components/navigation/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ActionDialog } from '@/features/platform/shops/action-dialog';
import { ApiError } from '@/services/api/client';
import { useOperationalReadiness, usePlatformSettings, useSettingsMutation } from './hooks';
import { settingsSchema, type SettingsValues } from './validation';

const flags: Array<[keyof SettingsValues, string, string]> = [
  ['maintenanceMode', 'Maintenance mode', 'Restricts storefront browsing and new commerce operations.'],
  ['shopRegistrationEnabled', 'Shop registration', 'Allows new platform shop onboarding.'],
  ['publicStorefrontEnabled', 'Public storefronts', 'Allows public storefront catalog access.'],
  ['checkoutEnabled', 'Checkout', 'Allows customers to create new orders.'],
  ['paymentInitiationEnabled', 'Payment initiation', 'Allows new payment attempts; it never marks payments collected.'],
  ['supportTickets', 'Support requests', 'Allows merchants to open support tickets.'],
];

export function PlatformSettingsPage() {
  const query = usePlatformSettings();
  const readiness = useOperationalReadiness();
  const mutation = useSettingsMutation();
  const [confirm, setConfirm] = useState(false);
  const form = useForm<SettingsValues>({ resolver: zodResolver(settingsSchema), defaultValues: {
    displayName: '', supportEmail: '', supportPhone: '', supportUrl: '', logoUrl: '', faviconUrl: '',
    maintenanceMode: false, maintenanceMessage: '', shopRegistrationEnabled: true, publicStorefrontEnabled: true,
    checkoutEnabled: true, paymentInitiationEnabled: true, supportTickets: true, supportRequestsPerShop: 50, reason: '',
  } });

  useEffect(() => {
    if (!query.data) return;
    form.reset({ displayName: query.data.displayName, supportEmail: query.data.supportEmail ?? '', supportPhone: query.data.supportPhone ?? '', supportUrl: query.data.supportUrl ?? '', logoUrl: query.data.branding?.logoUrl ?? '', faviconUrl: query.data.branding?.faviconUrl ?? '', maintenanceMode: query.data.maintenanceMode, maintenanceMessage: query.data.maintenanceMessage ?? '', shopRegistrationEnabled: query.data.shopRegistrationEnabled, publicStorefrontEnabled: query.data.publicStorefrontEnabled, checkoutEnabled: query.data.checkoutEnabled, paymentInitiationEnabled: query.data.paymentInitiationEnabled, supportTickets: query.data.features.supportTickets, supportRequestsPerShop: query.data.operationalLimits.supportRequestsPerShop, reason: '' });
  }, [query.data, form]);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => { if (form.formState.isDirty) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', handler); return () => window.removeEventListener('beforeunload', handler);
  }, [form.formState.isDirty]);

  if (query.isLoading) return <Card className="space-y-4 p-6"><Skeleton className="h-8" /><Skeleton className="h-52" /></Card>;
  if (query.isError || !query.data) return <ErrorState title="Settings unavailable" message={query.error instanceof Error ? query.error.message : 'Unable to load settings'} onRetry={() => void query.refetch()} />;
  async function save(values: SettingsValues) {
    try {
      await mutation.mutateAsync({ ...values, expectedRevision: query.data!.revision });
      setConfirm(false);
      await query.refetch();
    } catch {
      setConfirm(false);
    }
  }

  const saveError = mutation.error instanceof ApiError ? mutation.error : null;
  const revisionConflict = saveError?.status === 409;
  async function reloadCurrentSettings() {
    mutation.reset();
    const current = await query.refetch();
    if (current.data) form.reset({ displayName: current.data.displayName, supportEmail: current.data.supportEmail ?? '', supportPhone: current.data.supportPhone ?? '', supportUrl: current.data.supportUrl ?? '', logoUrl: current.data.branding?.logoUrl ?? '', faviconUrl: current.data.branding?.faviconUrl ?? '', maintenanceMode: current.data.maintenanceMode, maintenanceMessage: current.data.maintenanceMessage ?? '', shopRegistrationEnabled: current.data.shopRegistrationEnabled, publicStorefrontEnabled: current.data.publicStorefrontEnabled, checkoutEnabled: current.data.checkoutEnabled, paymentInitiationEnabled: current.data.paymentInitiationEnabled, supportTickets: current.data.features.supportTickets, supportRequestsPerShop: current.data.operationalLimits.supportRequestsPerShop, reason: '' });
  }

  return <div className="space-y-6">
    <PageHeader title="Platform settings" description="Validated global controls. Secrets and commercial rates remain environment-managed or unavailable." breadcrumbs={[{ label: 'Platform', href: '/platform' }, { label: 'Platform settings' }]} />
    {mutation.isError && <div role="alert" className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between"><div><strong className="block">{revisionConflict ? 'Settings changed in another session' : 'Settings were not saved'}</strong><span>{revisionConflict ? 'Reload the current revision, review it, and apply your change again.' : saveError?.message ?? 'The update failed. No settings were changed.'}</span></div>{revisionConflict && <Button type="button" variant="secondary" onClick={() => void reloadCurrentSettings()}>Reload current settings</Button>}</div>}
    <form onSubmit={(event) => void form.handleSubmit(() => setConfirm(true))(event)} className="space-y-5">
      <Card className="p-5 sm:p-6"><h2 className="font-bold">General and support</h2><div className="mt-4 grid gap-4 md:grid-cols-2">
        <FormField id="displayName" label="Platform display name" error={form.formState.errors.displayName?.message}><Input id="displayName" {...form.register('displayName')} /></FormField>
        <FormField id="supportEmail" label="Support email" error={form.formState.errors.supportEmail?.message}><Input id="supportEmail" type="email" {...form.register('supportEmail')} /></FormField>
        <FormField id="supportPhone" label="Support phone"><Input id="supportPhone" {...form.register('supportPhone')} /></FormField>
        <FormField id="supportUrl" label="Support URL" hint="HTTPS only"><Input id="supportUrl" {...form.register('supportUrl')} /></FormField>
        <FormField id="logoUrl" label="Logo URL" hint="HTTPS only"><Input id="logoUrl" {...form.register('logoUrl')} /></FormField>
        <FormField id="faviconUrl" label="Favicon URL" hint="HTTPS only"><Input id="faviconUrl" {...form.register('faviconUrl')} /></FormField>
        <FormField id="supportRequestsPerShop" label="Open requests per shop"><Input id="supportRequestsPerShop" type="number" {...form.register('supportRequestsPerShop', { valueAsNumber: true })} /></FormField>
      </div></Card>
      <Card className="p-5 sm:p-6"><h2 className="font-bold">Operational controls</h2><div className="mt-4 grid gap-3 lg:grid-cols-2">{flags.map(([name, label, description]) => <label key={name} className="flex items-start gap-3 rounded-lg border p-4"><input type="checkbox" className="mt-1 size-4" {...form.register(name)} /><span><strong className="block text-sm">{label}</strong><span className="text-xs text-slate-500">{description}</span></span></label>)}</div><FormField id="maintenanceMessage" label="Maintenance message"><textarea id="maintenanceMessage" rows={3} className="mt-3 w-full rounded-lg border p-3 text-sm" {...form.register('maintenanceMessage')} /></FormField></Card>
      <Card className="p-5 sm:p-6"><h2 className="flex items-center gap-2 font-bold"><LockKeyhole className="size-4" />Read-only environment configuration</h2><p className="mt-2 text-sm text-slate-600">Currency is INR and calendar timezone is Asia/Kolkata. Provider secrets, pricing, tax, commissions, daily fees and automated workers are not editable here.</p>{readiness.data && <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(readiness.data.providers).map(([name, value]) => <div key={name} className="rounded-lg bg-slate-50 p-3"><strong className="text-sm capitalize">{name}</strong><p className="text-xs text-slate-500">Configured: {String(value.configured ?? false)} · Enabled: {String(value.enabled ?? value.liveOperationsEnabled ?? false)}</p></div>)}</div>}</Card>
      <Card className="p-5"><FormField id="reason" label="Audit reason" error={form.formState.errors.reason?.message}><Input id="reason" {...form.register('reason')} placeholder="Why is this configuration changing?" /></FormField><div className="mt-4 flex flex-wrap justify-end gap-3"><Button type="button" variant="secondary" disabled={!form.formState.isDirty || mutation.isPending} onClick={() => query.data && form.reset()}>Cancel</Button><Button disabled={!form.formState.isDirty || mutation.isPending} loading={mutation.isPending}><Save className="size-4" />Review and save</Button></div></Card>
    </form>
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle className="mr-2 inline size-4" />Irreversible shop deletion, live provider activation and automated financial workers remain unavailable.</div>
    <ActionDialog open={confirm} title="Confirm platform settings" description="Operational changes take effect for future requests. Historical financial records are not rewritten." confirmLabel="Save settings" loading={mutation.isPending} onCancel={() => setConfirm(false)} onConfirm={() => void form.handleSubmit(save)()} />
  </div>;
}
