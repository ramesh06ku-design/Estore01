import type { RequestOptions } from '@/services/api/types'; import type { AuditEvent, AuditFilters, CursorPage } from './types';
type PlatformRequest=<T>(domain:'platform',path:string,options?:RequestOptions)=>Promise<T>;
export function auditQuery(values:Record<string,string|number|undefined>){const q=new URLSearchParams();Object.entries(values).forEach(([k,v])=>{if(v!==undefined&&v!=='')q.set(k,String(v))});const s=q.toString();return s?`?${s}`:''}
export const getAuditEvents=(request:PlatformRequest,filters:AuditFilters,cursor?:string)=>request<CursorPage<AuditEvent>>('platform',`/platform/audit${auditQuery({...filters,cursor})}`);
export const getAuditEvent=(request:PlatformRequest,id:string)=>request<AuditEvent>('platform',`/platform/audit/${encodeURIComponent(id)}`);
