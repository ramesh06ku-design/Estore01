import { SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6"><div className="max-w-md text-center"><SearchX className="mx-auto size-10 text-slate-400" /><p className="mt-5 text-sm font-semibold text-brand-700">404</p><h1 className="mt-1 text-2xl font-bold">Page not found</h1><p className="mt-2 text-slate-600">The requested page does not exist in this application area.</p><Link to="/"><Button className="mt-6">Return home</Button></Link></div></main>;
}
