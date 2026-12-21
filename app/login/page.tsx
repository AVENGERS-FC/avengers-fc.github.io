'use client';
import { useState } from 'react';
import { supabase, errMsg } from '@/lib/supabase';
import { Button, Field, Input, Logo, Notice, Tabs } from '@/components/ui';

export default function LoginPage() {
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setMsg(''); setBusy(true);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === 'up') {
        if (name.trim().length < 2) throw new Error('اكتب اسمك');
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { data: { display_name: name.trim() }, emailRedirectTo: `${location.origin}/join` },
        });
        if (error) throw error;
        if (!data.session) setMsg('تم إنشاء الحساب ✅ افتح بريدك واضغط رابط التأكيد ثم سجّل الدخول.');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/profile` });
        if (error) throw error;
        setMsg('أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك.');
      }
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card stack">
        <div className="center col" style={{ alignItems: 'center', gap: 10 }}>
          <Logo size={110} />
          <h1 className="auth-title">AVENGERS</h1>
          <p style={{ fontWeight: 700 }}>نادي الأبطال… هنا تُصنع الانتصارات 🏆</p>
          <p className="gold small" style={{ letterSpacing: 2 }}>EA SPORTS FC 27 · PRO CLUBS</p>
        </div>
        <div className="card">
          {mode !== 'reset' && (
            <Tabs tabs={[['in', 'تسجيل الدخول'], ['up', 'حساب جديد']]} value={mode} onChange={m => { setMode(m); setErr(''); setMsg(''); }} />
          )}
          {mode === 'reset' && <h2 style={{ marginBottom: 14 }}>استعادة كلمة المرور</h2>}
          <form className="form" onSubmit={submit}>
            {mode === 'up' && <Field label="الاسم"><Input value={name} onChange={e => setName(e.target.value)} autoComplete="name" required /></Field>}
            <Field label="البريد الإلكتروني"><Input type="email" dir="ltr" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required /></Field>
            {mode !== 'reset' && (
              <Field label="كلمة المرور" hint={mode === 'up' ? '8 أحرف على الأقل' : undefined}>
                <Input type="password" dir="ltr" value={password} onChange={e => setPassword(e.target.value)}
                  autoComplete={mode === 'up' ? 'new-password' : 'current-password'} minLength={mode === 'up' ? 8 : 1} required />
              </Field>
            )}
            {err && <Notice tone="red">{err}</Notice>}
            {msg && <Notice tone="green">{msg}</Notice>}
            <Button loading={busy} className="btn-block" type="submit">
              {mode === 'in' ? 'دخول' : mode === 'up' ? 'إنشاء الحساب' : 'إرسال الرابط'}
            </Button>
            <button type="button" className="muted small" style={{ background: 'none', border: 0, cursor: 'pointer', font: 'inherit' }}
              onClick={() => { setMode(mode === 'reset' ? 'in' : 'reset'); setErr(''); setMsg(''); }}>
              {mode === 'reset' ? '← العودة لتسجيل الدخول' : 'نسيت كلمة المرور؟'}
            </button>
          </form>
        </div>
        <p className="muted small center">بعد إنشاء الحساب، قدّم طلب الانضمام وانتظر موافقة الإدارة.</p>
      </div>
    </div>
  );
}
