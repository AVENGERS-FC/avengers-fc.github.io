'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { AWARD_CATEGORIES } from '@/lib/constants';
import { fmtDate } from '@/lib/format';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Logo, Modal, PageHeader, Select, Textarea, q, useAction, useData } from '@/components/ui';

const KINDS: Record<string, string> = { champion: '🏆 أبطال المواسم', achievement: '🎖️ الإنجازات والبطولات', legend: '⭐ أساطير النادي', record: '📈 الأرقام القياسية' };

export default function HallOfFame() {
  const { isAdmin } = useAuth();
  const [add, setAdd] = useState(false);
  const [f, setF] = useState<any>({ kind: 'achievement', title: '', description: '', season_id: '', player_id: '', happened_on: '' });
  const { busy, run } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    const [entries, awards, tours, seasons, players, stats, matches] = await Promise.all([
      q<any[]>(supabase.from('hall_of_fame').select('*, seasons(name), players(id,name,avatar_url)').order('happened_on', { ascending: false, nullsFirst: false })),
      q<any[]>(supabase.from('awards').select('*, seasons(name), players(id,name,avatar_url)').eq('is_approved', true).order('created_at', { ascending: false })),
      q<any[]>(supabase.from('tournaments').select('*, seasons(name)').eq('is_achievement', true).order('ends_on', { ascending: false })),
      q<any[]>(supabase.from('seasons').select('*').order('starts_on', { ascending: false })),
      q<any[]>(supabase.from('players').select('id,name,avatar_url').order('name')),
      q<any[]>(supabase.from('v_player_season_stats').select('player_id,name,avatar_url,goals,appearances,motm')),
      q<any[]>(supabase.from('matches').select('opponent,our_score,their_score,scheduled_at').eq('is_approved', true)),
    ]);
    // أرقام قياسية محسوبة تلقائياً من السجل الكامل
    const totals = new Map<string, any>();
    stats.forEach(s => { const t = totals.get(s.player_id) || { name: s.name, avatar_url: s.avatar_url, id: s.player_id, goals: 0, apps: 0, motm: 0 }; t.goals += s.goals; t.apps += s.appearances; t.motm += s.motm; totals.set(s.player_id, t); });
    const all = [...totals.values()];
    const best = (k: string) => all.sort((a, b) => b[k] - a[k])[0];
    const bigWin = [...matches].sort((a, b) => (b.our_score - b.their_score) - (a.our_score - a.their_score))[0];
    const auto = [
      best('goals')?.goals > 0 && { label: 'الهداف التاريخي', p: best('goals'), v: `${best('goals').goals} هدف` },
      best('apps')?.apps > 0 && { label: 'الأكثر مشاركة تاريخياً', p: best('apps'), v: `${best('apps').apps} مباراة` },
      best('motm')?.motm > 0 && { label: 'الأكثر تتويجاً بأفضل لاعب', p: best('motm'), v: `${best('motm').motm} مرة` },
    ].filter(Boolean) as any[];
    return { entries, awards, tours, seasons, players, auto, bigWin, total: matches.length };
  }, []);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const d = data!;
  const empty = !d.entries.length && !d.awards.length && !d.tours.length && !d.auto.length;

  return (
    <div className="stack">
      <PageHeader title="قاعة الإنجازات" subtitle="Hall of Fame — تاريخ نادي AVENGERS" actions={isAdmin && <Button onClick={() => setAdd(true)}>+ إضافة</Button>} />
      <section className="card hero center col" style={{ alignItems: 'center', gap: 8 }}>
        <Logo size={84} /><h2 style={{ letterSpacing: 4 }}>AVENGERS</h2>
        <p className="muted small">{d.total} مباراة معتمدة · {d.seasons.length} موسم · {d.tours.length} إنجاز في البطولات</p>
      </section>
      {empty && <Card><Empty title="التاريخ يبدأ الآن" text="ستظهر هنا الإنجازات والجوائز والأرقام القياسية" /></Card>}

      {(d.auto.length > 0 || d.bigWin) && (
        <Card title="📈 الأرقام القياسية">
          <div className="grid g3">
            {d.auto.map((r: any) => (
              <Link key={r.label} href={`/player?id=${r.p.id}`} className="stat row gap-3"><Avatar src={r.p.avatar_url} name={r.p.name} size={44} />
                <div><div className="muted small">{r.label}</div><b>{r.p.name}</b><div className="gold small">{r.v}</div></div></Link>
            ))}
            {d.bigWin && d.bigWin.our_score > d.bigWin.their_score && (
              <div className="stat"><div className="muted small">أكبر انتصار</div><b className="num">{d.bigWin.our_score} - {d.bigWin.their_score}</b><div className="gold small">ضد {d.bigWin.opponent} · {fmtDate(d.bigWin.scheduled_at)}</div></div>
            )}
          </div>
        </Card>
      )}

      {d.tours.length > 0 && (
        <Card title="🏆 البطولات والإنجازات">
          <div className="list">{d.tours.map(t => (
            <Link key={t.id} href={`/tournament?id=${t.id}`} className="list-item"><span style={{ fontSize: 24 }}>🏆</span>
              <div className="grow"><b>{t.name}</b><div className="muted small">{t.seasons?.name || ''} {t.ends_on ? `· ${fmtDate(t.ends_on)}` : ''}</div></div>
              {t.result && <Badge tone="gold">{t.result}</Badge>}</Link>))}</div>
        </Card>
      )}

      {Object.entries(KINDS).map(([k, label]) => {
        const list = d.entries.filter(e => e.kind === k);
        return list.length > 0 && (
          <Card key={k} title={label}>
            <div className="list">{list.map(e => (
              <div key={e.id} className="list-item">
                {e.players ? <Avatar src={e.players.avatar_url} name={e.players.name} size={40} /> : <Logo size={36} />}
                <div className="grow"><b>{e.title}</b>{e.description && <div className="muted small">{e.description}</div>}
                  <div className="small gold">{[e.players?.name, e.seasons?.name, e.happened_on && fmtDate(e.happened_on)].filter(Boolean).join(' · ')}</div></div>
                {isAdmin && <Button small variant="danger" onClick={async () => { if (confirm('حذف؟') && await run('d', async () => supabase.from('hall_of_fame').delete().eq('id', e.id), 'تم الحذف')) reload(); }}>حذف</Button>}
              </div>))}</div>
          </Card>
        );
      })}

      {d.awards.length > 0 && (
        <Card title="🏅 الجوائز السابقة">
          <div className="grid g3">{d.awards.map(a => (
            <Link key={a.id} href={`/player?id=${a.player_id}`} className="stat row gap-3"><Avatar src={a.players?.avatar_url} name={a.players?.name} size={44} />
              <div><b className="gold small">{AWARD_CATEGORIES[a.category]}</b><div>{a.players?.name}</div><div className="muted small">{a.seasons?.name}</div></div></Link>
          ))}</div>
        </Card>
      )}

      <Modal open={add} onClose={() => setAdd(false)} title="إضافة إلى قاعة الإنجازات">
        <form className="form" onSubmit={async e => {
          e.preventDefault();
          if (await run('add', async () => supabase.from('hall_of_fame').insert({ kind: f.kind, title: f.title, description: f.description || null, season_id: f.season_id || null, player_id: f.player_id || null, happened_on: f.happened_on || null }), 'تمت الإضافة')) { setAdd(false); reload(); }
        }}>
          <Field label="النوع"><Select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Field label="العنوان"><Input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} required /></Field>
          <Field label="الوصف"><Textarea value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
          <div className="grid g3">
            <Field label="الموسم"><Select value={f.season_id} onChange={e => setF({ ...f, season_id: e.target.value })}><option value="">—</option>{d.seasons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
            <Field label="اللاعب"><Select value={f.player_id} onChange={e => setF({ ...f, player_id: e.target.value })}><option value="">—</option>{d.players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            <Field label="التاريخ"><Input type="date" value={f.happened_on} onChange={e => setF({ ...f, happened_on: e.target.value })} /></Field>
          </div>
          <Button loading={busy === 'add'} type="submit">إضافة</Button>
        </form>
      </Modal>
    </div>
  );
}
