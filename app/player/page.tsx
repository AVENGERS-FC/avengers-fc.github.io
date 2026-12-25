'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { AWARD_CATEGORIES, POINTS_KIND, POSITIONS, posLabel } from '@/lib/constants';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Notice, Select, Stat, Tabs, q, useAction, useData } from '@/components/ui';
import { Bars, LineChart } from '@/components/charts';
import { computeMedals } from '@/lib/badges';

export default function Page() { return <Suspense fallback={<Loading />}><PlayerPage /></Suspense>; }

function PlayerPage() {
  const id = useSearchParams().get('id') || '';
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<'overview' | 'matches' | 'points' | 'rating'>('overview');
  const [edit, setEdit] = useState(false);
  const [adj, setAdj] = useState<{ points: string; reason: string } | null>(null);
  const { busy, run } = useAction();

  const { data, loading, error, reload } = useData(async () => {
    const [p, stats, ratings, tx, awards, allPts, att, lus, pres] = await Promise.all([
      q<any>(supabase.from('players').select('*').eq('id', id).single()),
      q<any[]>(supabase.from('player_statistics').select('*, matches!inner(id,opponent,scheduled_at,our_score,their_score,is_approved)').eq('player_id', id).eq('matches.is_approved', true)),
      q<any[]>(supabase.from('player_ratings').select('*, matches!inner(id,opponent,scheduled_at,is_approved)').eq('player_id', id).eq('matches.is_approved', true)),
      q<any[]>(supabase.from('points_transactions').select('*, matches(opponent)').eq('player_id', id).order('created_at', { ascending: false })),
      q<any[]>(supabase.from('awards').select('*, seasons(name)').eq('player_id', id).eq('is_approved', true)),
      q<any[]>(supabase.from('v_player_points').select('player_id, points')),
      q<any[]>(supabase.from('attendance').select('status, match_id, training_id').eq('player_id', id)),
      q<any[]>(supabase.from('lineups').select('match_id, slots, substitutes, matches!inner(scheduled_at)').not('match_id', 'is', null)),
      q<any[]>(supabase.from('match_presence').select('present').eq('player_id', id)),
    ]);
    // سجل الحضور: الردود على المباريات والتدريبات + مرات الاختيار في التشكيلة بدون رد (لمباريات بدأ وقتها)
    const picked = new Set(lus.filter((l: any) => l.slots?.some((x: any) => x.player_id === id) || l.substitutes?.includes(id)).map((l: any) => l.match_id));
    const pickedPast = lus.filter((l: any) => picked.has(l.match_id) && new Date(l.matches.scheduled_at) < new Date()).map((l: any) => l.match_id);
    const answered = new Set(att.filter((a: any) => a.match_id).map((a: any) => a.match_id));
    const attendance = {
      present: att.filter((a: any) => a.status === 'confirmed').length,
      absent: att.filter((a: any) => a.status === 'declined').length,
      maybe: att.filter((a: any) => a.status === 'maybe').length,
      picked: picked.size,
      noReply: new Set(pickedPast.filter((m: string) => !answered.has(m))).size,
      wasPresent: pres.filter((x: any) => x.present).length,
      wasAbsent: pres.filter((x: any) => !x.present).length,
    };
    stats.sort((a, b) => +new Date(a.matches.scheduled_at) - +new Date(b.matches.scheduled_at));
    ratings.sort((a, b) => +new Date(a.matches.scheduled_at) - +new Date(b.matches.scheduled_at));
    const totals = new Map<string, number>();
    for (const r of allPts) totals.set(r.player_id, (totals.get(r.player_id) || 0) + r.points);
    const order = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    return { p, stats, ratings, tx, awards, attendance, rank: order.indexOf(id) + 1, of: order.length };
  }, [id]);

  const [f, setF] = useState<any>(null);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const { p, stats, ratings, tx, awards } = data!;
  const sum = (k: string) => stats.reduce((a: number, s: any) => a + (s[k] || 0), 0);
  const points = tx.reduce((a: number, t: any) => a + t.points, 0);
  const avg = ratings.length ? ratings.reduce((a: number, r: any) => a + Number(r.rating), 0) / ratings.length : null;
  const best = ratings.length ? ratings.reduce((a: any, r: any) => (Number(r.rating) > Number(a.rating) ? r : a)) : null;
  const strengths = Object.entries(ratings.flatMap((r: any) => r.strengths || []).reduce((m: any, s: string) => ({ ...m, [s]: (m[s] || 0) + 1 }), {}))
    .sort((a: any, b: any) => b[1] - a[1]).slice(0, 5) as [string, number][];
  const medals = computeMedals(stats, ratings, p.primary_position, tx);
  const byKind = tx.reduce((m: any, t: any) => ({ ...m, [t.kind]: (m[t.kind] || 0) + t.points }), {});

  return (
    <div className="stack">
      <Link href="/players" className="muted small">→ كل اللاعبين</Link>
      <section className="card hero">
        <img src="/brand/logo.svg" alt="" className="hero-logo" />
        <div className="row gap-4 wrap">
          <Avatar src={p.avatar_url} name={p.name} size={88} />
          <div className="grow">
            <div className="row gap-2 wrap"><h1>{p.name}</h1>{p.shirt_number && <Badge tone="gold">#{p.shirt_number}</Badge>}{p.status === 'suspended' && <Badge tone="red">عضوية معلّقة</Badge>}</div>
            <p className="muted ltr" style={{ textAlign: 'right' }}>{p.fc_id}</p>
            <div className="row gap-2 mt-2 wrap">
              <Badge tone="gold">{posLabel(p.primary_position)}</Badge>
              {p.secondary_position && <Badge>{posLabel(p.secondary_position)}</Badge>}
              {data!.rank > 0 && <Badge tone="green">الترتيب #{data!.rank} من {data!.of}</Badge>}
            </div>
            {p.bio && <p className="muted small mt-2">{p.bio}</p>}
          </div>
          {isAdmin && (
            <div className="row gap-2 wrap hero-actions">
              <Button small variant="ghost" onClick={() => { setF({ ...p }); setEdit(true); }}>تعديل البيانات</Button>
              <Button small variant="outline" onClick={() => setAdj({ points: '', reason: '' })}>± تعديل النقاط</Button>
              <Button small variant={p.status === 'active' ? 'danger' : 'outline'} loading={busy === 'status'} onClick={async () => {
                const next = p.status === 'active' ? 'suspended' : 'active';
                if (!confirm(next === 'suspended' ? 'تعليق عضوية اللاعب؟' : 'إعادة تفعيل العضوية؟')) return;
                if (await run('status', async () => supabase.from('players').update({ status: next }).eq('id', p.id), next === 'suspended' ? 'تم تعليق العضوية' : 'تمت إعادة التفعيل')) reload();
              }}>{p.status === 'active' ? 'تعليق العضوية' : 'إعادة التفعيل'}</Button>
            </div>
          )}
        </div>
      </section>

      <div className="grid g4">
        <Stat label="المباريات" value={stats.length} />
        <Stat label="الأهداف" value={sum('goals')} tone="gold" />
        <Stat label="التمريرات الصحيحة" value={sum('passes_completed')} />
        <Stat label="الافتكاكات الصحيحة" value={sum('tackles_won')} />
        <Stat label="صناعة الأهداف" value={sum('assists')} />
        <Stat label="النقاط" value={points} tone="gold" />
        <Stat label="متوسط التقييم" value={avg ? avg.toFixed(2) : '—'} tone="green" />
        <Stat label="الجوائز" value={awards.length} />
      </div>

      {(() => { const a = data!.attendance; const total = a.present + a.absent + a.noReply; return (
        <Card title="سجل الحضور">
          <div className="grid g2 mb-3">
            <Stat label="حضر فعلياً" value={a.wasPresent} tone="green" hint="حسب تسجيل الإدارة بعد المباريات" />
            <Stat label="عدد الغيابات" value={a.wasAbsent} tone="red" hint="حسب تسجيل الإدارة بعد المباريات" />
          </div>
          <p className="muted small" style={{ margin: '0 0 8px' }}>ردوده على تأكيد الحضور قبل المباريات:</p>
          <div className="grid g4">
            <Stat label="حضور" value={a.present} tone="green" />
            <Stat label="غياب" value={a.absent} tone="red" />
            <Stat label="اختير ولم يرد" value={a.noReply} hint="في التشكيلة بدون تأكيد" />
            <Stat label="نسبة الالتزام" value={total ? `${Math.round((a.present / total) * 100)}%` : '—'} tone="gold" hint={`اختير في التشكيلة ${a.picked} مرة`} />
          </div>
          {a.maybe > 0 && <p className="muted small mt-2">ردود «ربما»: {a.maybe}</p>}
        </Card>
      ); })()}

      <Tabs tabs={[['overview', 'الأوسمة والجوائز'], ['rating', 'تقييم الأداء والتطور'], ['matches', 'سجل المباريات'], ['points', 'مصدر النقاط']]} value={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="stack">
        <Card title={`الأوسمة (${medals.filter(x => x.earned).length}/${medals.length})`}>
          <div className="grid g3 medal-grid">{medals.map(md => (
            <div key={md.id} className={`medal ${md.earned ? '' : 'medal-off'}`} title={md.desc}>
              <span className="medal-icon">{md.icon}</span>
              <div className="grow"><b>{md.title}</b>{md.earned && md.count && md.count > 1 ? <span className="gold small"> ×{md.count}</span> : null}<div className="muted small">{md.desc}</div></div>
            </div>))}</div>
        </Card>
        <div className="grid g2 stack-sm">
          <Card title="توزيع النقاط">
            {tx.length ? <Bars rows={Object.entries(byKind).map(([k, v]) => ({ label: POINTS_KIND[k], value: v as number }))} /> : <Empty title="لا نقاط بعد" />}
          </Card>
          <Card title="الجوائز">
            {awards.length ? <div className="list">{awards.map((a: any) => (
              <div key={a.id} className="list-item"><span style={{ fontSize: 22 }}>🏅</span><div className="grow"><b>{AWARD_CATEGORIES[a.category]}</b><div className="muted small">{a.seasons?.name}</div></div></div>
            ))}</div> : <Empty title="لا جوائز بعد" />}
          </Card>
        </div>
        </div>
      )}

      {tab === 'rating' && (
        <div className="stack">
          <Card title="تطور التقييم عبر المباريات">
            <LineChart max={10} data={ratings.map((r: any) => ({ label: `ضد ${r.matches.opponent} · ${fmtDate(r.matches.scheduled_at)}`, value: Number(r.rating) }))} />
          </Card>
          <div className="grid g2 stack-sm">
            <Card title="أفضل مباراة">
              {best ? <Link href={`/match?id=${best.matches.id}`} className="row between"><span>ضد {best.matches.opponent}<div className="muted small">{fmtDate(best.matches.scheduled_at)}</div></span><b className="gold" style={{ fontSize: 28 }}>{Number(best.rating).toFixed(1)}</b></Link> : <Empty title="لا تقييمات بعد" />}
            </Card>
            <Card title="أكثر ما يتميز به">
              {strengths.length ? <Bars rows={strengths.map(([s, n]) => ({ label: s, value: n }))} suffix=" مرة" /> : <Empty title="لم تُسجّل نقاط قوة بعد" />}
            </Card>
          </div>
          <Card title="مقارنة الأداء بين المباريات">
            {ratings.length ? <div className="table-wrap"><table className="table"><thead><tr><th>المباراة</th><th className="num">التقييم</th><th className="num">مقارنة بالمتوسط</th></tr></thead><tbody>
              {[...ratings].reverse().map((r: any) => { const d = Number(r.rating) - (avg || 0); return (
                <tr key={r.id}><td>ضد {r.matches.opponent} <span className="muted small">{fmtDate(r.matches.scheduled_at)}</span></td><td className="num"><b>{Number(r.rating).toFixed(1)}</b></td>
                  <td className="num" style={{ color: d >= 0 ? 'var(--green)' : 'var(--red)' }}>{d >= 0 ? '+' : ''}{d.toFixed(2)}</td></tr>
              ); })}</tbody></table></div> : <Empty title="لا تقييمات بعد" />}
          </Card>
        </div>
      )}

      {tab === 'matches' && (
        <Card title="سجل المباريات">
          {stats.length ? <div className="table-wrap"><table className="table">
            <thead><tr><th>المباراة</th><th className="num">النتيجة</th><th className="num">أهداف</th><th className="num">صناعة</th><th className="num">تصديات</th><th className="num">نقاطه</th></tr></thead>
            <tbody>{[...stats].reverse().map((s: any) => (
              <tr key={s.id}>
                <td><Link href={`/match?id=${s.matches.id}`}>ضد {s.matches.opponent}</Link> <span className="muted small">{fmtDate(s.matches.scheduled_at)}</span></td>
                <td className="num ltr">{s.matches.our_score} - {s.matches.their_score}</td>
                <td className="num">{s.goals}</td><td className="num">{s.assists}</td><td className="num">{s.saves ?? '—'}</td>
                <td className="num gold"><b>{tx.filter((t: any) => t.match_id === s.matches.id).reduce((a: number, t: any) => a + t.points, 0)}</b></td>
              </tr>))}</tbody></table></div> : <Empty title="لم يشارك في مباريات معتمدة بعد" />}
        </Card>
      )}

      {tab === 'points' && (
        <Card title="تفاصيل مصدر كل نقطة">
          {tx.length ? <div className="list">{tx.map((t: any) => (
            <div key={t.id} className="list-item">
              <div className="grow">{POINTS_KIND[t.kind]}{t.quantity > 1 ? ` × ${t.quantity}` : ''}
                <div className="muted small">{t.matches ? `ضد ${t.matches.opponent}` : 'تعديل إداري'}{t.reason ? ` — ${t.reason}` : ''} · {fmtDateTime(t.created_at)}</div></div>
              <b className="num" style={{ color: t.points >= 0 ? 'var(--gold)' : 'var(--red)' }}>{t.points > 0 ? '+' : ''}{t.points}</b>
            </div>))}</div> : <Empty title="لا نقاط بعد" />}
        </Card>
      )}

      <Modal open={edit} onClose={() => setEdit(false)} title="تعديل بيانات اللاعب">
        {f && (
          <form className="form" onSubmit={async e => {
            e.preventDefault();
            if (await run('save', async () => supabase.from('players').update({
              name: f.name, fc_id: f.fc_id, primary_position: f.primary_position, secondary_position: f.secondary_position || null,
              shirt_number: f.shirt_number ? Number(f.shirt_number) : null, bio: f.bio || null,
            }).eq('id', p.id), 'تم الحفظ')) { setEdit(false); reload(); }
          }}>
            <Field label="الاسم"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required /></Field>
            <Field label="معرف FC 27"><Input dir="ltr" value={f.fc_id} onChange={e => setF({ ...f, fc_id: e.target.value })} required /></Field>
            <div className="grid g3">
              <Field label="المركز الأساسي"><Select value={f.primary_position} onChange={e => setF({ ...f, primary_position: e.target.value })}>{POSITIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
              <Field label="الثانوي"><Select value={f.secondary_position || ''} onChange={e => setF({ ...f, secondary_position: e.target.value })}><option value="">—</option>{POSITIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
              <Field label="الرقم"><Input type="number" min={1} max={99} value={f.shirt_number || ''} onChange={e => setF({ ...f, shirt_number: e.target.value })} /></Field>
            </div>
            <Field label="نبذة"><Input value={f.bio || ''} onChange={e => setF({ ...f, bio: e.target.value })} /></Field>
            <Button loading={busy === 'save'} type="submit">حفظ</Button>
          </form>
        )}
      </Modal>
      <Modal open={!!adj} onClose={() => setAdj(null)} title={`تعديل نقاط ${p.name}`}>
        {adj && <div className="form">
          <Notice tone="blue">اكتب رقم موجب للإضافة أو سالب للخصم (مثال: 5 أو ‎-3). اللاعب يوصله إشعار بالتعديل والسبب.</Notice>
          <Field label="النقاط"><Input type="number" inputMode="numeric" dir="ltr" value={adj.points} onChange={e => setAdj({ ...adj, points: e.target.value })} /></Field>
          <Field label="السبب (إلزامي)"><Input value={adj.reason} onChange={e => setAdj({ ...adj, reason: e.target.value })} placeholder="مثال: تصحيح هدف ما انحسب" /></Field>
          <Button loading={busy === 'adj'} onClick={async () => {
            const n = Number(adj.points);
            if (!Number.isInteger(n) || n === 0) { alert('اكتب رقم صحيح غير الصفر'); return; }
            if (await run('adj', async () => supabase.rpc('adjust_points', { p_player: p.id, p_points: n, p_reason: adj.reason.trim() }), 'تم تعديل النقاط')) { setAdj(null); reload(); }
          }}>حفظ التعديل</Button>
        </div>}
      </Modal>
    </div>
  );
}
