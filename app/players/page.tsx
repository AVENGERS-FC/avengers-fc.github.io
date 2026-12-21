'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { POSITIONS, posLabel } from '@/lib/constants';
import { Avatar, Badge, Card, Empty, ErrorBox, Input, Loading, PageHeader, Select, q, useData } from '@/components/ui';

export default function PlayersPage() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const [pos, setPos] = useState('');
  const [status, setStatus] = useState('active');
  const { data, loading, error, reload } = useData(async () => {
    const [players, points, stats, ratings] = await Promise.all([
      q<any[]>(supabase.from('players').select('*').order('name')),
      q<any[]>(supabase.from('v_player_points').select('player_id, points')),
      q<any[]>(supabase.from('v_player_season_stats').select('player_id, appearances, goals')),
      q<any[]>(supabase.from('v_player_rating_avg').select('player_id, avg_rating, rated_matches')),
    ]);
    const sum = (rows: any[], k: string) => rows.reduce((m, r) => m.set(r.player_id, (m.get(r.player_id) || 0) + Number(r[k] || 0)), new Map<string, number>());
    const pts = sum(points, 'points'), apps = sum(stats, 'appearances'), goals = sum(stats, 'goals');
    // متوسط التقييم للعرض فقط (متوسط موزون من القيم المحسوبة في قاعدة البيانات)
    const rSum = new Map<string, number>(), rN = new Map<string, number>();
    ratings.forEach(r => { const n = Number(r.rated_matches || 0); rSum.set(r.player_id, (rSum.get(r.player_id) || 0) + Number(r.avg_rating || 0) * n); rN.set(r.player_id, (rN.get(r.player_id) || 0) + n); });
    const ranked = [...players].map(p => ({ ...p, points: pts.get(p.id) || 0, apps: apps.get(p.id) || 0, goals: goals.get(p.id) || 0,
      rating: rN.get(p.id) ? (rSum.get(p.id)! / rN.get(p.id)!) : null }))
      .sort((a, b) => b.points - a.points);
    return ranked;
  }, []);

  const list = (data || []).filter(p =>
    (!search || p.name.toLowerCase().includes(search.toLowerCase()) || p.fc_id.toLowerCase().includes(search.toLowerCase())) &&
    (!pos || p.primary_position === pos || p.secondary_position === pos) &&
    (status === 'all' || p.status === status));

  return (
    <div>
      <PageHeader title="اللاعبون" subtitle={`${(data || []).filter(p => p.status === 'active').length} لاعب مفعّل`} />
      <div className="grid g3 stack-sm" style={{ marginBottom: 14 }}>
        <Input placeholder="ابحث بالاسم أو معرف FC…" value={search} onChange={e => setSearch(e.target.value)} />
        <Select value={pos} onChange={e => setPos(e.target.value)}><option value="">كل المراكز</option>{POSITIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        {isAdmin && <Select value={status} onChange={e => setStatus(e.target.value)}><option value="active">المفعّلون</option><option value="suspended">المعلّقون</option><option value="all">الكل</option></Select>}
      </div>
      <ErrorBox error={error} retry={reload} />
      {loading ? <Loading /> : list.length ? (
        <div className="pcards">
          {list.map(p => {
            const rank = (data || []).filter(x => x.status === 'active').findIndex(x => x.id === p.id) + 1;
            return (
              <Link key={p.id} href={`/player?id=${p.id}`} className={`pcard${p.status === 'suspended' ? ' pcard-off' : ''}`}>
                <div className="pcard-top">
                  <div className="pcard-num">{p.shirt_number ?? '—'}<small>{p.primary_position || ''}</small></div>
                  {p.status === 'suspended' ? <Badge tone="red">معلّق</Badge> : rank > 0 && <span className={`rank rank-${rank}`}>{rank}</span>}
                </div>
                <div className="pcard-photo"><Avatar src={p.avatar_url} name={p.name} size={84} /></div>
                <div className="pcard-name">{p.name}</div>
                <div className="pcard-fc">{p.fc_id}</div>
                <Badge tone="gold">{posLabel(p.primary_position)}</Badge>
                <div className="pcard-stats">
                  <div><b className="gold">{p.points}</b><span>نقطة</span></div>
                  <div><b>{p.goals}</b><span>هدف</span></div>
                  <div><b>{p.apps}</b><span>مباراة</span></div>
                  <div><b>{p.rating != null ? p.rating.toFixed(1) : '—'}</b><span>التقييم</span></div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : <Card><Empty title="لا يوجد لاعبون" text={isAdmin ? 'اقبل طلبات الانضمام من لوحة الإدارة' : undefined} /></Card>}
    </div>
  );
}
