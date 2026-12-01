import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface BreadcrumbItem { label: string; href?: string }

export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  return <nav aria-label="Breadcrumb"><ol className="flex flex-wrap items-center gap-1 text-sm text-slate-500">{items.map((item, index) => <li key={`${item.label}-${index}`} className="flex items-center gap-1">{index > 0 && <ChevronRight className="size-3.5" aria-hidden="true" />}{item.href ? <Link className="hover:text-slate-900" to={item.href}>{item.label}</Link> : <span aria-current="page" className="text-slate-700">{item.label}</span>}</li>)}</ol></nav>;
}
