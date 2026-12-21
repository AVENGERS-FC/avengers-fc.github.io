'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Button, Field, Input, Select, Textarea, q, useAction, useData } from './ui';

export const T_STATUS: Record<string, [string, any]> = { upcoming: ['قادمة', 'blue'], ongoing: ['جارية', 'gold'], finished: ['منتهية', 'muted'] };

export function TournamentForm({ t, onSaved }: { t?: any; onSaved: (id: string) => void }) {
  const [f, setF] = useState<any>(t || { name: '', format: '', starts_on: '', ends_on: '', status: 'upcoming', result: '', is_achievement: false, notes: '', season_id: '' });
  const { data: seasons } = useData(() => q<any[]>(supabase.from('seasons').select('id,name').order('starts_on', { ascending: false })), []);
  const { busy, run } = useAction();
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <form className="form" onSubmit={async e => {
      e.preventDefault();
      let id = t?.id;
      const row = { name: f.name.trim(), format: f.format || null, starts_on: f.starts_on || null, ends_on: f.ends_on || null, status: f.status,
        result: f.result || null, is_achievement: !!f.is_achievement, notes: f.notes || null, season_id: f.season_id || null };
      const ok = await run('save', async () => {
        const r = t ? await supabase.from('tournaments').update(row).eq('id', t.id).select('id').single() : await supabase.from('tournaments').insert(row).select('id').single();
        if (r.error) throw r.error; id = r.data.id;
      }, 'تم الحفظ');
      if (ok) onSaved(id);
    }}>
      <Field label="اسم البطولة"><Input value={f.name} onChange={set('name')} required /></Field>
      <div className="grid g2">
        <Field label="النظام"><Input value={f.format || ''} onChange={set('format')} placeholder="دوري / خروج مغلوب / مجموعات" /></Field>
        <Field label="الموسم"><Select value={f.season_id || ''} onChange={set('season_id')}><option value="">—</option>{seasons?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="البداية"><Input type="date" value={f.starts_on || ''} onChange={set('starts_on')} /></Field>
        <Field label="النهاية"><Input type="date" value={f.ends_on || ''} onChange={set('ends_on')} /></Field>
        <Field label="الحالة"><Select value={f.status} onChange={set('status')}>{Object.entries(T_STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="نتيجة النادي"><Input value={f.result || ''} onChange={set('result')} placeholder="بطل / وصيف / نصف النهائي" /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={!!f.is_achievement} onChange={set('is_achievement')} /> تُعرض كإنجاز في قاعة الإنجازات</label>
      <Field label="ملاحظات"><Textarea value={f.notes || ''} onChange={set('notes')} /></Field>
      <Button loading={busy === 'save'} type="submit">حفظ</Button>
    </form>
  );
}

