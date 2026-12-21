'use client';
import { Component, type ReactNode } from 'react';

/** يمسك أي خطأ داخل جزء من الصفحة ويعرض رسالته بدل ما تطيح الصفحة كاملة */
export class ErrorCatcher extends Component<{ children: ReactNode; label?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) {
    // نسخة قديمة من ملفات الموقع بعد تحديث جديد: نعيد التحميل مرة وحدة تلقائياً
    if (/ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module/i.test(String(error?.message || error))) {
      try { if (!sessionStorage.getItem('avengers.chunkReload')) { sessionStorage.setItem('avengers.chunkReload', '1'); location.reload(); } } catch { /* private mode */ }
    }
  }
  render() {
    const e = this.state.error;
    if (!e) return this.props.children;
    return <ErrorDetails error={e} label={this.props.label} onRetry={() => this.setState({ error: null })} />;
  }
}

export function ErrorDetails({ error, label, onRetry }: { error: Error; label?: string; onRetry?: () => void }) {
  const text = `${error?.name || 'Error'}: ${error?.message || String(error)}\n${(error?.stack || '').split('\n').slice(0, 6).join('\n')}`;
  return (
    <div style={{ border: '1px solid #ff5a5a66', background: '#ff5a5a14', borderRadius: 12, padding: 14, margin: '12px 0' }}>
      <b>صار خطأ{label ? ` في ${label}` : ''} — صوّر هذي الرسالة وأرسلها للدعم</b>
      <pre dir="ltr" style={{ whiteSpace: 'pre-wrap', fontSize: 12, marginTop: 8, textAlign: 'left', maxHeight: 220, overflow: 'auto' }}>{text}</pre>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        {onRetry && <button className="btn btn-ghost" onClick={onRetry}>حاول مرة ثانية</button>}
        <button className="btn btn-ghost" onClick={() => location.reload()}>تحديث الصفحة</button>
      </div>
    </div>
  );
}
