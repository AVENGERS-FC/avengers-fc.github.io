'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { errMsg } from '@/lib/supabase';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Logo({ size = 40, className }: { size?: number; className?: string }) {
  return <img src="/brand/logo.svg" width={size} height={size} alt="شعار نادي AVENGERS" className={className} style={{ width: size, height: size, objectFit: 'contain' }} />;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="row gap-2 wrap">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('card', className)}>
      {(title || actions) && (
        <div className="card-head"><h2>{title}</h2>{actions && <div className="row gap-2">{actions}</div>}</div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'gold' | 'green' | 'red' }) {
  return (
    <div className={cx('stat', tone && `stat-${tone}`)}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'gold' | 'ghost' | 'danger' | 'outline'; loading?: boolean; small?: boolean };
export function Button({ variant = 'gold', loading, small, className, children, disabled, ...rest }: BtnProps) {
  return (
    <button type="button" {...rest} disabled={disabled || loading} className={cx('btn', `btn-${variant}`, small && 'btn-sm', className)}>
      {loading ? <span className="spinner" aria-hidden /> : null}
      <span>{children}</span>
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx('input', p.className)} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={cx('input', p.className)} />;
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx('input', p.className)} />;

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'gold' | 'green' | 'red' | 'muted' | 'blue' }) {
  return <span className={cx('badge', `badge-${tone}`)}>{children}</span>;
}

export function Avatar({ src, name, size = 40 }: { src?: string | null; name?: string; size?: number }) {
  const initials = (name || '?').trim().slice(0, 2).toUpperCase();
  return src
    ? <img src={src} alt={name} className="avatar" style={{ width: size, height: size }} />
    : <span className="avatar avatar-fallback" style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials}</span>;
}

export function Loading({ label = 'جارِ التحميل…' }: { label?: string }) {
  return <div className="state"><span className="spinner spinner-lg" /><p className="muted">{label}</p></div>;
}
export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="state empty">
      <img src="/brand/logo.svg" alt="" width={44} height={44} style={{ opacity: 0.35 }} />
      <h3>{title}</h3>
      {text && <p className="muted">{text}</p>}
      {action}
    </div>
  );
}
export function ErrorBox({ error, retry }: { error: any; retry?: () => void }) {
  if (!error) return null;
  return (
    <div className="alert alert-red">
      <span>⚠️ {errMsg(error)}</span>
      {retry && <Button small variant="outline" onClick={retry}>إعادة المحاولة</Button>}
    </div>
  );
}
export function Notice({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'blue' | 'red' | 'green' }) {
  return <div className={cx('alert', `alert-${tone}`)}>{children}</div>;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    // نقفل تمرير الصفحة خلف النافذة (الجوال)
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open || typeof document === 'undefined') return null;
  // النافذة تُرسم مباشرة في body (فوق الشريط العلوي والسفلي) عشان حركة دخول الصفحة ما تحبسها داخلها
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal onClick={e => e.stopPropagation()}>
        <div className="card-head modal-head"><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">✕</button></div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [NoInfer<T>, string][]; value: T; onChange: (v: NoInfer<T>) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} className={cx('tab', value === k && 'tab-active')}
          onClick={e => { onChange(k); e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); }}>{l}</button>
      ))}
    </div>
  );
}

/* ---------------- Toasts ---------------- */
type Toast = { id: number; text: string; tone: 'green' | 'red' };
const ToastCtx = createContext<(text: string, tone?: 'green' | 'red') => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const n = useRef(0);
  const push = useCallback((text: string, tone: 'green' | 'red' = 'green') => {
    const id = ++n.current;
    setItems(x => [...x, { id, text, tone }]);
    setTimeout(() => setItems(x => x.filter(t => t.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map(t => <div key={t.id} className={cx('toast', `toast-${t.tone}`)}>{t.tone === 'green' ? '✓' : '⚠️'} {t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- Data hook ---------------- */
export function useData<T>(fn: () => Promise<T>, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const run = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await fn()); } catch (e) { setError(e); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { data, error, loading, reload: run, setData };
}

/** يرمي الخطأ إن وجد ويعيد البيانات — للاستخدام داخل useData */
export async function q<T = any>(p: PromiseLike<{ data: T | null; error: any }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data as T;
}

/** تنفيذ عملية مع رسالة نجاح/خطأ */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async (key: string, fn: () => Promise<any>, success?: string) => {
    setBusy(key);
    try {
      const r: any = await fn();
      if (r && r.error) throw r.error;
      if (success) toast(success);
      return true;
    } catch (e) { toast(errMsg(e), 'red'); return false; } finally { setBusy(null); }
  }, [toast]);
  return { busy, run };
}
