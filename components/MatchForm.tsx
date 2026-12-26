'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { MATCH_STATUS, MATCH_TYPES } from '@/lib/constants';
import { fromLocalInput, toLocalInput } from '@/lib/format';
import { Button, Field, Input, Select, Textarea, useAction } from './ui';
import type { Match } from './MatchCard';

/** نموذج إضافة/تعديل مباراة (للإدارة) */
export function MatchForm({ match, onSaved }: { match?: Match | null; onSaved: (id: string) => void }) {
  const [f, setF] = useState({
    opponent: match?.opponent || '', scheduled_at: toLocalInput(match?.scheduled_at) || '', match_type: match?.match_type || 'cup',
    status: match?.status || 'upcoming', our_score: match?.our_score ?? '', their_score: match?.their_score ?? '',
    youtube_url: match?.youtube_url || '', report: match?.report || '', season_id: match?.season_id || '',
    tournament_id: '', stage: '', leg: (match as any)?.leg ?? (match ? '' : 'first'),
  } as any);
  const [seasons, setSeasons] = useState<any[]>([]);
  const [tournaments, setTournaments] = useState<any[]>([]);
  const { busy, run } = useAction();
  const locked = !!match?.is_approved;

  useEffect(() => {
    supabase.from('seasons').select('id,name,is_current').order('starts_on', { ascending: false }).then(({ data }) => {
      setSeasons(data || []);
      if (!match) setF((x: any) => ({ ...x, season_id: data?.find((s: any) => s.is_current)?.id || '' }));
    });
    supabase.from('tournaments').select('id,name').neq('status', 'finished').order('created_at', { ascending: false }).then(({ data }) => setTournaments(data || []));
    if (match) supabase.from('tournament_matches').select('*').eq('match_id', match.id).maybeSingle()
      .then(({ data }) => data && setF((x: any) => ({ ...x, tournament_id: data.tournament_id, stage: data.stage || '' })));
  }, [match]);

  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    let id = match?.id;
    const ok = await run('save', async () => {
      const toNum = (v: any) => (v === '' || v == null ? null : Number(v));
      const row: any = {
        opponent: f.opponent.trim(), scheduled_at: fromLocalInput(f.scheduled_at), match_type: f.match_type,
        youtube_url: f.youtube_url.trim() || null, report: f.report.trim() || null,
      };
      if (!locked) Object.assign(row, { status: f.status, our_score: toNum(f.our_score), their_score: toNum(f.their_score), season_id: f.season_id || null, leg: f.leg || null });
      if (row.status === 'completed' && (row.our_score == null || row.their_score == null)) throw new Error('أدخل النتيجة للمباراة المكتملة');
      const res = match
        ? await supabase.from('matches').update(row).eq('id', match.id).select('id').single()
        : await supabase.from('matches').insert(row).select('id').single();
      if (res.error) throw res.error;
      id = res.data.id;
      if (f.tournament_id) {
        const r2 = await supabase.from('tournament_matches').upsert({ tournament_id: f.tournament_id, match_id: id, stage: f.stage || null }, { onConflict: 'match_id' });
        if (r2.error) throw r2.error;
      } else if (match) {
        await supabase.from('tournament_matches').delete().eq('match_id', match.id);
      }
    }, match ? 'تم حفظ التعديلات' : 'تمت إضافة المباراة وإشعار اللاعبين');
    if (ok && id) onSaved(id);
  }

  return (
    <form className="form" onSubmit={save}>
      <Field label="اسم الخصم"><Input value={f.opponent} onChange={set('opponent')} required /></Field>
      <div className="grid g2">
        <Field label="التاريخ والوقت"><Input type="datetime-local" value={f.scheduled_at} onChange={set('scheduled_at')} required /></Field>
        <Field label="نوع المباراة">
          <Select value={f.match_type} onChange={set('match_type')}>{Object.entries(MATCH_TYPES).filter(([k]) => k === 'cup' || k === f.match_type).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
      </div>
      {locked ? <p className="alert alert-gold">النتيجة والحالة مقفلة لأن المباراة معتمدة. أعد فتحها من صفحة المباراة لتعديلها.</p> : (
        <>
          <div className="grid g3">
            <Field label="الحالة">
              <Select value={f.status} onChange={set('status')}>{Object.entries(MATCH_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
            </Field>
            <Field label="أهداف AVENGERS"><Input type="number" min={0} inputMode="numeric" value={f.our_score} onChange={set('our_score')} /></Field>
            <Field label="أهداف الخصم"><Input type="number" min={0} inputMode="numeric" value={f.their_score} onChange={set('their_score')} /></Field>
          </div>
          <Field label="الجولة" hint="الكأس ذهاب وإياب: كل جولة مباراة لحالها بإحصائياتها، والمجموع يحسب التأهل">
            <Select value={f.leg} onChange={set('leg')}><option value="">—</option><option value="first">ذهاب</option><option value="second">إياب</option><option value="decider">فاصلة</option></Select>
          </Field>
          <Field label="الموسم">
            <Select value={f.season_id} onChange={set('season_id')}><option value="">—</option>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          </Field>
        </>
      )}
      <div className="grid g2">
        <Field label="البطولة (اختياري)">
          <Select value={f.tournament_id} onChange={set('tournament_id')}><option value="">بدون</option>{tournaments.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
        </Field>
        <Field label="المرحلة"><Input value={f.stage} onChange={set('stage')} placeholder="مثال: ربع النهائي" disabled={!f.tournament_id} /></Field>
      </div>
      <Field label="رابط YouTube (بث أو تسجيل)"><Input dir="ltr" type="url" value={f.youtube_url} onChange={set('youtube_url')} placeholder="https://youtube.com/..." /></Field>
      <Field label="تقرير المباراة"><Textarea value={f.report} onChange={set('report')} rows={4} /></Field>
      <Button loading={busy === 'save'} type="submit">{match ? 'حفظ' : 'إضافة المباراة'}</Button>
    </form>
  );
}
