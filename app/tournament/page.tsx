'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { fmtDate } from '@/lib/format';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Stat, q, useAction, useData } from '@/components/ui';
import { MatchCard } from '@/components/MatchCard';
import { TournamentForm, T_STATUS } from '@/components/TournamentForm';

export default function Page() { return <Suspense fallback={<Loading />}><TournamentPage /></Suspense>; }

const blank = { team_name: '', played: 0, won: 0, drawn: 0, lost: 0, goals_for: 0, goals_against: 0, points: 0 };

function TournamentPage() {
  const id = useSearchParams().get('id') || '';
  const router = useRouter();
  const { isAdmin } = useAuth();
  const [edit, setEdit] = useState(false);
  const [row, setRow] = useState<any>(null);
  const { busy, run } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    const [t, tm, st] = await Promise.all([
      q<any>(supabase.from('tournaments').select('*, seasons(name)').eq('id', id).single()),
      q<any[]>(supabase.from('tournament_matches').select('stage, matches(*)').eq('tournament_id', id)),
      q<any[]>(supabase.from('tournament_standings').select('*').eq('tournament_id', id)),
    ]);
    tm.sort((a, b) => +new Date(a.matches.scheduled_at) - +new Date(b.matches.scheduled_at));
    st.sort((a, b) => b.points - a.points || (b.goals_for - b.goals_against) - (a.goals_for - a.goals_against) || b.goals_for - a.goals_for);
    return { t, tm, st };
  }, [id]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const { t, tm, st } = data!;
  const done = tm.filter(x => x.matches.is_approved);
  const w = done.filter(x => x.matches.our_score > x.matches.their_score).length;
  const stages = [...new Set(tm.map(x => x.stage || 'بدون مرحلة'))];

  return (
    <div className="stack">
      <Link href="/tournaments" className="muted small">→ كل البطولات</Link>
      <section className="card hero">
        <div className="row between wrap gap-2">
          <div><h1>🏆 {t.name}</h1><p className="muted small">{t.format || '—'}{t.seasons ? ` · ${t.seasons.name}` : ''} · {t.starts_on ? fmtDate(t.starts_on) : ''}{t.ends_on ? ` ← ${fmtDate(t.ends_on)}` : ''}</p></div>
          <div className="row gap-2"><Badge tone={T_STATUS[t.status][1]}>{T_STATUS[t.status][0]}</Badge>{t.result && <Badge tone="gold">{t.result}</Badge>}</div>
        </div>
        {t.notes && <p className="mt-3">{t.notes}</p>}
        {isAdmin && <div className="row gap-2 mt-3"><Button small variant="ghost" onClick={() => setEdit(true)}>تعديل</Button>
          <Button small variant="danger" loading={busy === 'del'} onClick={async () => {
            if (!confirm('حذف البطولة؟ (المباريات تبقى في السجل)')) return;
            if (await run('del', async () => supabase.from('tournaments').delete().eq('id', t.id), 'تم الحذف')) router.push('/tournaments');
          }}>حذف</Button></div>}
      </section>

      <div className="grid g4"><Stat label="المباريات" value={tm.length} /><Stat label="المعتمدة" value={done.length} /><Stat label="انتصارات" value={w} tone="green" /><Stat label="المراحل" value={stages.length} /></div>

      <Card title="جدول الترتيب" actions={isAdmin && <Button small onClick={() => setRow({ ...blank })}>+ فريق</Button>}>
        {st.length ? <div className="table-wrap"><table className="table">
          <thead><tr><th>#</th><th>الفريق</th><th className="num">لعب</th><th className="num">ف</th><th className="num">ت</th><th className="num">خ</th><th className="num">له</th><th className="num">عليه</th><th className="num">الفارق</th><th className="num">نقاط</th>{isAdmin && <th />}</tr></thead>
          <tbody>{st.map((r, i) => (
            <tr key={r.id} style={/avengers/i.test(r.team_name) ? { background: '#d7bf5f14' } : undefined}>
              <td>{i + 1}</td><td><b>{r.team_name}</b></td><td className="num">{r.played}</td><td className="num">{r.won}</td><td className="num">{r.drawn}</td><td className="num">{r.lost}</td>
              <td className="num">{r.goals_for}</td><td className="num">{r.goals_against}</td><td className="num ltr">{r.goals_for - r.goals_against}</td><td className="num gold"><b>{r.points}</b></td>
              {isAdmin && <td><Button small variant="ghost" onClick={() => setRow(r)}>تعديل</Button></td>}
            </tr>))}</tbody></table></div> : <Empty title="لم يُضف جدول ترتيب" text={isAdmin ? 'أضف الفرق المشاركة وحدّث الجدول بعد كل جولة' : undefined} />}
      </Card>

      {stages.map(s => (
        <Card key={s} title={s}>
          <div className="col gap-2">{tm.filter(x => (x.stage || 'بدون مرحلة') === s).map(x => <MatchCard key={x.matches.id} m={x.matches} />)}</div>
        </Card>
      ))}
      {!tm.length && <Card><Empty title="لا مباريات مرتبطة" text={isAdmin ? 'اربط المباريات بالبطولة من نموذج المباراة' : undefined} /></Card>}

      <Modal open={edit} onClose={() => setEdit(false)} title="تعديل البطولة"><TournamentForm t={t} onSaved={() => { setEdit(false); reload(); }} /></Modal>
      <Modal open={!!row} onClose={() => setRow(null)} title={row?.id ? 'تعديل فريق' : 'إضافة فريق'}>
        {row && <form className="form" onSubmit={async e => {
          e.preventDefault();
          const { id: rid, ...rest } = row;
          const payload = { ...rest, tournament_id: t.id };
          if (await run('row', async () => rid ? supabase.from('tournament_standings').update(payload).eq('id', rid) : supabase.from('tournament_standings').insert(payload), 'تم الحفظ')) { setRow(null); reload(); }
        }}>
          <Field label="اسم الفريق"><Input value={row.team_name} onChange={e => setRow({ ...row, team_name: e.target.value })} required /></Field>
          <div className="grid g4">
            {([['played', 'لعب'], ['won', 'فوز'], ['drawn', 'تعادل'], ['lost', 'خسارة'], ['goals_for', 'له'], ['goals_against', 'عليه'], ['points', 'النقاط']] as const).map(([k, l]) => (
              <Field key={k} label={l}><Input type="number" min={0} inputMode="numeric" value={row[k]} onChange={e => setRow({ ...row, [k]: Number(e.target.value) })} /></Field>
            ))}
          </div>
          <div className="row gap-2"><Button loading={busy === 'row'} type="submit">حفظ</Button>
            {row.id && <Button type="button" variant="danger" onClick={async () => { if (await run('rdel', async () => supabase.from('tournament_standings').delete().eq('id', row.id), 'تم الحذف')) { setRow(null); reload(); } }}>حذف</Button>}</div>
        </form>}
      </Modal>
    </div>
  );
}
