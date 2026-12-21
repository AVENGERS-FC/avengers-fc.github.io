'use client';
import { Fragment, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtMoney } from '@/lib/format';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Notice, PageHeader, Select, Stat, Textarea, q, useAction, useData } from '@/components/ui';

export default function ContractsPage() {
  const { canContracts } = useAuth();
  const [form, setForm] = useState<any>(null);
  const [pay, setPay] = useState<any>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { busy, run } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    if (!canContracts) return null;
    const [contracts, payments, players] = await Promise.all([
      q<any[]>(supabase.from('v_contract_balances').select('*').order('ends_on')),
      q<any[]>(supabase.from('payments').select('*').order('paid_on', { ascending: false })),
      q<any[]>(supabase.from('players').select('id,name').order('name')),
    ]);
    return { contracts, payments, players };
  }, [canContracts]);

  // الحماية الفعلية في قاعدة البيانات (RLS)؛ هذا فقط لعرض رسالة واضحة
  if (!canContracts) return <Notice tone="red">هذه الصفحة مخصصة للإدارة المخوّلة بإدارة العقود فقط.</Notice>;
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const { contracts, payments, players } = data!;
  const total = contracts.reduce((a, c) => a + Number(c.total_value), 0);
  const paid = contracts.reduce((a, c) => a + Number(c.paid), 0);
  const remaining = contracts.reduce((a, c) => a + Number(c.remaining), 0);
  const expiring = contracts.filter(c => !c.paused_at && c.days_left >= 0 && c.days_left <= 30);

  return (
    <div className="stack">
      <PageHeader title="العقود والمستحقات" subtitle="🔒 سرّي — للإدارة المخوّلة فقط" actions={<Button onClick={() => setForm({ player_id: '', starts_on: '', ends_on: '', total_value: '', remaining_override: '', currency: 'SAR', notes: '' })}>+ عقد جديد</Button>} />
      {expiring.length > 0 && <Notice tone="gold">⏰ {expiring.length} عقد ينتهي خلال 30 يوماً: {expiring.map(c => `${c.player_name} (${c.days_left} يوم)`).join('، ')}</Notice>}
      <div className="grid g4">
        <Stat label="عدد العقود" value={contracts.length} />
        <Stat label="إجمالي القيمة" value={fmtMoney(total)} />
        <Stat label="المدفوع" value={fmtMoney(paid)} tone="green" />
        <Stat label="المتبقي" value={fmtMoney(remaining)} tone="gold" />
      </div>
      <Card>
        {contracts.length ? <div className="table-wrap"><table className="table">
          <thead><tr><th>اللاعب</th><th>المدة</th><th className="num">القيمة</th><th className="num">المدفوع</th><th className="num">المتبقي</th><th>الحالة</th><th /></tr></thead>
          <tbody>{contracts.map(c => (<Fragment key={c.id}>
            <tr>
              <td><b>{c.player_name}</b></td>
              <td className="small">{fmtDate(c.starts_on)} ← {fmtDate(c.ends_on)}</td>
              <td className="num">{fmtMoney(c.total_value, c.currency)}</td>
              <td className="num" style={{ color: 'var(--green)' }}>{fmtMoney(c.paid, c.currency)}</td>
              <td className="num gold">{fmtMoney(c.remaining, c.currency)}</td>
              <td>{c.paused_at ? <Badge tone="blue">⏸️ موقوف منذ {fmtDate(c.paused_at)} · باقي {c.days_left} يوم</Badge>
                : c.days_left < 0 ? <Badge tone="red">منتهٍ</Badge> : c.days_left <= 30 ? <Badge tone="gold">ينتهي خلال {c.days_left} يوم</Badge> : <Badge tone="green">ساري</Badge>}
                {c.paused_days > 0 && <div className="muted small">أوقف {c.paused_days} يوم سابقاً</div>}</td>
              <td><div className="row gap-1">
                <Button small onClick={() => setPay({ contract_id: c.id, amount: '', paid_on: new Date().toISOString().slice(0, 10), note: '' })}>+ دفعة</Button>
                {c.paused_at
                  ? <Button small variant="outline" loading={busy === 'r' + c.id} onClick={async () => {
                      if (confirm(`استكمال عقد ${c.player_name}؟ الأيام الموقوفة تنضاف لنهاية العقد.`) && await run('r' + c.id, async () => supabase.rpc('resume_contract', { cid: c.id }), 'تم الاستكمال — انضافت أيام الإيقاف لنهاية العقد')) reload();
                    }}>▶️ استكمال</Button>
                  : <Button small variant="ghost" loading={busy === 'p' + c.id} onClick={async () => {
                      if (confirm(`إيقاف عقد ${c.player_name} مؤقتاً؟ أيام العقد تتوقف لين تضغط استكمال.`) && await run('p' + c.id, async () => supabase.rpc('pause_contract', { cid: c.id }), 'تم إيقاف العقد ⏸️')) reload();
                    }}>⏸️ إيقاف</Button>}
                <Button small variant="ghost" onClick={() => setOpen(open === c.id ? null : c.id)}>السجل</Button>
                <Button small variant="ghost" onClick={() => setForm({ ...c, remaining_override: c.remaining_override ?? '' })}>تعديل</Button>
              </div></td>
            </tr>
            {open === c.id && <tr><td colSpan={7}>
              {c.notes && <p className="small muted" style={{ marginBottom: 8 }}>📝 {c.notes}</p>}
              {payments.filter(p => p.contract_id === c.id).map(p => (
                <div key={p.id} className="row between small" style={{ padding: '4px 0' }}><span>{fmtDate(p.paid_on)} {p.note ? `— ${p.note}` : ''}</span>
                  <span className="row gap-2"><b className="num">{fmtMoney(p.amount, c.currency)}</b>
                    <button className="muted" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={async () => { if (confirm('حذف الدفعة؟') && await run('dp', async () => supabase.from('payments').delete().eq('id', p.id), 'تم الحذف')) reload(); }}>✕</button></span></div>
              ))}
              {!payments.some(p => p.contract_id === c.id) && <p className="muted small">لا توجد دفعات.</p>}
            </td></tr>}
          </Fragment>))}</tbody></table></div> : <Empty title="لا توجد عقود" />}
      </Card>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'تعديل العقد' : 'عقد جديد'}>
        {form && <form className="form" onSubmit={async e => {
          e.preventDefault();
          const row = { player_id: form.player_id, starts_on: form.starts_on, ends_on: form.ends_on, total_value: Number(form.total_value), currency: form.currency, notes: form.notes || null,
            remaining_override: form.remaining_override === '' || form.remaining_override == null ? null : Number(form.remaining_override) };
          if (await run('save', async () => form.id ? supabase.from('contracts').update(row).eq('id', form.id) : supabase.from('contracts').insert(row), 'تم الحفظ')) { setForm(null); reload(); }
        }}>
          <Field label="اللاعب"><Select value={form.player_id} onChange={e => setForm({ ...form, player_id: e.target.value })} required disabled={!!form.id}>
            <option value="">اختر…</option>{players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <div className="grid g2">
            <Field label="بداية العقد"><Input type="date" value={form.starts_on} onChange={e => setForm({ ...form, starts_on: e.target.value })} required /></Field>
            <Field label="نهاية العقد"><Input type="date" value={form.ends_on} onChange={e => setForm({ ...form, ends_on: e.target.value })} required /></Field>
            <Field label="قيمة العقد"><Input type="number" min={0} step="0.01" value={form.total_value} onChange={e => setForm({ ...form, total_value: e.target.value })} required /></Field>
            <Field label="المتبقي (اختياري)" hint="اكتب أي رقم. لو تركته فاضي ينحسب تلقائياً: القيمة − المدفوع">
              <Input type="number" min={0} step="0.01" value={form.remaining_override} placeholder="تلقائي" onChange={e => setForm({ ...form, remaining_override: e.target.value })} /></Field>
            <Field label="العملة"><Select value={form.currency} onChange={e => setForm({ ...form, currency: e.target.value })}>{['SAR', 'USD', 'AED', 'KWD', 'EUR'].map(c => <option key={c}>{c}</option>)}</Select></Field>
          </div>
          <Field label="ملاحظات الإدارة"><Textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} /></Field>
          <div className="row gap-2"><Button loading={busy === 'save'} type="submit">حفظ</Button>
            {form.id && <Button type="button" variant="danger" onClick={async () => { if (confirm('حذف العقد وكل دفعاته؟') && await run('del', async () => supabase.from('contracts').delete().eq('id', form.id), 'تم الحذف')) { setForm(null); reload(); } }}>حذف</Button>}</div>
        </form>}
      </Modal>
      <Modal open={!!pay} onClose={() => setPay(null)} title="تسجيل دفعة">
        {pay && <form className="form" onSubmit={async e => {
          e.preventDefault();
          // إذا المتبقي مكتوب يدوياً، الدفعة تنقص منه
          const c = contracts.find(x => x.id === pay.contract_id);
          if (await run('pay', async () => {
            const r = await supabase.from('payments').insert({ ...pay, amount: Number(pay.amount), note: pay.note || null });
            if (r.error || c?.remaining_override == null) return r;
            return supabase.from('contracts').update({ remaining_override: Math.max(0, Number(c.remaining_override) - Number(pay.amount)) }).eq('id', c.id);
          }, 'تم تسجيل الدفعة')) { setPay(null); reload(); }
        }}>
          <Field label="المبلغ"><Input type="number" min={0.01} step="0.01" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} required /></Field>
          <Field label="تاريخ الدفع"><Input type="date" value={pay.paid_on} onChange={e => setPay({ ...pay, paid_on: e.target.value })} required /></Field>
          <Field label="ملاحظة"><Input value={pay.note} onChange={e => setPay({ ...pay, note: e.target.value })} /></Field>
          <Button loading={busy === 'pay'} type="submit">حفظ</Button>
        </form>}
      </Modal>
    </div>
  );
}
