import { ShieldX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function AccessDeniedPage() {
  return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6"><div className="max-w-md text-center"><ShieldX className="mx-auto size-10 text-rose-600" /><h1 className="mt-5 text-2xl font-bold">Access denied</h1><p className="mt-2 text-slate-600">This hostname or account role cannot access the requested application area.</p><Link to="/"><Button className="mt-6">Return home</Button></Link></div></main>;
}
