import type { ReactNode } from 'react';
import { Breadcrumb, type BreadcrumbItem } from './breadcrumb';

export function PageHeader({ title, description, breadcrumbs, action }: { title: string; description?: string; breadcrumbs?: BreadcrumbItem[]; action?: ReactNode }) {
  return <div>{breadcrumbs && <Breadcrumb items={breadcrumbs} />}<div className="mt-2 flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div><h1 className="text-2xl font-bold tracking-tight text-slate-950">{title}</h1>{description && <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>}</div>{action}</div></div>;
}
