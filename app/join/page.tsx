'use client';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { POSITIONS } from '@/lib/constants';
import { fmtDateTime } from '@/lib/format';
import { Badge, Button, Card, ErrorBox, Field, Input, Loading, Logo, Notice, Select, Textarea, q, useAction, useData } from '@/components/ui';
import Link from 'next/link';

export default function JoinPage() {
  const { session, profile, player, isMember, refresh, signOut } = useAuth();
  const { data: reqs, loading, error, reload } = useData(
    () => q(supabase.from('membership_requests').select('*').eq('user_id', session!.user.id).order('created_at', { ascending: false })),
    [session?.user.id]);
  const [f, setF] = useState({ name: player?.name || profile?.display_name || '', fc_id: player?.fc_id || '', primary_position: 'ST', secondary_position: '', extra_info: '' });
  const { busy, run } = useAction();

  if (isMember) {
    return (
      <div className="stack" style={{ maxWidth: 560 }}>
        <Notice tone="green">أنت عضو في نادي AVENGERS ✅</Notice>
        <Link href="/"><Button>الذهاب للرئيسية</Button></Link>
      </div>
    );
  }
  if (loading) return <Loading />;
  const pending = reqs?.find((r: any) => r.status === 'pending');
  const last = reqs?.[0];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run('send', async () => supabase.from('membership_requests').insert({
      user_id: session!.user.id, name: f.name.trim(), fc_id: f.fc_id.trim(), primary_position: f.primary_position,
      secondary_position: f.secondary_position || null, extra_info: f.extra_info.trim() || null,
    }), 'تم إرسال طلب الانضمام');
    if (ok) reload();
  }

  return (
    <div className="stack" style={{ maxWidth: 620, margin: '0 auto' }}>
      <div className="row gap-3"><Logo size={56} /><div><h1>الانضمام إلى AVENGERS</h1><p className="muted">قدّم طلبك وستراجعه الإدارة</p></div></div>
      <ErrorBox error={error} retry={reload} />
      {pending ? (
        <Card title="طلبك قيد المراجعة">
          <div className="stack">
            <div className="row between"><span>{pending.name} · <span className="ltr">{pending.fc_id}</span></span><Badge tone="gold">قيد المراجعة</Badge></div>
            <p className="muted small">أُرسل في {fmtDateTime(pending.created_at)}. ستصلك رسالة داخل التطبيق عند قبول الطلب.</p>
            <Button variant="ghost" onClick={refresh}>تحديث الحالة</Button>
          </div>
        </Card>
      ) : (
        <Card title="طلب الانضمام">
          {player?.kicked_at && <Notice tone="red">تم طردك من نادي AVENGERS{player.kick_reason ? `: ${player.kick_reason}` : ''}. تقدر ترسل طلب انضمام جديد، والإدارة تقرر.</Notice>}
          {player && !player.kicked_at && player.status === 'suspended' && <Notice tone="red">عضويتك معلّقة حالياً — تواصل مع الإدارة.</Notice>}
          {last?.status === 'rejected' && <Notice tone="red">تم رفض طلبك السابق{last.review_note ? `: ${last.review_note}` : ''}. يمكنك التقديم مجدداً.</Notice>}
          <form className="form mt-3" onSubmit={submit}>
            <Field label="اسم اللاعب"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required minLength={2} /></Field>
            <Field label="معرفك في FC 27" hint="اسم الحساب داخل اللعبة (PSN / Xbox / EA ID)"><Input dir="ltr" value={f.fc_id} onChange={e => setF({ ...f, fc_id: e.target.value })} required minLength={2} /></Field>
            <div className="grid g2">
              <Field label="المركز الأساسي">
                <Select value={f.primary_position} onChange={e => setF({ ...f, primary_position: e.target.value })}>
                  {POSITIONS.map(([k, l]) => <option key={k} value={k}>{l} ({k})</option>)}
                </Select>
              </Field>
              <Field label="المركز الثانوي">
                <Select value={f.secondary_position} onChange={e => setF({ ...f, secondary_position: e.target.value })}>
                  <option value="">—</option>
                  {POSITIONS.map(([k, l]) => <option key={k} value={k}>{l} ({k})</option>)}
                </Select>
              </Field>
            </div>
            <Field label="معلومات إضافية (اختياري)"><Textarea value={f.extra_info} onChange={e => setF({ ...f, extra_info: e.target.value })} placeholder="خبرتك، أوقات تواجدك، أندية سابقة…" /></Field>
            <Button loading={busy === 'send'} type="submit">إرسال الطلب</Button>
          </form>
        </Card>
      )}
      <button onClick={signOut} className="muted small" style={{ background: 'none', border: 0, cursor: 'pointer', font: 'inherit' }}>تسجيل الخروج</button>
    </div>
  );
}
