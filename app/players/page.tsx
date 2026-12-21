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
    const [players, points, stats] = await Promise.all([
      q<any[]>(supabase.from('players').select('*').order('name')),
      q<any[]>(supabase.from('v_player_points').select('player_id, points')),
      q<any[]>(supabase.from('v_player_season_stats').select('player_id, appearances, goals')),
    ]);
    const sum = (rows: any[], k: string) => rows.reduce((m, r) => m.set(r.player_id, (m.get(r.player_id) || 0) + Number(r[k] || 0)), new Map<string, number>());
    const pts = sum(points, 'points'), apps = sum(stats, 'appearances'), goals = sum(stats, 'goals');
    const ranked = [...players].map(p => ({ ...p, points: pts.get(p.id) || 0, apps: apps.get(p.id) || 0, goals: goals.get(p.id) || 0 }))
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
        <div className="grid g3">
          {list.map(p => {
            const rank = (data || []).filter(x => x.status === 'active').findIndex(x => x.id === p.id) + 1;
            return (
              <Link key={p.id} href={`/player?id=${p.id}`} className="card row gap-3" style={{ padding: 14 }}>
                <Avatar src={p.avatar_url} name={p.name} size={54} />
                <div className="grow">
                  <div className="row between gap-2"><b>{p.name}</b>{p.status === 'suspended' ? <Badge tone="red">معلّق</Badge> : rank > 0 && <span className={`rank rank-${rank}`}>{rank}</span>}</div>
                  <div className="muted small ltr" style={{ textAlign: 'right' }}>{p.fc_id}</div>
                  <div className="row gap-2 small mt-2 wrap"><Badge tone="gold">{posLabel(p.primary_position)}</Badge>
                    <span className="muted">{p.apps} مباراة · {p.goals} هدف · <b className="gold">{p.points}</b> نقطة</span></div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : <Card><Empty title="لا يوجد لاعبون" text={isAdmin ? 'اقبل طلبات الانضمام من لوحة الإدارة' : undefined} /></Card>}
    </div>
  );
}
