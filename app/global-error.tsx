'use client';
import { ErrorDetails } from '@/components/ErrorCatcher';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{ background: '#0b0d12', color: '#fff', fontFamily: 'system-ui, sans-serif', padding: 16 }}>
        <ErrorDetails error={error} onRetry={reset} />
      </body>
    </html>
  );
}
