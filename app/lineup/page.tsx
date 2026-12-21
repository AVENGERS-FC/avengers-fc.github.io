'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { FORMATIONS, posLabel } from '@/lib/constants';
import { fmtDateTime } from '@/lib/format';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, q, useAction, useData } from '@/components/ui';

type Slot = { slot: number; label: string; x: number; y: number; player_id: string | null };
const build = (f: string, prev: Slot[] = []): Slot[] => FORMATIONS[f].map(([label, x, y], i) => ({ slot: i, label, x, y, player_id: prev[i]?.player_id ?? null }));

export default function Page() { return <Suspense fallback={<Loading />}><LineupPage /></Suspense>; }

const ATT: Record<string, { label: string; tone: 'green' | 'red' | 'gold' | 'muted'; mark: string }> = {
  confirmed: { label: 'حاضر', tone: 'green', mark: '✓' },
  declined: { label: 'غائب', tone: 'red', mark: '✕' },
  maybe: { label: 'ربما', tone: 'gold', mark: '?' },
};

function LineupPage() {
  const { isAdmin, player: me } = useAuth();
  const wantedId = useSearchParams().get('id');
  const { busy, run } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    const [lineups, players, matches] = await Promise.all([
      q<any[]>(supabase.from('lineups').select('*').order('updated_at', { ascending: false })),
      q<any[]>(supabase.from('players').select('*').eq('status', 'active').order('name')),
      q<any[]>(supabase.from('matches').select('id,opponent,scheduled_at').in('status', ['upcoming', 'live']).order('scheduled_at')),
    ]);
    const ids = matches.map(m => m.id);
    const att = ids.length ? await q<any[]>(supabase.from('attendance').select('*').in('match_id', ids)) : [];
    return { lineups, players, matches, att };
  }, []);

  const [cur, setCur] = useState<any>(null);
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    if (!data || cur) return;
    const inIt = (l: any, pid?: string) => !!pid && (l.slots?.some((s: Slot) => s.player_id === pid) || l.substitutes?.includes(pid));
    const upcoming = new Set(data.matches.map(m => m.id));
    const l = data.lineups.find(x => x.id === wantedId)
      || data.lineups.find(x => x.match_id && upcoming.has(x.match_id) && inIt(x, me?.id))
      || data.lineups.find(x => x.is_default) || data.lineups[0];
    setCur(l ? { ...l, slots: l.slots?.length ? l.slots : build(l.formation) } : { name: 'التشكيلة الأساسية', formation: '4-3-3', slots: build('4-3-3'), substitutes: [], match_id: null });
  }, [data, cur]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!cur) return <Loading />;
  const players = data!.players;
  const byId = (id: string | null) => players.find(p => p.id === id);
  const used = new Set<string>([...cur.slots.map((s: Slot) => s.player_id).filter(Boolean), ...cur.substitutes]);
  const match = cur.match_id ? data!.matches.find(m => m.id === cur.match_id) : null;
  const attOf = (pid: string | null) => (match && pid ? data!.att.find(a => a.match_id === match.id && a.player_id === pid) : null);
  const myRole = me && cur.id ? (cur.slots.some((s: Slot) => s.player_id === me.id) ? 'أساسي' : cur.substitutes.includes(me.id) ? 'احتياط' : null) : null;
  const myAtt = attOf(me?.id || null);
  const squad: { id: string; role: string }[] = [
    ...cur.slots.filter((s: Slot) => s.player_id).map((s: Slot) => ({ id: s.player_id as string, role: s.label })),
    ...cur.substitutes.map((id: string) => ({ id, role: 'احتياط' })),
  ];
  async function answer(status: 'confirmed' | 'declined') {
    if (!match || !me) return;
    const row: Record<string, unknown> = myAtt ? { id: myAtt.id, match_id: match.id, player_id: me.id, status } : { match_id: match.id, player_id: me.id, status };
    if (await run(status, async () => supabase.from('attendance').upsert(row), status === 'confirmed' ? 'تم تأكيد حضورك ✓' : 'تم تسجيل غيابك')) reload();
  }

  const assign = (pid: string | null) => {
    const slots = cur.slots.map((s: Slot) => (s.player_id === pid && pid ? { ...s, player_id: null } : s));
    slots[pick!] = { ...slots[pick!], player_id: pid };
    setCur({ ...cur, slots, substitutes: cur.substitutes.filter((x: string) => x !== pid) });
    setPick(null);
  };

  async function save(asNew = false) {
    const row = { name: cur.name, formation: cur.formation, slots: cur.slots, substitutes: cur.substitutes, match_id: cur.match_id || null, is_default: !!cur.is_default, updated_at: new Date().toISOString() };
    let saved: any;
    const ok = await run('save', async () => {
      if (row.is_default) await supabase.from('lineups').update({ is_default: false }).neq('id', cur.id || '00000000-0000-0000-0000-000000000000');
      const r = cur.id && !asNew ? await supabase.from('lineups').update(row).eq('id', cur.id).select().single() : await supabase.from('lineups').insert(row).select().single();
      if (r.error) throw r.error; saved = r.data;
    }, row.match_id ? 'تم حفظ التشكيلة وإشعار اللاعبين المختارين' : 'تم حفظ التشكيلة');
    if (ok) { setCur(saved); reload(); }
  }

  return (
    <div className="stack">
      <PageHeader title="التشكيلة" subtitle="ملعب النادي التفاعلي" actions={
        data!.lineups.length > 0 && (
          <Select value={cur.id || ''} onChange={e => { const l = data!.lineups.find(x => x.id === e.target.value); if (l) setCur({ ...l, slots: l.slots?.length ? l.slots : build(l.formation) }); }} style={{ width: 'auto', minHeight: 40 }}>
            {!cur.id && <option value="">تشكيلة جديدة</option>}
            {data!.lineups.map(l => <option key={l.id} value={l.id}>{l.name}{l.is_default ? ' ★' : ''}</option>)}
          </Select>
        )} />

      <div className="grid g2 stack-sm" style={{ alignItems: 'start' }}>
        <Card>
          <div className="pitch">
            <div className="pitch-line" /><div className="pitch-circle" /><div className="pitch-box top" /><div className="pitch-box bottom" />
            {cur.slots.map((s: Slot) => { const p = byId(s.player_id); return (
              <button key={s.slot} className={`slot ${p ? '' : 'slot-empty'} ${pick === s.slot ? 'slot-sel' : ''}`} style={{ left: `${s.x}%`, top: `${s.y}%` }}
                onClick={() => isAdmin && setPick(s.slot)} disabled={!isAdmin}>
                {(() => { const a = attOf(s.player_id); return match && p ? <span className={`slot-att slot-att-${a ? ATT[a.status].tone : 'muted'}`}>{a ? ATT[a.status].mark : '…'}</span> : null; })()}
                <span className="slot-dot">{p?.avatar_url ? <img src={p.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : p ? (p.shirt_number || p.name.slice(0, 2)) : s.label}</span>
                {p && <span className="slot-name">{p.name}</span>}
              </button>
            ); })}
          </div>
          {isAdmin && <p className="muted small center mt-2">اضغط على أي مركز لاختيار اللاعب</p>}
        </Card>

        <div className="stack">
          {match && myRole && (
            <Card title="تأكيد حضورك">
              <p className="small">أنت <b className="gold">{myRole}</b> في تشكيلة المباراة ضد <b>{match.opponent}</b> — {fmtDateTime(match.scheduled_at)}</p>
              <div className="row gap-2 wrap mt-2">
                <Button variant={myAtt?.status === 'confirmed' ? 'gold' : 'ghost'} loading={busy === 'confirmed'} onClick={() => answer('confirmed')}>✓ حاضر</Button>
                <Button variant={myAtt?.status === 'declined' ? 'danger' : 'ghost'} loading={busy === 'declined'} onClick={() => answer('declined')}>✕ غائب</Button>
              </div>
              {myAtt && <p className="muted small mt-2">ردّك الحالي: {ATT[myAtt.status].label}. تقدر تغيّره قبل المباراة.</p>}
            </Card>
          )}
          {match && cur.id && squad.length > 0 && (
            <Card title={`ردود اللاعبين (${squad.filter(x => attOf(x.id)?.status === 'confirmed').length}/${squad.length} حاضر)`}>
              <div className="list">{squad.map(x => { const p = byId(x.id); const a = attOf(x.id); return p && (
                <div key={x.id} className="list-item"><Avatar src={p.avatar_url} name={p.name} size={28} /><span className="grow">{p.name} <small className="muted">{x.role === 'احتياط' ? 'احتياط' : posLabel(x.role)}</small></span>
                  {a ? <Badge tone={ATT[a.status].tone}>{ATT[a.status].label}</Badge> : <Badge>لم يرد</Badge>}</div>
              ); })}</div>
            </Card>
          )}
          <Card title="الإعدادات">
            <div className="form">
              <Field label="اسم التشكيلة"><Input value={cur.name} onChange={e => setCur({ ...cur, name: e.target.value })} disabled={!isAdmin} /></Field>
              <div className="grid g2">
                <Field label="خطة اللعب"><Select value={cur.formation} disabled={!isAdmin} onChange={e => setCur({ ...cur, formation: e.target.value, slots: build(e.target.value, cur.slots) })}>
                  {Object.keys(FORMATIONS).map(f => <option key={f} value={f}>{f}</option>)}</Select></Field>
                <Field label="للمباراة"><Select value={cur.match_id || ''} disabled={!isAdmin} onChange={e => setCur({ ...cur, match_id: e.target.value || null })}>
                  <option value="">عامة</option>{data!.matches.map(m => <option key={m.id} value={m.id}>ضد {m.opponent} — {fmtDateTime(m.scheduled_at)}</option>)}</Select></Field>
              </div>
              {isAdmin && <label className="check"><input type="checkbox" checked={!!cur.is_default} onChange={e => setCur({ ...cur, is_default: e.target.checked })} /> التشكيلة الافتراضية</label>}
            </div>
          </Card>
          <Card title={`الاحتياط (${cur.substitutes.length})`}>
            {isAdmin ? (
              <div className="row wrap gap-2">
                {players.filter(p => !cur.slots.some((s: Slot) => s.player_id === p.id)).map(p => { const on = cur.substitutes.includes(p.id); return (
                  <button key={p.id} className={`tab ${on ? 'tab-active' : ''}`} onClick={() => setCur({ ...cur, substitutes: on ? cur.substitutes.filter((x: string) => x !== p.id) : [...cur.substitutes, p.id] })}>{p.name}</button>
                ); })}
              </div>
            ) : cur.substitutes.length ? <div className="list">{cur.substitutes.map((id: string) => { const p = byId(id); return p && <div key={id} className="list-item"><Avatar src={p.avatar_url} name={p.name} size={28} />{p.name}<small className="muted">{posLabel(p.primary_position)}</small></div>; })}</div>
              : <Empty title="لا يوجد احتياط" />}
          </Card>
          {isAdmin && (
            <div className="row gap-2 wrap">
              <Button loading={busy === 'save'} onClick={() => save(false)}>حفظ</Button>
              {cur.id && <Button variant="ghost" onClick={() => save(true)}>حفظ كنسخة جديدة</Button>}
              <Button variant="ghost" onClick={() => setCur({ name: 'تشكيلة جديدة', formation: '4-3-3', slots: build('4-3-3'), substitutes: [], match_id: null })}>+ جديدة</Button>
              {cur.id && <Button variant="danger" onClick={async () => { if (confirm('حذف التشكيلة؟') && await run('del', async () => supabase.from('lineups').delete().eq('id', cur.id), 'تم الحذف')) { setCur(null); reload(); } }}>حذف</Button>}
            </div>
          )}
        </div>
      </div>

      <Modal open={pick != null} onClose={() => setPick(null)} title={`اختيار لاعب — ${pick != null ? cur.slots[pick].label : ''}`}>
        <div className="list">
          <button className="list-item" style={{ background: 'none', border: 0, color: 'inherit', font: 'inherit', cursor: 'pointer' }} onClick={() => assign(null)}>✕ إفراغ المركز</button>
          {[...players].sort((a, b) => {
            const L = pick != null ? cur.slots[pick].label : '';
            const sc = (p: any) => (p.primary_position === L ? 0 : p.secondary_position === L ? 1 : 2);
            return sc(a) - sc(b);
          }).map(p => (
            <button key={p.id} className="list-item" style={{ background: 'none', border: 0, borderBottom: '1px solid var(--line)', color: 'inherit', font: 'inherit', cursor: 'pointer', textAlign: 'start' }} onClick={() => assign(p.id)}>
              <Avatar src={p.avatar_url} name={p.name} size={34} />
              <span className="grow"><b>{p.name}</b><div className="muted small">{posLabel(p.primary_position)}{p.secondary_position ? ` · ${posLabel(p.secondary_position)}` : ''}</div></span>
              {used.has(p.id) && <Badge>في التشكيلة</Badge>}
              {pick != null && p.primary_position === cur.slots[pick].label && <Badge tone="gold">مركزه</Badge>}
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}
