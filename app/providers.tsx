'use client';
import { useEffect, type ReactNode } from 'react';
import { AuthProvider } from '@/lib/auth';
import { ToastProvider } from '@/components/ui';
import { AppShell } from '@/components/AppShell';

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    // يلزم للعمل كتطبيق مثبت ولإشعارات Push
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);
  return (
    <AuthProvider>
      <ToastProvider>
        <AppShell>{children}</AppShell>
      </ToastProvider>
    </AuthProvider>
  );
}
