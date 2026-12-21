'use client';
import { useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { POSITIONS, posLabel, STRENGTHS } from '@/lib/constants';
import { pointsBreakdown, type PointsCtx } from '@/lib/points';
import { Avatar, Badge, Button, Modal, Notice, useAction } from './ui';

export type StatRow = {
  player_id: string; goals: number; assists: number; shots: number | null; passes_completed: number | null; tackles_won: number | null;
  saves: number | null; penalty_saves: number; clean_sheet: boolean; match_rank: number | null; source: 'manual' | 'ai'; verified: boolean;
  rating: number | null; strengths: string[]; position?: string | null; is_starter?: boolean;
};

export const emptyRow = (player_id: string): StatRow => ({
  player_id, goals: 0, assists: 0, shots: null, passes_completed: null, tackles_won: null, saves: null, penalty_saves: 0, clean_sheet: false,
  match_rank: null, source: 'manual', verified: false, rating: null, strengths: [], is_starter: true,
});

/** أعلى تقييم بين المشاركين (لاعب المباراة) */
export const bestRatingOf = (rows: StatRow[]) => rows.reduce<number | null>((b, r) => (r.rating != null && (b == null || r.rating > b) ? r.rating : b), null);
/** نقاط متوقعة حسب النظام الرسمي (للعرض قبل الاعتماد) */
export function previewPoints(r: StatRow, ctx: PointsCtx, primaryPos?: string | null) {
  return pointsBreakdown({ ...r, position: r.position || primaryPos || null }, ctx).reduce((a, x) => a + x.pts, 0);
}

/** حفظ إحصائيات المباراة (مسودة حتى الاعتماد) — يستخدمه المحرر والتحليل الآلي */
export async function saveMatchStats(matchId: string, list: StatRow[], players: any[]) {
  for (const r of list) if (r.rating != null && (r.rating < 1 || r.rating > 10)) throw new Error('التقييم يجب أن يكون بين 1 و 10');
  const keep = list.map(r => r.player_id);
  const del = (t: string) => keep.length
    ? supabase.from(t).delete().eq('match_id', matchId).not('player_id', 'in', `(${keep.join(',')})`)
    : supabase.from(t).delete().eq('match_id', matchId);
  for (const t of ['player_ratings', 'player_statistics', 'match_players']) { const { error } = await del(t); if (error) throw error; }
  if (!list.length) return;
  const primary = (id: string) => players.find(p => p.id === id)?.primary_position || null;
  let res = await supabase.from('match_players').upsert(list.map(r => ({ match_id: matchId, player_id: r.player_id, position: r.position || primary(r.player_id), is_starter: r.is_starter ?? true })), { onConflict: 'match_id,player_id' });
  if (res.error) throw res.error;
  res = await supabase.from('player_statistics').upsert(list.map(r => ({
    match_id: matchId, player_id: r.player_id, goals: r.goals || 0, assists: r.assists || 0, shots: r.shots,
    passes_completed: r.passes_completed, tackles_won: r.tackles_won, saves: r.saves, penalty_saves: r.penalty_saves || 0,
    match_rank: null, source: r.source, verified: false,
  })), { onConflict: 'match_id,player_id' });
  if (res.error) throw res.error;
  const rated = list.filter(r => r.rating != null);
  const unrated = list.filter(r => r.rating == null).map(r => r.player_id);
  if (unrated.length) { res = await supabase.from('player_ratings').delete().eq('match_id', matchId).in('player_id', unrated); if (res.error) throw res.error; }
  if (rated.length) {
    res = await supabase.from('player_ratings').upsert(rated.map(r => ({ match_id: matchId, player_id: r.player_id, rating: r.rating, strengths: r.strengths })), { onConflict: 'match_id,player_id' });
    if (res.error) throw res.error;
  }
}

/** محرر الإحصائيات والتقييمات (الإدارة) — يُحفظ كمسودة حتى الاعتماد */
export function StatsEditor({ matchId, players, initial, theirScore, qualified, onSaved }: {
  matchId: string; players: any[]; initial: StatRow[]; theirScore: number | null; qualified: boolean; onSaved: () => void;
}) {
  const [rows, setRows] = useState<Record<string, StatRow>>(() => Object.fromEntries(initial.map(r => [r.player_id, r])));
  const [strengthFor, setStrengthFor] = useState<string | null>(null);
  const { busy, run } = useAction();
  const selected = useMemo(() => players.filter(p => rows[p.id]), [players, rows]);

  const toggle = (id: string) => setRows(r => { const n = { ...r }; if (n[id]) delete n[id]; else n[id] = emptyRow(id); return n; });
  const upd = (id: string, k: keyof StatRow, v: any) => setRows(r => ({ ...r, [id]: { ...r[id], [k]: v, source: 'manual' } }));
  const numOrNull = (v: string) => (v === '' ? null : Math.max(0, Math.floor(Number(v))));
  const ctx: PointsCtx = { theirScore, qualified, bestRating: bestRatingOf(Object.values(rows)) };

  async function save() {
    const ok = await run('save', () => saveMatchStats(matchId, Object.values(rows), players), 'تم حفظ الإحصائيات كمسودة — اعتمد المباراة لاحتساب النقاط');
    if (ok) onSaved();
  }

  const n = (v: number | null) => (v == null ? '' : String(v));
  return (
    <div className="stack">
      <div>
        <p className="field-label" style={{ marginBottom: 8 }}>اختر اللاعبين المشاركين ({selected.length})</p>
        <div className="row wrap gap-2">
          {players.map(p => (
            <button key={p.id} type="button" onClick={() => toggle(p.id)} className={`tab ${rows[p.id] ? 'tab-active' : ''}`}>{p.name}</button>
          ))}
        </div>
      </div>
      {theirScore === 0 ? <Notice tone="green">🧤 <b>كلين شيت!</b> ما استقبلنا ولا هدف، فالحارس والدفاع والظهير والارتكاز ياخذون 5 نقاط تلقائياً عند الاعتماد.</Notice>
        : <Notice tone="blue">🧤 الكلين شيت ينحسب تلقائياً: إذا كانت نتيجة الخصم <b>0</b> في "تعديل المباراة"، ياخذ الحارس والدفاع والظهير والارتكاز 5 نقاط.</Notice>}
      {Object.values(rows).some(r => r.source === 'ai') && <Notice tone="blue">🤖 بعض القيم مستخرجة آلياً (مسودة). راجعها وعدّلها قبل الاعتماد.</Notice>}
      {selected.length > 0 && (
        <div className="table-wrap">
          <table className="table stats-input">
            <thead><tr>
              <th>اللاعب</th><th className="num">أساسي</th><th className="num">المركز</th><th className="num">أهداف</th><th className="num">صناعة</th>
              <th className="num">تصديات</th><th className="num">تصدي جزاء</th><th className="num">التقييم /10</th>
              <th className="num">تسديدات</th><th className="num">تمريرات</th><th className="num">افتكاكات</th><th className="num">نقاط متوقعة</th>
            </tr></thead>
            <tbody>
              {selected.map(p => { const r = rows[p.id]; return (
                <tr key={p.id}>
                  <td><div className="row gap-2"><Avatar src={p.avatar_url} name={p.name} size={28} /><div><b>{p.name}</b><div className="muted small">{posLabel(p.primary_position)}</div></div>
                    {r.source === 'ai' && <Badge tone="blue">آلي</Badge>}</div></td>
                  <td className="num"><input type="checkbox" checked={r.is_starter ?? true} onChange={e => upd(p.id, 'is_starter', e.target.checked)} style={{ width: 20, height: 20, accentColor: '#D7BF5F' }} /></td>
                  <td className="num"><select className="input input-sm" style={{ width: 84 }} value={r.position || p.primary_position || ''} onChange={e => upd(p.id, 'position', e.target.value)}>
                    {POSITIONS.map(([k]) => <option key={k} value={k}>{k}</option>)}</select></td>
                  <td className="num"><input className="input input-sm" type="number" min={0} inputMode="numeric" value={r.goals} onChange={e => upd(p.id, 'goals', numOrNull(e.target.value) ?? 0)} /></td>
                  <td className="num"><input className="input input-sm" type="number" min={0} inputMode="numeric" value={r.assists} onChange={e => upd(p.id, 'assists', numOrNull(e.target.value) ?? 0)} /></td>
                  <td className="num"><input className="input input-sm" type="number" min={0} inputMode="numeric" placeholder="—" value={n(r.saves)} onChange={e => upd(p.id, 'saves', numOrNull(e.target.value))} /></td>
                  <td className="num"><input className="input input-sm" type="number" min={0} inputMode="numeric" value={r.penalty_saves || 0} onChange={e => upd(p.id, 'penalty_saves', numOrNull(e.target.value) ?? 0)} /></td>
                  <td className="num">
                    <div className="row gap-1" style={{ justifyContent: 'center' }}>
                      <input className="input input-sm" type="number" min={1} max={10} step={0.1} inputMode="decimal" placeholder="—" value={n(r.rating)}
                        onChange={e => upd(p.id, 'rating', e.target.value === '' ? null : Number(e.target.value))} />
                      <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} title="نقاط القوة" aria-label="نقاط القوة" onClick={() => setStrengthFor(p.id)}>★</button>
                    </div>
                  </td>
                  <td className="num"><input className="input input-sm" type="number" min={0} inputMode="numeric" placeholder="—" value={n(r.shots)} onChange={e => upd(p.id, 'shots', numOrNull(e.target.value))} /></td>
                  <td className="num"><input className="input input-sm" type="number" min={0} inputMode="numeric" placeholder="—" value={n(r.passes_completed)} onChange={e => upd(p.id, 'passes_completed', numOrNull(e.target.value))} /></td>
                  <td className="num"><input className="input input-sm" type="number" min={0} inputMode="numeric" placeholder="—" value={n(r.tackles_won)} onChange={e => upd(p.id, 'tackles_won', numOrNull(e.target.value))} /></td>
                  <td className="num gold"><b>{previewPoints(r, ctx, p.primary_position)}</b></td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">الكلين شيت ولاعب المباراة (أعلى تقييم) ينحسبون تلقائياً. التسديدات والتمريرات والافتكاكات للتحليلات فقط وما عليها نقاط. <a href="/points-guide/" className="gold">كيف تنحسب النقاط؟</a></p>
      <Button loading={busy === 'save'} onClick={save}>حفظ الإحصائيات</Button>

      <Modal open={!!strengthFor} onClose={() => setStrengthFor(null)} title="أبرز ما تميّز به اللاعب">
        {strengthFor && rows[strengthFor] && (
          <div className="row wrap gap-2">
            {STRENGTHS.map(s => { const on = rows[strengthFor].strengths.includes(s); return (
              <button key={s} type="button" className={`tab ${on ? 'tab-active' : ''}`}
                onClick={() => upd(strengthFor, 'strengths', on ? rows[strengthFor].strengths.filter(x => x !== s) : [...rows[strengthFor].strengths, s])}>{s}</button>
            ); })}
          </div>
        )}
      </Modal>
    </div>
  );
}
