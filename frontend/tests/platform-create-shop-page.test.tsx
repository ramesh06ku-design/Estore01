import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/feedback/toast';
import { CreateShopPage } from '@/features/platform/shops/create-shop-page';

const mutateAsync = vi.fn();
vi.mock('@/features/platform/shops/hooks', () => ({ useCreateShop: () => ({ mutateAsync, isPending: true }) }));

describe('CreateShopPage', () => {
  it('disables duplicate submission while provisioning is pending', () => {
    render(<ToastProvider><MemoryRouter><CreateShopPage /></MemoryRouter></ToastProvider>);
    expect(screen.getByRole('button', { name: 'Create shop' })).toBeDisabled();
    expect(mutateAsync).not.toHaveBeenCalled();
  });
});
