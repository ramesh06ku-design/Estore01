import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Store } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { FormField } from '@/components/forms/form-field';
import { PageHeader } from '@/components/navigation/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { useToast } from '@/components/feedback/toast';
import { useCreateShop } from './hooks';
import { createShopFormSchema, type CreateShopFormValues } from './validation';
import { createShopFieldError } from './errors';

export function CreateShopPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const mutation = useCreateShop();
  const { register, handleSubmit, setError, formState: { errors } } = useForm<CreateShopFormValues>({ resolver: zodResolver(createShopFormSchema), defaultValues: { name: '', slug: '', status: 'pending', owner: { displayName: '', email: '', password: '' } } });

  const submit = handleSubmit(async (values) => {
    if (mutation.isPending) return;
    try {
      const result = await mutation.mutateAsync(values);
      notify(`Created ${result.shop.name}`);
      void navigate(`/platform/shops/${result.shop.id}`, { replace: true });
    } catch (error) {
      const fieldError = createShopFieldError(error);
      if (fieldError) setError(fieldError.field, { message: fieldError.message });
      notify(error instanceof Error ? error.message : 'Unable to create shop', 'error');
    }
  });

  return <div className="space-y-6"><PageHeader title="Create shop" description="Provision a tenant and its first Shop Owner in one transactional workflow." breadcrumbs={[{ label: 'Platform', href: '/platform' }, { label: 'Shops', href: '/platform/shops' }, { label: 'Create' }]} action={<Link to="/platform/shops"><Button variant="secondary"><ArrowLeft className="size-4" />Back to shops</Button></Link>} />
    <form onSubmit={(event) => void submit(event)} noValidate><div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Card className="p-5 shadow-sm sm:p-6"><div className="mb-5 flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Store className="size-5" /></span><div><h2 className="font-bold text-slate-950">Shop and owner</h2><p className="text-sm text-slate-500">Only fields supported by the provisioning API are collected.</p></div></div><div className="grid gap-5 sm:grid-cols-2">
        <FormField id="shop-name" label="Shop name" error={errors.name?.message}><Input id="shop-name" autoComplete="organization" {...register('name')} aria-invalid={Boolean(errors.name)} /></FormField>
        <FormField id="shop-slug" label="Subdomain" hint="Lowercase letters, numbers and internal hyphens."><div className="flex"><Input id="shop-slug" className="rounded-r-none" {...register('slug')} aria-invalid={Boolean(errors.slug)} /><span className="flex items-center rounded-r-lg border border-l-0 border-slate-300 bg-slate-50 px-3 text-sm text-slate-500">.localhost</span></div>{errors.slug && <p className="mt-1.5 text-sm text-rose-700">{errors.slug.message}</p>}</FormField>
        <FormField id="owner-name" label="Shop Owner name" error={errors.owner?.displayName?.message}><Input id="owner-name" autoComplete="name" {...register('owner.displayName')} /></FormField>
        <FormField id="owner-email" label="Shop Owner email" error={errors.owner?.email?.message}><Input id="owner-email" type="email" autoComplete="email" {...register('owner.email')} /></FormField>
        <FormField id="owner-password" label="Temporary owner password" hint="12–128 characters. Share it through a secure channel; it is never displayed again."><PasswordInput id="owner-password" autoComplete="new-password" {...register('owner.password')} /></FormField>
        <FormField id="shop-status" label="Initial status" hint="Pending is recommended for review before storefront activation."><select id="shop-status" className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" {...register('status')}><option value="pending">Pending review</option><option value="active">Active immediately</option></select></FormField>
      </div></Card>
      <aside className="space-y-4"><Card className="p-5"><h2 className="font-bold text-slate-950">Provisioning safeguards</h2><ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600"><li>• Shop and owner are created as one supported workflow.</li><li>• The password is submitted once and never cached.</li><li>• The backend remains authoritative for reserved and duplicate slugs.</li><li>• New localhost tenant origins are accepted only on configured development ports.</li></ul></Card><Button type="submit" className="w-full" loading={mutation.isPending}>Create shop</Button><p className="text-center text-xs text-slate-500">Submitting twice is prevented while provisioning is in progress.</p></aside>
    </div></form>
  </div>;
}
