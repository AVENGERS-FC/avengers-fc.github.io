'use client';
import { supabase } from '@/lib/supabase';
import { useSeasons } from '@/lib/data';
import { fmtDate, pct, resultOf } from '@/lib/format';
import { Card, Empty, ErrorBox, Loading, PageHeader, Stat, q, useData } from '@/components/ui';
import { Bars, FormGuide, LineChart, Ring } from '@/components/charts';
import { SeasonPicker } from '@/components/SeasonPicker';

export default function AnalyticsPage() {
  const { seasons, season, setSeason } = useSeasons();
  const { data, loading, error, reload } = useData(async () => {
    let mq = supabase.from('matches').select('*').eq('status', 'completed').eq('is_approved', true).order('scheduled_at');
    if (season !== 'all') mq = mq.eq('season_id', season);
    const matches = await q<any[]>(mq);
    const ids = matches.map(m => m.id);
    const stats = ids.length ? await q<any[]>(supabase.from('player_statistics').select('*, players(name)').in('match_id', ids)) : [];
    return { matches, stats };
  }, [season]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const { matches, stats } = data!;
  const n = matches.length;
  const W = matches.filter(m => resultOf(m) === 'W').length, D = matches.filter(m => resultOf(m) === 'D').length, L = n - W - D;
  const gf = matches.reduce((a, m) => a + m.our_score, 0), ga = matches.reduce((a, m) => a + m.their_score, 0);
  const cleanSheets = matches.filter(m => m.their_score === 0).length;
  const scoredIn = matches.filter(m => m.our_score > 0).length;

  // تطور مستوى الفريق: معدل النقاط (3/1/0) لآخر 5 مباريات
  let acc: number[] = [];
  const form = matches.map(m => {
    acc = [...acc, resultOf(m) === 'W' ? 3 : resultOf(m) === 'D' ? 1 : 0].slice(-5);
    return { label: `ضد ${m.opponent} · ${fmtDate(m.scheduled_at)}`, value: Number((acc.reduce((a, b) => a + b, 0) / acc.length).toFixed(2)) };
  });

  // حسب الخصم
  const opp = new Map<string, any>();
  matches.forEach(m => {
    const o = opp.get(m.opponent) || { name: m.opponent, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 };
    o.p++; o.gf += m.our_score; o.ga += m.their_score; const r = resultOf(m); if (r === 'W') o.w++; else if (r === 'D') o.d++; else o.l++;
    opp.set(m.opponent, o);
  });

  // أكثر اللاعبين مساهمة
  const contrib = new Map<string, any>();
  stats.forEach(s => { const c = contrib.get(s.player_id) || { name: s.players?.name, g: 0, a: 0 }; c.g += s.goals; c.a += s.assists; contrib.set(s.player_id, c); });
  const contributors = [...contrib.values()].map(c => ({ label: c.name, value: c.g + c.a, sub: `${c.g} هدف · ${c.a} صناعة` })).filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 8);

  const hasPasses = stats.some(s => s.passes_completed != null), hasTackles = stats.some(s => s.tackles_won != null);
  const avgOf = (k: string) => { const v = matches.filter(m => m[k] != null); return v.length ? { avg: v.reduce((a, m) => a + m[k], 0) / v.length, n: v.length } : null; };
  const poss = avgOf('possession'), shots = avgOf('shots'), sot = avgOf('shots_on_target'), oppShots = avgOf('opp_shots');
  const sum = (k: string) => stats.reduce((a, s) => a + (s[k] || 0), 0);

  return (
    <div className="stack">
      <PageHeader title="تحليلات أداء النادي" subtitle="مبنية على المباريات المعتمدة فقط" actions={<SeasonPicker seasons={seasons} value={season} onChange={setSeason} />} />
      {!n ? <Card><Empty title="لا توجد مباريات معتمدة" text="تظهر التحليلات بعد اعتماد نتائج المباريات" /></Card> : (<>
        <div className="grid g4">
          <div className="stat row between"><Ring value={pct(W, n)} label="فوز" /><div className="small"><div className="gold">{W} فوز</div><div>{D} تعادل</div><div style={{ color: 'var(--red)' }}>{L} خسارة</div></div></div>
          <Stat label="معدل الأهداف المسجلة" value={(gf / n).toFixed(2)} tone="gold" hint={`${gf} هدف في ${n} مباراة`} />
          <Stat label="معدل الأهداف المستقبلة" value={(ga / n).toFixed(2)} tone="red" hint={`${ga} هدف`} />
          <Stat label="شباك نظيفة" value={cleanSheets} tone="green" hint={`${pct(cleanSheets, n)}% من المباريات`} />
        </div>

        <Card title="نتائج آخر المباريات"><FormGuide results={matches.slice(-10).map(resultOf)} /></Card>

        <Card title="تطور مستوى الفريق" actions={<span className="muted small">معدل النقاط لآخر 5 مباريات (من 3)</span>}>
          <LineChart data={form} max={3} />
        </Card>

        <div className="grid g2 stack-sm">
          <Card title="أكثر اللاعبين مساهمة في الأهداف">{contributors.length ? <Bars rows={contributors} /> : <Empty title="لا بيانات" />}</Card>
          <Card title="إحصائيات هجومية ودفاعية">
            <table className="table"><tbody>
              <tr><td>سجّلنا في</td><td className="num"><b>{scoredIn}</b> / {n} مباراة</td></tr>
              <tr><td>أكبر فوز</td><td className="num ltr">{(() => { const m = [...matches].sort((a, b) => (b.our_score - b.their_score) - (a.our_score - a.their_score))[0]; return m && m.our_score > m.their_score ? `${m.our_score}-${m.their_score} (${m.opponent})` : '—'; })()}</td></tr>
              <tr><td>مجموع التمريرات الصحيحة</td><td className="num">{hasPasses ? sum('passes_completed') : <span className="muted small">غير متاح</span>}</td></tr>
              <tr><td>مجموع الافتكاكات الصحيحة</td><td className="num">{hasTackles ? sum('tackles_won') : <span className="muted small">غير متاح</span>}</td></tr>
              <tr><td>التصديات</td><td className="num">{sum('saves')}</td></tr>
              <tr><td>متوسط الاستحواذ</td><td className="num">{poss ? `${poss.avg.toFixed(0)}% (${poss.n} مباراة)` : <span className="muted small">غير متاح</span>}</td></tr>
              <tr><td>متوسط تسديداتنا / الخصم</td><td className="num">{shots ? `${shots.avg.toFixed(1)} / ${oppShots ? oppShots.avg.toFixed(1) : '—'}` : <span className="muted small">غير متاح</span>}</td></tr>
              <tr><td>دقة التسديد (على المرمى)</td><td className="num">{shots && sot ? `${pct(sot.avg, shots.avg)}%` : <span className="muted small">غير متاح</span>}</td></tr>
            </tbody></table>
            <p className="muted small mt-2">تُعرض الإحصائيات التفصيلية فقط عند توفر بيانات مؤكدة.</p>
          </Card>
        </div>

        <Card title="الأداء حسب الخصم">
          <div className="table-wrap"><table className="table">
            <thead><tr><th>الخصم</th><th className="num">لعب</th><th className="num">ف</th><th className="num">ت</th><th className="num">خ</th><th className="num">له</th><th className="num">عليه</th><th className="num">نسبة الفوز</th></tr></thead>
            <tbody>{[...opp.values()].sort((a, b) => b.p - a.p).map(o => (
              <tr key={o.name}><td><b>{o.name}</b></td><td className="num">{o.p}</td><td className="num">{o.w}</td><td className="num">{o.d}</td><td className="num">{o.l}</td><td className="num">{o.gf}</td><td className="num">{o.ga}</td><td className="num gold">{pct(o.w, o.p)}%</td></tr>
            ))}</tbody></table></div>
        </Card>
      </>)}
    </div>
  );
}
