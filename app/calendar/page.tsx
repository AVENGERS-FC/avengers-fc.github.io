'use client';
import { useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { fmtTime, fromLocalInput } from '@/lib/format';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Textarea, q, useAction, useData } from '@/components/ui';
import { MatchCard } from '@/components/MatchCard';

const DAYS = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export default function CalendarPage() {
  const { isAdmin, player } = useAuth();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [sel, setSel] = useState(() => key(new Date()));
  const [adding, setAdding] = useState(false);
  const [tr, setTr] = useState({ title: 'تدريب', scheduled_at: '', notes: '' });
  const { busy, run } = useAction();

  const from = new Date(cursor.getFullYear(), cursor.getMonth(), 1 - cursor.getDay());
  const to = new Date(from); to.setDate(from.getDate() + 42);
  const { data, loading, error, reload } = useData(async () => {
    const [matches, trainings, att, players] = await Promise.all([
      q<any[]>(supabase.from('matches').select('*').gte('scheduled_at', from.toISOString()).lt('scheduled_at', to.toISOString()).order('scheduled_at')),
      q<any[]>(supabase.from('trainings').select('*').gte('scheduled_at', from.toISOString()).lt('scheduled_at', to.toISOString()).order('scheduled_at')),
      q<any[]>(supabase.from('attendance').select('*').not('training_id', 'is', null)),
      q<any[]>(supabase.from('players').select('id,name').eq('status', 'active')),
    ]);
    return { matches, trainings, att, players };
  }, [cursor.getTime()]);

  const byDay = useMemo(() => {
    const m = new Map<string, { matches: any[]; trainings: any[] }>();
    const get = (k: string) => m.get(k) || (m.set(k, { matches: [], trainings: [] }), m.get(k)!);
    data?.matches.forEach(x => get(key(new Date(x.scheduled_at))).matches.push(x));
    data?.trainings.forEach(x => get(key(new Date(x.scheduled_at))).trainings.push(x));
    return m;
  }, [data]);

  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(from); d.setDate(from.getDate() + i); return d; });
  const today = key(new Date());
  const day = byDay.get(sel);
  const monthName = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { month: 'long', year: 'numeric' }).format(cursor);

  async function respond(trainingId: string, status: string) {
    const mine = data?.att.find(a => a.training_id === trainingId && a.player_id === player?.id);
    if (await run(status + trainingId, async () => supabase.from('attendance').upsert(
      mine ? { id: mine.id, training_id: trainingId, player_id: player!.id, status } : { training_id: trainingId, player_id: player!.id, status }), 'تم تسجيل ردّك')) reload();
  }

  return (
    <div className="stack">
      <PageHeader title="التقويم والحضور" subtitle="مواعيد المباريات والبطولات والتدريبات"
        actions={isAdmin && <Button onClick={() => setAdding(true)}>+ تدريب</Button>} />
      <ErrorBox error={error} retry={reload} />
      <Card>
        <div className="row between" style={{ marginBottom: 12 }}>
          <Button small variant="ghost" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}>→ السابق</Button>
          <h2>{monthName}</h2>
          <Button small variant="ghost" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>التالي ←</Button>
        </div>
        {loading && !data ? <Loading /> : (
          <div className="cal">
            {DAYS.map(d => <div key={d} className="cal-h">{d}</div>)}
            {cells.map(d => { const k = key(d); const ev = byDay.get(k); return (
              <button key={k} onClick={() => setSel(k)} className={`cal-d ${d.getMonth() !== cursor.getMonth() ? 'out' : ''} ${k === today ? 'today' : ''} ${k === sel ? 'sel' : ''}`} style={{ font: 'inherit', color: 'inherit', textAlign: 'start' }}>
                <span className="num">{d.getDate()}</span>
                {ev?.matches.map(m => <span key={m.id} className="cal-ev" title={m.opponent} />)}
                {ev?.trainings.map(t => <span key={t.id} className="cal-ev tr" title={t.title} />)}
              </button>
            ); })}
          </div>
        )}
        <div className="row gap-3 mt-3 small muted"><span className="row gap-1"><span className="cal-ev" style={{ width: 14 }} /> مباراة</span><span className="row gap-1"><span className="cal-ev tr" style={{ width: 14 }} /> تدريب</span></div>
      </Card>

      <Card title="أحداث اليوم المحدد">
        {!day || (!day.matches.length && !day.trainings.length) ? <Empty title="لا أحداث في هذا اليوم" /> : (
          <div className="col gap-3">
            {day.matches.map(m => <MatchCard key={m.id} m={m} />)}
            {day.trainings.map(t => {
              const list = data!.att.filter(a => a.training_id === t.id);
              const mine = list.find(a => a.player_id === player?.id);
              const confirmed = list.filter(a => a.status === 'confirmed').map(a => data!.players.find(p => p.id === a.player_id)?.name).filter(Boolean);
              return (
                <div key={t.id} className="match-card" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  <div className="row between"><b>🏃 {t.title}</b><Badge tone="blue">{fmtTime(t.scheduled_at)}</Badge></div>
                  {t.notes && <p className="muted small">{t.notes}</p>}
                  {player && new Date(t.scheduled_at) > new Date() && (
                    <div className="row gap-2 wrap">
                      {([['confirmed', '✓ حاضر'], ['maybe', 'ربما'], ['declined', '✕ معتذر']] as const).map(([k, l]) => (
                        <Button key={k} small variant={mine?.status === k ? 'gold' : 'ghost'} loading={busy === k + t.id} onClick={() => respond(t.id, k)}>{l}</Button>
                      ))}
                    </div>
                  )}
                  <p className="small"><b className="gold">{confirmed.length}</b> أكدوا الحضور{confirmed.length ? `: ${confirmed.join('، ')}` : ''}</p>
                  {isAdmin && <p className="small muted">لم يردّوا: {data!.players.filter(p => !list.some(a => a.player_id === p.id)).map(p => p.name).join('، ') || '—'}</p>}
                  {isAdmin && <Button small variant="danger" onClick={async () => { if (confirm('حذف التدريب؟') && await run('d' + t.id, async () => supabase.from('trainings').delete().eq('id', t.id), 'تم الحذف')) reload(); }}>حذف التدريب</Button>}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal open={adding} onClose={() => setAdding(false)} title="إضافة تدريب">
        <form className="form" onSubmit={async e => {
          e.preventDefault();
          if (await run('add', async () => supabase.from('trainings').insert({ title: tr.title, scheduled_at: fromLocalInput(tr.scheduled_at), notes: tr.notes || null }), 'تمت إضافة التدريب')) { setAdding(false); reload(); }
        }}>
          <Field label="العنوان"><Input value={tr.title} onChange={e => setTr({ ...tr, title: e.target.value })} required /></Field>
          <Field label="الموعد"><Input type="datetime-local" value={tr.scheduled_at} onChange={e => setTr({ ...tr, scheduled_at: e.target.value })} required /></Field>
          <Field label="ملاحظات"><Textarea value={tr.notes} onChange={e => setTr({ ...tr, notes: e.target.value })} /></Field>
          <Button loading={busy === 'add'} type="submit">إضافة</Button>
        </form>
      </Modal>
    </div>
  );
}
