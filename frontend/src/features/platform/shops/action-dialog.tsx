import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

export function ActionDialog({ open, title, description, confirmLabel, danger = false, reasonRequired = false, loading, onCancel, onConfirm }: { open: boolean; title: string; description: string; confirmLabel: string; danger?: boolean; reasonRequired?: boolean; loading: boolean; onCancel: () => void; onConfirm: (reason?: string) => void }) {
  const [reason, setReason] = useState('');
  const confirmRef = useRef<HTMLButtonElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    queueMicrotask(() => confirmRef.current?.focus());
    return () => { previouslyFocused.current?.focus(); };
  }, [open]);
  function cancel() { setReason(''); onCancel(); }
  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) { if (event.key === 'Escape' && !loading) { setReason(''); onCancel(); } }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [loading, onCancel, open]);
  if (!open) return null;
  const valid = !reasonRequired || reason.trim().length >= 3;
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) cancel(); }}><div role="dialog" aria-modal="true" aria-labelledby="action-dialog-title" aria-describedby="action-dialog-description" className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"><h2 id="action-dialog-title" className="text-lg font-bold text-slate-950">{title}</h2><p id="action-dialog-description" className="mt-2 text-sm leading-6 text-slate-600">{description}</p><label className="mt-5 block text-sm font-medium text-slate-800">Reason {reasonRequired ? '(required)' : '(optional)'}<textarea autoFocus={reasonRequired} value={reason} onChange={(event) => setReason(event.target.value)} rows={4} maxLength={500} className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" /></label><div className="mt-5 flex justify-end gap-3"><Button type="button" variant="secondary" onClick={cancel} disabled={loading}>Cancel</Button><Button ref={confirmRef} type="button" variant={danger ? 'danger' : 'primary'} loading={loading} disabled={!valid} onClick={() => { const value = reason.trim() || undefined; setReason(''); onConfirm(value); }}>{confirmLabel}</Button></div></div></div>;
}
