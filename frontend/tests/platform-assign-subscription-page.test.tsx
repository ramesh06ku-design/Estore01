import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/feedback/toast';
import { AssignSubscriptionPage } from '@/features/platform/subscriptions/assign-subscription-page';
const mutateAsync = vi.fn();
vi.mock('@/features/platform/shops/hooks', () => ({ useShopDirectory: () => ({ data: { items: [] }, isError: false, refetch: vi.fn() }) }));
vi.mock('@/features/platform/subscriptions/hooks', () => ({ usePlans: () => ({ data: { items: [] }, isError: false, refetch: vi.fn() }), useAssignSubscription: () => ({ mutateAsync, isPending: true }) }));
describe('AssignSubscriptionPage', () => { it('prevents duplicate assignment while a request is pending', () => { render(<ToastProvider><MemoryRouter><AssignSubscriptionPage /></MemoryRouter></ToastProvider>); expect(screen.getByRole('button', { name: 'Assign subscription' })).toBeDisabled(); expect(mutateAsync).not.toHaveBeenCalled(); }); });
