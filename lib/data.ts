'use client';
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from './auth';

export type Season = { id: string; name: string; starts_on: string; ends_on: string | null; is_current: boolean };

/** قائمة المواسم + الموسم المختار (افتراضياً الحالي) */
export function useSeasons() {
  const { currentSeasonId } = useAuth();
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [season, setSeason] = useState<string>('all');
  useEffect(() => {
    supabase.from('seasons').select('*').order('starts_on', { ascending: false }).then(({ data }) => {
      setSeasons((data as Season[]) || []);
    });
  }, []);
  useEffect(() => { if (currentSeasonId) setSeason(currentSeasonId); }, [currentSeasonId]);
  return { seasons, season, setSeason };
}

/** يضيف فلتر الموسم إلى استعلام إن لم يكن "all" */
export function bySeason<T extends { eq: (c: string, v: any) => T }>(query: T, season: string, col = 'season_id'): T {
  return season && season !== 'all' ? query.eq(col, season) : query;
}

/** يجمع صفوف عرض إحصائيات الموسم لكل لاعب (عند اختيار كل المواسم) */
export function sumByPlayer<T extends Record<string, any>>(rows: T[], keys: string[]): T[] {
  const m = new Map<string, any>();
  for (const r of rows) {
    const cur = m.get(r.player_id);
    if (!cur) m.set(r.player_id, { ...r });
    else for (const k of keys) cur[k] = Number(cur[k] || 0) + Number(r[k] || 0);
  }
  return [...m.values()];
}
