'use client';
import Link from 'next/link';
import { MATCH_STATUS, MATCH_TYPES } from '@/lib/constants';
import { fmtDateTime, resultOf } from '@/lib/format';
import { Badge, Logo } from './ui';
import { LEG_LABEL } from '@/lib/cup';

export type Match = {
  id: string; opponent: string; scheduled_at: string; match_type: string; our_score: number | null; their_score: number | null;
  status: 'upcoming' | 'live' | 'completed' | 'cancelled'; is_approved: boolean; youtube_url: string | null; report: string | null;
  season_id: string | null; video_path: string | null; leg?: 'first' | 'second' | 'decider' | null;
};

export function MatchCard({ m }: { m: Match }) {
  const r = resultOf(m);
  const tone = m.status === 'live' ? 'red' : m.status === 'cancelled' ? 'muted' : m.status === 'upcoming' ? 'blue' : r === 'W' ? 'green' : r === 'L' ? 'red' : 'muted';
  return (
    <Link href={`/match?id=${m.id}`} className="match-card">
      <Logo size={34} />
      <div className="grow">
        <b className="match-card-title">ضد {m.opponent}</b>
        <div className="muted small">{fmtDateTime(m.scheduled_at)} · {MATCH_TYPES[m.match_type] || m.match_type}{m.leg ? ` · ${LEG_LABEL[m.leg]}` : ''}</div>
        <div className="mt-1"><Badge tone={tone as any}>{m.status === 'completed' ? (m.is_approved ? 'معتمدة' : 'بانتظار الاعتماد') : MATCH_STATUS[m.status]}</Badge>
          {m.status === 'completed' && m.their_score === 0 && <span className="small" style={{ marginInlineStart: 6 }} title="كلين شيت">🧤</span>}</div>
      </div>
      {m.our_score != null && m.their_score != null && (
        <div className="score" style={{ color: r === 'W' ? 'var(--green)' : r === 'L' ? 'var(--red)' : '#fff' }}>{m.our_score} - {m.their_score}</div>
      )}
    </Link>
  );
}
