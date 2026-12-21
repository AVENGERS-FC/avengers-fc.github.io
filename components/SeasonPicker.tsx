'use client';
import type { Season } from '@/lib/data';

export function SeasonPicker({ seasons, value, onChange }: { seasons: Season[]; value: string; onChange: (v: string) => void }) {
  return (
    <select className="input" style={{ width: 'auto', minHeight: 40 }} value={value} onChange={e => onChange(e.target.value)} aria-label="الموسم">
      <option value="all">كل المواسم</option>
      {seasons.map(s => <option key={s.id} value={s.id}>{s.name}{s.is_current ? ' (الحالي)' : ''}</option>)}
    </select>
  );
}
