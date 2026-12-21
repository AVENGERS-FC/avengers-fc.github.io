'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useSeasons } from '@/lib/data';
import { AWARD_CATEGORIES, posLabel } from '@/lib/constants';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader, Select, Tabs, q, useAction, useData } from '@/components/ui';

const DEF = ['CB', 'LB', 'RB', 'CDM'];

/** يقترح الفائز لكل جائزة من البيانات المعتمدة للموسم */
function suggest(stats: any[], pts: any[], ratings: any[], players: any[]) {
  const P = (id: string) => players.find(p => p.id === id);
  const top = (rows: any[], score: (r: any) => number, filter: (r: any) => boolean = () => true) => {
    const r = rows.filter(filter).map(x => ({ ...x, score: score(x) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score)[0];
    return r ? { player_id: r.player_id, value: r.score } : null;
  };
  const improved = (() => {
    const by = new Map<string, number[]>();
    ratings.forEach(r => by.set(r.player_id, [...(by.get(r.player_id) || []), Number(r.rating)]));
    let best: any = null;
    by.forEach((arr, pid) => {
      if (arr.length < 4) return;
      const h = Math.floor(arr.length / 2);
      const d = arr.slice(h).reduce((a, b) => a + b, 0) / (arr.length - h) - arr.slice(0, h).reduce((a, b) => a + b, 0) / h;
      if (d > 0 && (!best || d > best.value)) best = { player_id: pid, value: Number(d.toFixed(2)) };
    });
    return best;
  })();
  return {
    best_player: top(pts, r => r.points),
    top_scorer: top(stats, r => r.goals),
    best_playmaker: top(stats, r => r.assists * 3 + r.passes * 0.1),
    best_defender: top(stats, r => r.tackles, r => DEF.includes(P(r.player_id)?.primary_position)),
    best_goalkeeper: top(stats, r => r.saves + r.clean_sheets * 3, r => P(r.player_id)?.primary_position === 'GK'),
    most_improved: improved,
    most_appearances: top(stats, r => r.appearances),
  } as Record<string, { player_id: string; value: number } | null>;
}

export default function AwardsPage() {
  const { isAdmin } = useAuth();
  const { seasons, season, setSeason } = useSeasons();
  const [tab, setTab] = useState<'current' | 'archive'>('current');
  const [choice, setChoice] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const sid = season === 'all' ? seasons.find(s => s.is_current)?.id || seasons[0]?.id : season;

  const { data, loading, error, reload } = useData(async () => {
    if (!sid) return null;
    const [awards, archive, stats, pts, ratings, players] = await Promise.all([
      q<any[]>(supabase.from('awards').select('*, players(id,name,avatar_url,primary_position)').eq('season_id', sid)),
      q<any[]>(supabase.from('awards').select('*, players(id,name,avatar_url), seasons(name)').eq('is_archived', true).order('created_at', { ascending: false })),
      q<any[]>(supabase.from('v_player_season_stats').select('*').eq('season_id', sid)),
      q<any[]>(supabase.from('v_player_points').select('*').eq('season_id', sid)),
      isAdmin ? q<any[]>(supabase.from('player_ratings').select('player_id, rating, matches!inner(season_id, scheduled_at, is_approved)').eq('matches.season_id', sid).eq('matches.is_approved', true).order('created_at')) : Promise.resolve([]),
      q<any[]>(supabase.from('players').select('id,name,primary_position,avatar_url').order('name')),
    ]);
    return { awards, archive, stats, pts, players, sug: isAdmin ? suggest(stats, pts, ratings, players) : {} };
  }, [sid, isAdmin]);

  async function saveAward(cat: string, existing: any) {
    const pid = choice[cat] || existing?.player_id || data?.sug[cat]?.player_id;
    if (!pid) return;
    const st = data!.stats.find(s => s.player_id === pid);
    const pt = data!.pts.find(s => s.player_id === pid);
    const snap = { appearances: st?.appearances || 0, goals: st?.goals || 0, assists: st?.assists || 0, tackles: st?.tackles || 0, saves: st?.saves || 0, points: pt?.points || 0 };
    if (await run(cat, async () => supabase.from('awards').upsert({ season_id: sid, category: cat, player_id: pid, stats_snapshot: snap, is_approved: false }, { onConflict: 'season_id,category' }), 'تم الحفظ — بانتظار الاعتماد')) reload();
  }

  const seasonName = seasons.find(s => s.id === sid)?.name;
  return (
    <div>
      <PageHeader title="جوائز نهاية الموسم" subtitle={seasonName}
        actions={<Select value={sid || ''} onChange={e => setSeason(e.target.value)} style={{ width: 'auto', minHeight: 40 }}>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>} />
      <Tabs tabs={[['current', 'جوائز الموسم'], ['archive', 'الأرشيف']]} value={tab} onChange={setTab} />
      <ErrorBox error={error} retry={reload} />
      {!sid ? <Card><Empty title="لا توجد مواسم" text={isAdmin ? 'أنشئ موسماً من لوحة الإدارة' : undefined} /></Card>
        : loading || !data ? <Loading /> : tab === 'archive' ? (
          data!.archive.length ? <div className="grid g3">{data!.archive.map(a => (
            <div key={a.id} className="card award-card"><span className="muted small">{a.seasons?.name}</span><b className="gold">{AWARD_CATEGORIES[a.category]}</b>
              <Avatar src={a.players?.avatar_url} name={a.players?.name} size={56} /><b>{a.players?.name}</b></div>))}</div>
            : <Card><Empty title="الأرشيف فارغ" /></Card>
        ) : (
          <div className="grid g3">
            {Object.entries(AWARD_CATEGORIES).map(([cat, label]) => {
              const a = data!.awards.find(x => x.category === cat);
              const s = data!.sug[cat];
              if (!isAdmin && !a) return null;
              return (
                <div key={cat} className="card award-card">
                  <span style={{ fontSize: 30 }}>🏆</span>
                  <b className="gold">{label}</b>
                  {a ? (<>
                    <Link href={`/player?id=${a.player_id}`} className="col" style={{ alignItems: 'center', gap: 6 }}>
                      <Avatar src={a.players?.avatar_url} name={a.players?.name} size={72} /><h2>{a.players?.name}</h2>
                      <span className="muted small">{posLabel(a.players?.primary_position)} · {seasonName}</span>
                    </Link>
                    {a.stats_snapshot && <div className="row gap-2 wrap small" style={{ justifyContent: 'center' }}>
                      <Badge>{a.stats_snapshot.appearances} مباراة</Badge><Badge>{a.stats_snapshot.goals} هدف</Badge><Badge tone="gold">{a.stats_snapshot.points} نقطة</Badge></div>}
                    <div className="row gap-2">{a.is_approved ? <Badge tone="green">معتمدة</Badge> : <Badge tone="gold">بانتظار الاعتماد</Badge>}{a.is_archived && <Badge>مؤرشفة</Badge>}</div>
                  </>) : <p className="muted small">لم تُحدّد بعد</p>}
                  {isAdmin && (
                    <div className="col gap-2" style={{ width: '100%', zIndex: 1 }}>
                      {s && <p className="small muted">المقترح حسب البيانات: <b>{data!.players.find(p => p.id === s.player_id)?.name}</b> ({s.value})</p>}
                      <Select value={choice[cat] || a?.player_id || s?.player_id || ''} onChange={e => setChoice({ ...choice, [cat]: e.target.value })}>
                        <option value="">اختر لاعباً…</option>{data!.players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </Select>
                      <div className="row gap-2 wrap" style={{ justifyContent: 'center' }}>
                        <Button small variant="ghost" loading={busy === cat} onClick={() => saveAward(cat, a)}>حفظ</Button>
                        {a && !a.is_approved && <Button small onClick={async () => { if (await run('ap' + cat, async () => supabase.from('awards').update({ is_approved: true }).eq('id', a.id), 'تم اعتماد الجائزة')) reload(); }}>اعتماد</Button>}
                        {a && <Button small variant="outline" onClick={async () => { if (await run('ar' + cat, async () => supabase.from('awards').update({ is_archived: !a.is_archived }).eq('id', a.id), a.is_archived ? 'أزيلت من الأرشيف' : 'تمت الأرشفة')) reload(); }}>{a.is_archived ? 'إلغاء الأرشفة' : 'أرشفة'}</Button>}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {!isAdmin && !data!.awards.length && <Card className="span2"><Empty title="لم تُعلن جوائز هذا الموسم بعد" /></Card>}
          </div>
        )}
    </div>
  );
}
