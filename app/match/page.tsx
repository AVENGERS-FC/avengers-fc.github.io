'use client';
import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { MATCH_STATUS, MATCH_TYPES, POINTS_KIND, posLabel } from '@/lib/constants';
import { fmtDateTime, resultOf, youtubeId } from '@/lib/format';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Field, Loading, Logo, Modal, Notice, Tabs, Textarea, q, useAction, useData } from '@/components/ui';
import { MatchForm } from '@/components/MatchForm';
import { StatsEditor, bestRatingOf, emptyRow, previewPoints, saveMatchStats, type StatRow } from '@/components/StatsEditor';
import { AnalysisPanel } from '@/components/AnalysisPanel';
import { ErrorCatcher } from '@/components/ErrorCatcher';
import { TeamStatsEditor, TeamStatsView, type TeamStatsRow } from '@/components/TeamStatsEditor';
import type { AnalysisDraft } from '@/lib/ai/engine';
import { LEG_LABEL, decideQualification, firstLegOf, type Leg } from '@/lib/cup';

export default function Page() {
  return <Suspense fallback={<Loading />}><MatchPage /></Suspense>;
}

function MatchPage() {
  const id = useSearchParams().get('id') || '';
  const router = useRouter();
  const { isAdmin, player } = useAuth();
  const [editing, setEditing] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [reason, setReason] = useState('');
  const [tab, setTab] = useState<'stats' | 'points' | 'attendance' | 'ai'>('stats');
  const [draftKey, setDraftKey] = useState(0);
  const [aiRows, setAiRows] = useState<StatRow[] | null>(null);
  const [aiTeam, setAiTeam] = useState<TeamStatsRow | null>(null);
  const { busy, run } = useAction();

  const { data, loading, error, reload } = useData(async () => {
    if (!id) throw new Error('مباراة غير محددة');
    const [match, stats, ratings, points, att, players, tm, mps] = await Promise.all([
      q<any>(supabase.from('matches').select('*').eq('id', id).single()),
      q<any[]>(supabase.from('player_statistics').select('*, players(id,name,avatar_url,primary_position)').eq('match_id', id)),
      q<any[]>(supabase.from('player_ratings').select('*').eq('match_id', id)),
      q<any[]>(supabase.from('points_transactions').select('*, players(name)').eq('match_id', id).order('points', { ascending: false })),
      q<any[]>(supabase.from('attendance').select('*').eq('match_id', id)),
      q<any[]>(supabase.from('players').select('*').eq('status', 'active').order('name')),
      q<any>(supabase.from('tournament_matches').select('stage, tournaments(id,name)').eq('match_id', id).maybeSingle()),
      q<any[]>(supabase.from('match_players').select('*').eq('match_id', id)),
    ]);
    // مباريات نفس الخصم (للذهاب والإياب)
    const vs = await q<any[]>(supabase.from('matches').select('id,opponent,scheduled_at,leg,status,our_score,their_score,qualified').ilike('opponent', match.opponent.trim()));
    // الحضور الفعلي لهذي المباراة + عدد غيابات كل لاعب في كل المباريات
    const [presence, absences] = await Promise.all([
      q<any[]>(supabase.from('match_presence').select('player_id, present').eq('match_id', id)),
      q<any[]>(supabase.from('match_presence').select('player_id').eq('present', false)),
    ]);
    const absentCount: Record<string, number> = {};
    for (const a of absences) absentCount[a.player_id] = (absentCount[a.player_id] || 0) + 1;
    return { match, stats, ratings, points, att, players, tm, mps, vs, presence, absentCount };
  }, [id]);

  const rows: StatRow[] = useMemo(() => {
    if (!data) return [];
    return data.stats.map((s: any) => {
      const r = data.ratings.find((x: any) => x.player_id === s.player_id);
      const mp = data.mps.find((x: any) => x.player_id === s.player_id);
      return { ...emptyRow(s.player_id), ...s, rating: r ? Number(r.rating) : null, strengths: r?.strengths || [],
        position: mp?.position || s.players?.primary_position || null, is_starter: mp ? mp.is_starter : true };
    });
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const { match: m, players } = data!;
  const res = resultOf(m);
  const win = res === 'W';
  const yt = youtubeId(m.youtube_url);
  const myAtt = player ? data!.att.find((a: any) => a.player_id === player.id) : null;
  const canAttend = player && (m.status === 'upcoming' || m.status === 'live');
  const ctx = { theirScore: m.their_score, qualified: !!m.qualified, bestRating: bestRatingOf(rows) };

  /** التحليل الآلي: يحفظ الإحصائيات والنتيجة ثم يعتمد المباراة ويحسب النقاط مباشرة */
  async function autoApprove(d: AnalysisDraft) {
    const ours = d.our_score ?? m.our_score, theirs = d.their_score ?? m.their_score;
    if (ours == null || theirs == null) throw new Error('ما قدرت أقرا النتيجة من المقطع — أدخلها من "تعديل المباراة" ثم أعد المحاولة');
    if (!d.players.length) throw new Error('ما تعرفت على أي لاعب من النادي في المقطع');
    const base = new Map(rows.map(r => [r.player_id, r]));
    for (const p of d.players) {
      const cur = base.get(p.player_id) || { ...emptyRow(p.player_id), position: players.find((x: any) => x.id === p.player_id)?.primary_position || null };
      base.set(p.player_id, { ...cur, source: 'ai', position: p.position || cur.position, is_starter: p.is_starter ?? cur.is_starter, goals: p.goals ?? cur.goals, assists: p.assists ?? cur.assists, shots: p.shots ?? cur.shots,
        passes_completed: p.passes_completed ?? cur.passes_completed, tackles_won: p.tackles_won ?? cur.tackles_won, saves: p.saves ?? cur.saves, penalty_saves: p.penalty_saves ?? cur.penalty_saves, rating: p.rating ?? cur.rating });
    }
    await saveMatchStats(m.id, [...base.values()], players);
    const t = d.team || ({} as any);
    // الكأس ذهاب وإياب: الذهاب ما يحسم، الإياب يحسم بالمجموع، والفاصلة تحسم عند تعادل المجموع
    const all = await q<any[]>(supabase.from('matches').select('id,opponent,scheduled_at,leg,status,our_score,their_score,qualified').eq('is_approved', true));
    const cup = decideQualification(m, ours, theirs, all);
    const qualified = cup.qualified;
    const upd = await supabase.from('matches').update({ our_score: ours, their_score: theirs, status: 'completed', qualified,
      possession: t.possession ?? m.possession, shots: t.shots ?? m.shots, shots_on_target: t.shots_on_target ?? m.shots_on_target,
      team_passes: t.team_passes ?? m.team_passes, team_tackles: t.team_tackles ?? m.team_tackles, opp_shots: t.opp_shots ?? m.opp_shots, team_stats_source: 'ai' }).eq('id', m.id);
    if (upd.error) throw upd.error;
    const ap = await supabase.rpc('approve_match', { p_match: m.id });
    if (ap.error) throw ap.error;
    reload(); setTab('points');
    return cup;
  }

  const applyDraft = (d: AnalysisDraft) => {
    const base = new Map(rows.map(r => [r.player_id, r]));
    for (const p of d.players) {
      const cur = base.get(p.player_id) || emptyRow(p.player_id);
      base.set(p.player_id, {
        ...cur, source: 'ai', verified: false, position: p.position || cur.position, is_starter: p.is_starter ?? cur.is_starter,
        goals: p.goals ?? cur.goals, assists: p.assists ?? cur.assists, shots: p.shots ?? cur.shots,
        passes_completed: p.passes_completed ?? cur.passes_completed, tackles_won: p.tackles_won ?? cur.tackles_won,
        saves: p.saves ?? cur.saves, penalty_saves: p.penalty_saves ?? cur.penalty_saves, rating: p.rating ?? cur.rating,
      });
    }
    setAiRows([...base.values()]);
    const t = d.team;
    if (t && Object.values(t).some(v => v != null)) {
      setAiTeam({ possession: t.possession ?? m.possession, shots: t.shots ?? m.shots, shots_on_target: t.shots_on_target ?? m.shots_on_target,
        team_passes: t.team_passes ?? m.team_passes, team_tackles: t.team_tackles ?? m.team_tackles, opp_shots: t.opp_shots ?? m.opp_shots, team_stats_source: 'ai' });
    }
    setDraftKey(k => k + 1); setTab('stats');
  };

  return (
    <div className="stack">
      <Link href="/matches" className="muted small">→ كل المباريات</Link>
      <section className="card hero">
        <div className="row between wrap gap-2">
          <div className="row gap-2 wrap">
            <Badge tone="gold">{MATCH_TYPES[m.match_type] || m.match_type}</Badge>
            <Badge tone={m.status === 'live' ? 'red' : 'muted'}>{MATCH_STATUS[m.status]}</Badge>
            {m.status === 'completed' && (m.is_approved ? <Badge tone="green">✓ معتمدة</Badge> : <Badge tone="gold">بانتظار الاعتماد</Badge>)}
            {m.their_score === 0 && m.our_score != null && <Badge tone="green">🧤 كلين شيت</Badge>}
            {m.leg && <Badge tone="gold">{LEG_LABEL[m.leg as Leg]}</Badge>}
            {data!.tm?.tournaments && <Link href={`/tournament?id=${data!.tm.tournaments.id}`}><Badge tone="blue">🏆 {data!.tm.tournaments.name}{data!.tm.stage ? ` · ${data!.tm.stage}` : ''}</Badge></Link>}
          </div>
          <span className="muted small">{fmtDateTime(m.scheduled_at)}</span>
        </div>
        <div className="row between mt-4" style={{ gap: 10 }}>
          <div className="col" style={{ alignItems: 'center', gap: 6, flex: 1 }}><Logo size={64} /><b>AVENGERS</b></div>
          <div className="score" style={{ fontSize: 38, color: win ? 'var(--green)' : res === 'L' ? 'var(--red)' : '#fff' }}>
            {/* الترتيب البصري: رقم كل فريق بجانبه (AVENGERS على اليمين) */}
            {m.our_score != null ? `${m.their_score} - ${m.our_score}` : 'VS'}
          </div>
          <div className="col" style={{ alignItems: 'center', gap: 6, flex: 1 }}>
            <span className="avatar avatar-fallback" style={{ width: 64, height: 64, fontSize: 22 }}>{m.opponent.slice(0, 2)}</span><b>{m.opponent}</b>
          </div>
        </div>
        {m.leg === 'second' && m.our_score != null && (() => {
          const f = firstLegOf(m, data!.vs.filter((x: any) => x.status === 'completed'));
          if (!f) return null;
          const o = m.our_score + f.our_score!, t = m.their_score + f.their_score!;
          return <p className="center mt-2"><b>مجموع الذهاب والإياب: AVENGERS {o} - {t} {m.opponent}</b> {o > t ? '✅ تأهلنا' : o < t ? '— خرجنا' : '— تعادل، فيه فاصلة'}</p>;
        })()}
        {isAdmin && (
          <div className="row gap-2 wrap mt-4">
            <Button small variant="ghost" onClick={() => setEditing(true)}>تعديل المباراة</Button>
            {!m.is_approved && (
              <select className="input input-sm" style={{ width: 'auto', minHeight: 34 }} aria-label="الجولة" value={m.leg || ''} disabled={busy === 'leg'}
                onChange={async e => { const v = e.target.value || null; if (await run('leg', async () => supabase.from('matches').update({ leg: v }).eq('id', m.id), 'تم تحديد الجولة')) reload(); }}>
                <option value="">الجولة؟</option><option value="first">ذهاب</option><option value="second">إياب</option><option value="decider">فاصلة</option>
              </select>
            )}
            {!m.is_approved && <Button small variant="outline" onClick={() => setTab('ai')}>📹 إدراج مقطع الإحصائيات</Button>}
            {!m.is_approved && (
              <label className="check small" style={{ alignSelf: 'center' }}>
                <input type="checkbox" checked={!!m.qualified} disabled={busy === 'q'} onChange={async e => {
                  const v = e.target.checked;
                  if (await run('q', async () => supabase.from('matches').update({ qualified: v }).eq('id', m.id), v ? 'تم: نقطة تأهل لكل لاعبي النادي عند الاعتماد' : 'تم إلغاء التأهل')) reload();
                }} /> 🏆 تأهلنا من هذي المباراة
              </label>
            )}
            {m.status === 'completed' && !m.is_approved && (
              <Button small loading={busy === 'approve'} onClick={async () => {
                if (!confirm('اعتماد النتيجة والإحصائيات واحتساب النقاط؟')) return;
                if (await run('approve', async () => supabase.rpc('approve_match', { p_match: m.id }), 'تم الاعتماد واحتساب النقاط')) reload();
              }}>✓ اعتماد النتيجة والنقاط</Button>
            )}
            {m.is_approved && <Button small variant="outline" onClick={() => setReopen(true)}>إعادة فتح للتعديل</Button>}
            {!m.is_approved && (
              <Button small variant="danger" loading={busy === 'del'} onClick={async () => {
                if (!confirm('حذف المباراة نهائياً؟')) return;
                if (await run('del', async () => supabase.from('matches').delete().eq('id', m.id), 'تم حذف المباراة')) router.push('/matches');
              }}>حذف</Button>
            )}
          </div>
        )}
      </section>

      {canAttend && (
        <Card title="تأكيد حضورك">
          <div className="row gap-2 wrap">
            {([['confirmed', '✓ حاضر'], ['maybe', 'ربما'], ['declined', '✕ معتذر']] as const).map(([k, l]) => (
              <Button key={k} variant={myAtt?.status === k ? 'gold' : 'ghost'} loading={busy === k} onClick={async () => {
                if (await run(k, async () => supabase.from('attendance').upsert(
                  myAtt ? { id: myAtt.id, match_id: m.id, player_id: player!.id, status: k } : { match_id: m.id, player_id: player!.id, status: k },
                ), 'تم تسجيل ردّك')) reload();
              }}>{l}</Button>
            ))}
          </div>
        </Card>
      )}

      {yt && <div className="yt"><iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title="بث المباراة" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen /></div>}
      {m.youtube_url && !yt && <a href={m.youtube_url} target="_blank" rel="noreferrer" className="alert alert-blue">▶ مشاهدة البث على YouTube</a>}

      <Tabs tabs={[['stats', 'الإحصائيات'], ['points', 'النقاط'], ['attendance', 'الحضور'], ...(isAdmin ? [['ai', 'التحليل الآلي'] as ['ai', string]] : [])]} value={tab} onChange={setTab} />

      {tab === 'stats' && (
        <Card title="إحصائيات اللاعبين">
          {isAdmin && !m.is_approved ? (
            <StatsEditor key={draftKey} matchId={m.id} players={players} initial={aiRows || rows} theirScore={m.their_score} qualified={!!m.qualified}
              onSaved={() => { setAiRows(null); reload(); }} />
          ) : rows.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>اللاعب</th><th className="num">أهداف</th><th className="num">صناعة</th><th className="num">تصديات</th><th className="num">التقييم</th><th className="num">تسديدات</th><th className="num">تمريرات</th><th className="num">افتكاكات</th><th className="num">نقاط</th></tr></thead>
                <tbody>
                  {[...rows].sort((a, b) => previewPoints(b, ctx) - previewPoints(a, ctx)).map(r => {
                    const p = data!.stats.find((s: any) => s.player_id === r.player_id)?.players;
                    return (
                      <tr key={r.player_id}>
                        <td><Link href={`/player?id=${r.player_id}`} className="row gap-2"><Avatar src={p?.avatar_url} name={p?.name} size={28} />
                          <span>{p?.name}</span>{r.rating != null && r.rating === ctx.bestRating && <span title="لاعب المباراة">⭐</span>}</Link></td>
                        <td className="num">{r.goals}</td><td className="num">{r.assists}</td>
                        <td className="num">{r.saves ?? '—'}{r.penalty_saves ? ` (+${r.penalty_saves} جزاء)` : ''}</td>
                        <td className="num">{r.rating != null ? r.rating.toFixed(1) : '—'}</td>
                        <td className="num">{r.shots ?? '—'}</td><td className="num">{r.passes_completed ?? '—'}</td><td className="num">{r.tackles_won ?? '—'}</td>
                        <td className="num gold"><b>{previewPoints(r, ctx)}</b></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!m.is_approved && <p className="muted small mt-2">الإحصائيات أعلاه غير معتمدة بعد.</p>}
            </div>
          ) : <Empty title="لم تُسجّل إحصائيات بعد" />}
          <hr className="sep" /><h3 style={{ marginBottom: 12 }}>إحصائيات الفريق</h3>
          {isAdmin && !m.is_approved
            ? <TeamStatsEditor key={'t' + draftKey} matchId={m.id} initial={aiTeam || m} onSaved={() => { setAiTeam(null); reload(); }} />
            : <TeamStatsView m={m} />}
          {m.report && <><hr className="sep" /><h3>تقرير المباراة</h3><p className="mt-2" style={{ whiteSpace: 'pre-wrap' }}>{m.report}</p></>}
        </Card>
      )}

      {tab === 'points' && (
        <Card title="سجل احتساب النقاط">
          {!m.is_approved ? <Notice>تُحتسب النقاط تلقائياً عند اعتماد المباراة من الإدارة.</Notice>
            : data!.points.length ? (
              <div className="list">{data!.points.map((t: any) => (
                <div key={t.id} className="list-item">
                  <span className="grow"><b>{t.players?.name}</b> · {POINTS_KIND[t.kind]}{t.kind !== 'adjustment' && t.quantity > 1 ? ` × ${t.quantity}` : ''}{t.reason ? ` — ${t.reason}` : ''}</span>
                  <b className="num" style={{ color: t.points >= 0 ? 'var(--gold)' : 'var(--red)' }}>{t.points > 0 ? '+' : ''}{t.points}</b>
                </div>))}</div>
            ) : <Empty title="لا نقاط لهذه المباراة" />}
          <p className="muted small mt-2"><Link href="/points-guide" className="gold">كيف تنحسب النقاط؟</Link></p>
        </Card>
      )}

      {tab === 'attendance' && (() => {
        const pres = new Map<string, boolean>(data!.presence.map((x: any) => [x.player_id, x.present]));
        const nPresent = [...pres.values()].filter(Boolean).length, nAbsent = [...pres.values()].filter(v => !v).length;
        const mark = async (pid: string, present: boolean) => {
          const cur = pres.get(pid);
          await run('pr' + pid, async () => cur === present
            ? supabase.from('match_presence').delete().eq('match_id', m.id).eq('player_id', pid)
            : supabase.from('match_presence').upsert({ match_id: m.id, player_id: pid, present }), cur === present ? 'تم إلغاء التسجيل' : present ? 'حاضر ✅' : 'غايب ❌');
          reload();
        };
        return (<>
        <Card title="الحضور الفعلي" actions={<div className="row gap-2"><Badge tone="green">حاضر {nPresent}</Badge><Badge tone="red">غايب {nAbsent}</Badge></div>}>
          {isAdmin ? <p className="muted small">سجّل حضور كل لاعب بعد المباراة. العداد جنب الاسم = عدد غياباته في كل المباريات. اضغط نفس الزر مرة ثانية للإلغاء.</p>
            : <p className="muted small">تسجّله الإدارة بعد المباراة. الرقم جنب الاسم = عدد الغيابات.</p>}
          <div className="list mt-2">{players.map((p: any) => { const st = pres.get(p.id); const ab = data!.absentCount[p.id] || 0; return (
            <div key={p.id} className="list-item presence-row">
              <Avatar src={p.avatar_url} name={p.name} size={30} />
              <span className="grow">{p.name} <small className="muted">{posLabel(p.primary_position)}</small></span>
              <Badge tone={ab ? 'red' : 'muted'}>غياب {ab}</Badge>
              {isAdmin ? <div className="row gap-2">
                <Button small variant={st === true ? 'gold' : 'ghost'} loading={busy === 'pr' + p.id} onClick={() => mark(p.id, true)} aria-pressed={st === true}>✅ حاضر</Button>
                <Button small variant={st === false ? 'danger' : 'ghost'} disabled={busy === 'pr' + p.id} onClick={() => mark(p.id, false)} aria-pressed={st === false}>❌ غايب</Button>
              </div> : st === true ? <Badge tone="green">حاضر</Badge> : st === false ? <Badge tone="red">غايب</Badge> : <span className="muted small">—</span>}
            </div>); })}</div>
        </Card>
        <Card title="ردود اللاعبين قبل المباراة">
          <div className="grid g3">
            {([['confirmed', 'أكدوا الحضور', 'green'], ['maybe', 'ربما', 'gold'], ['declined', 'معتذرون', 'red']] as const).map(([k, l, t]) => {
              const list = data!.att.filter((a: any) => a.status === k);
              return (
                <div key={k}><div className="row between"><b>{l}</b><Badge tone={t}>{list.length}</Badge></div>
                  <div className="list mt-2">{list.map((a: any) => { const p = players.find((x: any) => x.id === a.player_id); return p && (
                    <div key={a.id} className="list-item"><Avatar src={p.avatar_url} name={p.name} size={28} /><span>{p.name}</span><small className="muted">{posLabel(p.primary_position)}</small></div>
                  ); })}</div></div>
              );
            })}
          </div>
          <hr className="sep" />
          <b>لم يردّوا بعد</b>
          <p className="muted small mt-2">{players.filter((p: any) => !data!.att.some((a: any) => a.player_id === p.id)).map((p: any) => p.name).join('، ') || '—'}</p>
        </Card>
        </>); })()}

      {tab === 'ai' && isAdmin && (
        <Card title="تحليل الفيديو بالذكاء الاصطناعي"><ErrorCatcher label="لوحة التحليل"><AnalysisPanel match={m} players={players} onApply={applyDraft} onApplyAndApprove={autoApprove} /></ErrorCatcher></Card>
      )}

      <Modal open={editing} onClose={() => setEditing(false)} title="تعديل المباراة">
        <MatchForm match={m} onSaved={() => { setEditing(false); reload(); }} />
      </Modal>
      <Modal open={reopen} onClose={() => setReopen(false)} title="إعادة فتح المباراة">
        <div className="form">
          <Notice>سيتم سحب النقاط الآلية لهذه المباراة مؤقتاً حتى تعيد اعتمادها. التعديلات الإدارية اليدوية تبقى كما هي.</Notice>
          <Field label="سبب إعادة الفتح (يُسجّل في سجل العمليات)"><Textarea value={reason} onChange={e => setReason(e.target.value)} /></Field>
          <Button variant="outline" loading={busy === 'reopen'} onClick={async () => {
            if (await run('reopen', async () => supabase.rpc('reopen_match', { p_match: m.id, p_reason: reason }), 'تمت إعادة فتح المباراة')) { setReopen(false); setReason(''); reload(); }
          }}>إعادة الفتح</Button>
        </div>
      </Modal>
    </div>
  );
}
