import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppRouter } from '@/app/router/app-router';
import { QueryProvider } from '@/app/providers/query-provider';
import { ToastProvider } from '@/components/feedback/toast';
import { AuthProvider } from '@/services/auth/auth-provider';
import '@/styles/index.css';
import '@/styles/storefront.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryProvider>
      <AuthProvider>
        <ToastProvider>
          <AppRouter />
        </ToastProvider>
      </AuthProvider>
    </QueryProvider>
  </StrictMode>,
);
