'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useSeasons, sumByPlayer } from '@/lib/data';
import { POINTS_KIND } from '@/lib/constants';
import { PointsGuide } from '@/components/PointsGuide';
import { fmtDateTime } from '@/lib/format';
import { Avatar, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Textarea, q, useAction, useData } from '@/components/ui';
import { SeasonPicker } from '@/components/SeasonPicker';

export default function StandingsPage() {
  const { isAdmin, player } = useAuth();
  const { seasons, season, setSeason } = useSeasons();
  const [tab, setTab] = useState<'table' | 'scorers' | 'assists' | 'log' | 'rules'>('table');
  const [adj, setAdj] = useState(false);
  const [f, setF] = useState({ player: '', points: '', reason: '' });
  const { busy, run } = useAction();

  const { data, loading, error, reload } = useData(async () => {
    let t = supabase.from('points_transactions').select('*, players(id,name,avatar_url,primary_position), matches(opponent,scheduled_at)').order('created_at', { ascending: false }).limit(2000);
    if (season !== 'all') t = t.eq('season_id', season);
    let st = supabase.from('v_player_season_stats').select('*');
    if (season !== 'all') st = st.eq('season_id', season);
    const [tx, players, statsRows] = await Promise.all([q<any[]>(t), q<any[]>(supabase.from('players').select('id,name,avatar_url,status').order('name')), q<any[]>(st)]);
    const stats = sumByPlayer(statsRows, ['goals', 'assists', 'appearances']);
    const by = new Map<string, any>();
    for (const x of tx) {
      const r = by.get(x.player_id) || { player: x.players, total: 0, kinds: {} as Record<string, number> };
      r.total += x.points; r.kinds[x.kind] = (r.kinds[x.kind] || 0) + x.points; by.set(x.player_id, r);
    }
    const table = [...by.values()].sort((a, b) => b.total - a.total);
    return { tx, table, players, stats };
  }, [season]);

  async function submitAdj(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run('adj', async () => supabase.rpc('adjust_points', { p_player: f.player, p_points: Number(f.points), p_reason: f.reason.trim() }), 'تم تسجيل التعديل');
    if (ok) { setAdj(false); setF({ player: '', points: '', reason: '' }); reload(); }
  }

  return (
    <div>
      <PageHeader title="ترتيب النقاط" subtitle="نظام النقاط الرسمي للنادي"
        actions={<>
          <SeasonPicker seasons={seasons} value={season} onChange={setSeason} />
          {isAdmin && <Button variant="outline" onClick={() => setAdj(true)}>تعديل نقاط</Button>}
        </>} />
      <Tabs tabs={[['table', 'ترتيب النقاط'], ['scorers', 'الهدافون'], ['assists', 'صانعو الأهداف'], ['log', 'مصدر كل نقطة'], ['rules', 'كيف تنحسب النقاط']]} value={tab} onChange={setTab} />
      <ErrorBox error={error} retry={reload} />
      {loading && !data ? <Loading /> : tab === 'table' ? (
        <Card>
          {data!.table.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>#</th><th>اللاعب</th><th className="num">أهداف</th><th className="num">صناعة</th><th className="num">أساسي</th><th className="num">كلين شيت</th><th className="num">الحارس</th><th className="num">لاعب المباراة</th><th className="num">تأهل</th><th className="num">تعديلات</th><th className="num">المجموع</th></tr></thead>
                <tbody>
                  {data!.table.map((r, i) => (
                    <tr key={r.player.id} style={r.player.id === player?.id ? { background: '#d7bf5f12' } : undefined}>
                      <td><span className={`rank rank-${i + 1}`}>{i + 1}</span></td>
                      <td><Link href={`/player?id=${r.player.id}`} className="row gap-2"><Avatar src={r.player.avatar_url} name={r.player.name} size={30} /><b>{r.player.name}</b></Link></td>
                      <td className="num">{r.kinds.goal || 0}</td>
                      <td className="num">{r.kinds.assist || 0}</td>
                      <td className="num">{r.kinds.appearance || 0}</td>
                      <td className="num">{r.kinds.clean_sheet || 0}</td>
                      <td className="num">{(r.kinds.saves || 0) + (r.kinds.penalty_save || 0)}</td>
                      <td className="num">{r.kinds.motm || 0}</td>
                      <td className="num">{r.kinds.qualify || 0}</td>
                      <td className="num">{r.kinds.adjustment || 0}</td>
                      <td className="num gold"><b style={{ fontSize: 17 }}>{r.total}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="لا توجد نقاط بعد" text="تُحتسب النقاط عند اعتماد نتائج المباريات" />}
        </Card>
      ) : tab === 'scorers' || tab === 'assists' ? (
        <Card title={tab === 'scorers' ? 'ترتيب الهدافين' : 'ترتيب صانعي الأهداف'}>
          {(() => {
            const k = tab === 'scorers' ? 'goals' : 'assists';
            const rows = [...data!.stats].filter(r => r[k] > 0).sort((a, b) => b[k] - a[k] || a.appearances - b.appearances);
            return rows.length ? (
              <div className="table-wrap"><table className="table">
                <thead><tr><th>#</th><th>اللاعب</th><th className="num">{tab === 'scorers' ? 'الأهداف' : 'الصناعة'}</th><th className="num">المباريات</th><th className="num">المعدل</th></tr></thead>
                <tbody>{rows.map((r, i) => (
                  <tr key={r.player_id}>
                    <td><span className={`rank rank-${i + 1}`}>{i + 1}</span></td>
                    <td><Link href={`/player?id=${r.player_id}`} className="row gap-2"><Avatar src={r.avatar_url} name={r.name} size={30} /><b>{r.name}</b></Link></td>
                    <td className="num gold"><b style={{ fontSize: 17 }}>{r[k]}</b></td>
                    <td className="num">{r.appearances}</td>
                    <td className="num">{(r[k] / Math.max(1, r.appearances)).toFixed(2)}</td>
                  </tr>))}</tbody></table></div>
            ) : <Empty title={tab === 'scorers' ? 'لا أهداف مسجلة بعد' : 'لا صناعة أهداف بعد'} />;
          })()}
        </Card>
      ) : tab === 'log' ? (
        <Card title="سجل العمليات">
          {data!.tx.length ? <div className="list">{data!.tx.slice(0, 300).map((t: any) => (
            <div key={t.id} className="list-item">
              <div className="grow">
                <b>{t.players?.name}</b> · {POINTS_KIND[t.kind]}{t.quantity > 1 ? ` × ${t.quantity}` : ''}
                <div className="muted small">
                  {t.matches ? <Link href={`/match?id=${t.match_id}`}>ضد {t.matches.opponent}</Link> : 'تعديل إداري'}
                  {t.reason ? ` — ${t.reason}` : ''} · {fmtDateTime(t.created_at)}
                </div>
              </div>
              <b className="num" style={{ color: t.points >= 0 ? 'var(--gold)' : 'var(--red)' }}>{t.points > 0 ? '+' : ''}{t.points}</b>
            </div>))}</div> : <Empty title="السجل فارغ" />}
        </Card>
      ) : (
        <PointsGuide />
      )}

      <Modal open={adj} onClose={() => setAdj(false)} title="تعديل نقاط لاعب">
        <form className="form" onSubmit={submitAdj}>
          <Field label="اللاعب">
            <Select value={f.player} onChange={e => setF({ ...f, player: e.target.value })} required>
              <option value="">اختر…</option>{data?.players.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="النقاط" hint="استخدم سالب للخصم، مثال: ‎-5"><Input type="number" inputMode="numeric" value={f.points} onChange={e => setF({ ...f, points: e.target.value })} required /></Field>
          <Field label="سبب التعديل (إلزامي)"><Textarea value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} required minLength={3} /></Field>
          <Button loading={busy === 'adj'} type="submit">حفظ التعديل</Button>
        </form>
      </Modal>
    </div>
  );
}
