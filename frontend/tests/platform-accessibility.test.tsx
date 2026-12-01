import { fireEvent, render, screen } from '@testing-library/react';
import { Headphones, LayoutDashboard } from 'lucide-react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ActionDialog } from '@/features/platform/shops/action-dialog';
import { AdminShell } from '@/layouts/shared/admin-shell';

const mocks = vi.hoisted(() => ({ logout: vi.fn(), notify: vi.fn() }));
vi.mock('@/services/auth/auth-provider', () => ({ useAuth: () => ({ sessions: { platform: { principal: { displayName: 'Audit Admin', email: 'audit@example.test', role: 'super_admin' } } }, logout: mocks.logout }) }));
vi.mock('@/components/feedback/toast', () => ({ useToast: () => ({ notify: mocks.notify }) }));

describe('shared platform accessibility', () => {
  it('keeps parent navigation active on a detail route and restores mobile-trigger focus', () => {
    render(<MemoryRouter initialEntries={['/platform/support/ticket-id']}><Routes><Route path="/platform" element={<AdminShell domain="platform" productLabel="EStore" loginPath="/platform/login" navItems={[{ label: 'Overview', to: '/platform', icon: LayoutDashboard }, { label: 'Support', to: '/platform/support', icon: Headphones }]} />}><Route path="support/:id" element={<p>Ticket detail</p>} /></Route></Routes></MemoryRouter>);
    expect(screen.getAllByRole('link', { name: 'Support' })[0]).toHaveClass('bg-brand-600');
    const trigger = screen.getByRole('button', { name: 'Open navigation' });
    fireEvent.click(trigger);
    const close = screen.getAllByRole('button', { name: 'Close navigation' }).at(-1)!;
    expect(close).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(trigger).toHaveFocus();
  });

  it('labels dialogs, closes on Escape and returns focus to the invoker', () => {
    const cancel = vi.fn();
    const { rerender } = render(<><button type="button">Invoker</button><ActionDialog open={false} title="Confirm action" description="Review this action" confirmLabel="Confirm" loading={false} onCancel={cancel} onConfirm={vi.fn()} /></>);
    const invoker = screen.getByRole('button', { name: 'Invoker' }); invoker.focus();
    rerender(<><button type="button">Invoker</button><ActionDialog open title="Confirm action" description="Review this action" confirmLabel="Confirm" loading={false} onCancel={cancel} onConfirm={vi.fn()} /></>);
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Review this action');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(cancel).toHaveBeenCalledOnce();
    rerender(<><button type="button">Invoker</button><ActionDialog open={false} title="Confirm action" description="Review this action" confirmLabel="Confirm" loading={false} onCancel={cancel} onConfirm={vi.fn()} /></>);
    expect(invoker).toHaveFocus();
  });
});
