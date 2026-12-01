import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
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

const schema = z.object({
  displayName: z.string().trim().min(1, 'Enter your name').max(120),
  email: z.string().trim().email('Enter a valid email address').max(254),
  password: z.string().min(12, 'Use at least 12 characters').max(128),
});
type Values = z.infer<typeof schema>;

export function CustomerRegistrationPage() {
  const { registerCustomer } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string>();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { displayName: '', email: '', password: '' } });
  async function submit(values: Values) {
    setServerError(undefined);
    try {
      await registerCustomer(values);
      notify('Account created successfully');
      void navigate('/account', { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        const fields = error.fieldMessages();
        for (const field of ['displayName', 'email', 'password'] as const) if (fields[field]) form.setError(field, { message: fields[field] });
        setServerError(error.message);
      } else setServerError('Unable to create your account. Please try again.');
    }
  }
  return <Card className="p-6 sm:p-8"><p className="text-sm font-semibold text-brand-700">Customer account</p><h1 className="mt-2 text-2xl font-bold tracking-tight">Create your account</h1><p className="mt-2 text-sm leading-6 text-slate-600">Your account belongs only to this shop. The same email may be used independently at another EStore shop.</p>{serverError && <div className="mt-5"><Alert tone="error">{serverError}</Alert></div>}<form className="mt-6 space-y-5" onSubmit={(event) => void form.handleSubmit(submit)(event)} noValidate><FormField id="registration-name" label="Full name" error={form.formState.errors.displayName?.message}><Input id="registration-name" autoComplete="name" {...form.register('displayName')} /></FormField><FormField id="registration-email" label="Email address" error={form.formState.errors.email?.message}><Input id="registration-email" type="email" autoComplete="email" {...form.register('email')} /></FormField><FormField id="registration-password" label="Password" hint="Use 12–128 characters." error={form.formState.errors.password?.message}><PasswordInput id="registration-password" autoComplete="new-password" {...form.register('password')} /></FormField><Button className="w-full" type="submit" loading={form.formState.isSubmitting}>Create account<ArrowRight className="size-4" /></Button></form><p className="mt-6 text-center text-sm text-slate-600">Already registered? <Link className="font-semibold text-brand-700" to="/login">Sign in</Link></p></Card>;
}
