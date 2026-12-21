'use client';
import { ErrorDetails } from '@/components/ErrorCatcher';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div style={{ padding: 16 }}><ErrorDetails error={error} onRetry={reset} /></div>;
}
