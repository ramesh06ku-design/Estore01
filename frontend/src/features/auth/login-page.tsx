import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Alert } from '@/components/feedback/alert';
import { useToast } from '@/components/feedback/toast';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { ApiError } from '@/services/api/client';
import { useAuth } from '@/services/auth/auth-provider';
import type { AuthDomain } from '@/services/auth/types';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(254),
  password: z.string().min(12, 'Password must contain at least 12 characters').max(128),
});
type LoginValues = z.infer<typeof loginSchema>;

const content: Record<AuthDomain, { eyebrow: string; title: string; description: string; destination: string }> = {
  platform: { eyebrow: 'Platform administration', title: 'Super Admin sign in', description: 'Manage shops and platform operations with your provisioned administrator account.', destination: '/platform' },
  shop_member: { eyebrow: 'Merchant workspace', title: 'Shop Admin sign in', description: 'Access only the shop and permissions assigned to your merchant account.', destination: '/admin' },
  customer: { eyebrow: 'Customer account', title: 'Welcome back', description: 'Sign in to view your account and continue shopping with this store.', destination: '/account' },
};

export function LoginPage({ domain }: { domain: AuthDomain }) {
  const { sessions, login } = useAuth();
  const [serverError, setServerError] = useState<string>();
  const navigate = useNavigate();
  const location = useLocation();
  const { notify } = useToast();
  const copy = content[domain];
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  useEffect(() => {
    if (sessions[domain]) void navigate(copy.destination, { replace: true });
  }, [copy.destination, domain, navigate, sessions]);

  async function submit(values: LoginValues) {
    setServerError(undefined);
    try {
      await login(domain, values);
      notify('Signed in successfully');
      const requested = (location.state as { from?: string } | null)?.from;
      void navigate(requested?.startsWith('/') ? requested : copy.destination, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        const fields = error.fieldMessages();
        if (fields.email) form.setError('email', { message: fields.email });
        if (fields.password) form.setError('password', { message: fields.password });
        setServerError(error.message);
      } else setServerError('Unable to sign in. Please try again.');
    }
  }

  return <Card className="p-6 sm:p-8"><p className="text-sm font-semibold text-brand-700">{copy.eyebrow}</p><h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">{copy.title}</h1><p className="mt-2 text-sm leading-6 text-slate-600">{copy.description}</p>{serverError && <div className="mt-5"><Alert tone="error">{serverError}</Alert></div>}<form className="mt-6 space-y-5" onSubmit={(event) => void form.handleSubmit(submit)(event)} noValidate><FormField id={`${domain}-email`} label="Email address" error={form.formState.errors.email?.message}><Input id={`${domain}-email`} type="email" autoComplete="email" aria-invalid={Boolean(form.formState.errors.email)} aria-describedby={form.formState.errors.email ? `${domain}-email-error` : undefined} {...form.register('email')} /></FormField><FormField id={`${domain}-password`} label="Password" error={form.formState.errors.password?.message}><PasswordInput id={`${domain}-password`} autoComplete="current-password" aria-invalid={Boolean(form.formState.errors.password)} aria-describedby={form.formState.errors.password ? `${domain}-password-error` : undefined} {...form.register('password')} /></FormField><Button className="w-full" type="submit" loading={form.formState.isSubmitting}>Sign in<ArrowRight className="size-4" /></Button></form>{domain === 'customer' && <p className="mt-6 text-center text-sm text-slate-600">New to this store? <Link className="font-semibold text-brand-700 hover:text-brand-800" to="/register">Create an account</Link></p>}</Card>;
}
