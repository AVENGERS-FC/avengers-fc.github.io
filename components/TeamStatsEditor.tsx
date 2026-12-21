'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Badge, Button, Field, Input, useAction } from './ui';

export type TeamStatsRow = {
  possession: number | null; shots: number | null; shots_on_target: number | null;
  team_passes: number | null; team_tackles: number | null; opp_shots: number | null; team_stats_source?: 'manual' | 'ai' | null;
};
export const TEAM_FIELDS: [keyof TeamStatsRow, string][] = [
  ['possession', 'الاستحواذ %'], ['shots', 'تسديداتنا'], ['shots_on_target', 'على المرمى'],
  ['opp_shots', 'تسديدات الخصم'], ['team_passes', 'تمريراتنا الصحيحة'], ['team_tackles', 'افتكاكاتنا'],
];

/** عرض إحصائيات الفريق (للجميع) */
export function TeamStatsView({ m }: { m: TeamStatsRow }) {
  if (TEAM_FIELDS.every(([k]) => m[k] == null)) return <p className="muted small">لم تُسجّل إحصائيات الفريق لهذه المباراة.</p>;
  return (
    <div className="grid g3">
      {TEAM_FIELDS.map(([k, l]) => (
        <div key={k} className="stat"><div className="stat-value">{m[k] == null ? <span className="muted small">غير متاح</span> : `${m[k]}${k === 'possession' ? '%' : ''}`}</div><div className="stat-label">{l}</div></div>
      ))}
    </div>
  );
}

/** تحرير إحصائيات الفريق (للإدارة قبل الاعتماد) */
export function TeamStatsEditor({ matchId, initial, onSaved }: { matchId: string; initial: TeamStatsRow; onSaved: () => void }) {
  const [f, setF] = useState<TeamStatsRow>(initial);
  const { busy, run } = useAction();
  const num = (v: string) => (v === '' ? null : Math.max(0, Math.floor(Number(v))));
  return (
    <div className="stack">
      {f.team_stats_source === 'ai' && <Badge tone="blue">قيم مستخرجة آلياً — راجعها</Badge>}
      <div className="grid g3">
        {TEAM_FIELDS.map(([k, l]) => (
          <Field key={k} label={l}>
            <Input type="number" min={0} max={k === 'possession' ? 100 : undefined} inputMode="numeric" placeholder="غير متاح"
              value={f[k] == null ? '' : String(f[k])} onChange={e => setF({ ...f, [k]: num(e.target.value), team_stats_source: 'manual' })} />
          </Field>
        ))}
      </div>
      <Button variant="ghost" loading={busy === 'team'} onClick={async () => {
        if (f.possession != null && f.possession > 100) return;
        const { team_stats_source, ...vals } = f;
        if (await run('team', async () => supabase.from('matches').update({ ...vals, team_stats_source: team_stats_source || 'manual' }).eq('id', matchId), 'تم حفظ إحصائيات الفريق')) onSaved();
      }}>حفظ إحصائيات الفريق</Button>
    </div>
  );
}
