'use client';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useSeasons, sumByPlayer } from '@/lib/data';
import { fmtDateTime, pct, resultOf } from '@/lib/format';
import { Avatar, Badge, Card, Empty, ErrorBox, Loading, Logo, PageHeader, Stat, q, useData } from '@/components/ui';
import { MATCH_STATUS, MATCH_TYPES } from '@/lib/constants';
import { Bars, FormGuide, LineChart, Ring } from '@/components/charts';
import { MatchCard, type Match } from '@/components/MatchCard';
import { SeasonPicker } from '@/components/SeasonPicker';

export default function Dashboard() {
  const { player, profile, isAdmin } = useAuth();
  const { seasons, season, setSeason } = useSeasons();
  const s = season;

  const { data, loading, error, reload } = useData(async () => {
    const sf = <T,>(qq: any) => (s !== 'all' ? qq.eq('season_id', s) : qq) as T;
    const [done, upcoming, stats, points, ratingsRaw, notes, pending, roster, titles] = await Promise.all([
      q<Match[]>(sf<any>(supabase.from('matches').select('*').eq('status', 'completed').eq('is_approved', true)).order('scheduled_at', { ascending: true })),
      q<Match[]>(supabase.from('matches').select('*').in('status', ['upcoming', 'live']).order('scheduled_at').limit(4)),
      q<any[]>(sf<any>(supabase.from('v_player_season_stats').select('*'))),
      q<any[]>(sf<any>(supabase.from('v_player_points').select('*'))),
      q<any[]>(sf<any>(supabase.from('v_player_rating_avg').select('*'))),
      q<any[]>(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(5)),
      isAdmin ? supabase.from('membership_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending').then(r => r.count || 0) : Promise.resolve(0),
      q<any[]>(supabase.from('players').select('id,name,avatar_url')),
      supabase.from('tournaments').select('id', { count: 'exact', head: true }).eq('result', 'بطل').then(r => r.count || 0),
    ]);
    const ratings = ratingsRaw.map(r => ({ ...r, players: roster.find(p => p.id === r.player_id) }));
    return { done, upcoming, stats: sumByPlayer(stats, ['goals', 'assists', 'passes', 'tackles', 'appearances']), points: sumByPlayer(points, ['points']), ratings, notes, pending, titles };
  }, [s, isAdmin]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const d = data!;
  const played = d.done.length;
  const w = d.done.filter(m => resultOf(m) === 'W').length;
  const dr = d.done.filter(m => resultOf(m) === 'D').length;
  const l = played - w - dr;
  const gf = d.done.reduce((a, m) => a + (m.our_score || 0), 0);
  const ga = d.done.reduce((a, m) => a + (m.their_score || 0), 0);
  const cleanSheets = d.done.filter(m => m.their_score === 0).length;
  const last5 = [...d.done].reverse().slice(0, 5);
  const scorers = [...d.stats].sort((a, b) => b.goals - a.goals).filter(x => x.goals > 0).slice(0, 5);
  const pts = [...d.points].sort((a, b) => b.points - a.points);
  const rated = s === 'all'
    ? Object.values(d.ratings.reduce((acc: any, r: any) => {
        const c = acc[r.player_id] || { ...r, sum: 0, n: 0 }; c.sum += Number(r.avg_rating) * r.rated_matches; c.n += r.rated_matches; c.avg_rating = (c.sum / c.n).toFixed(2); acc[r.player_id] = c; return acc;
      }, {})) as any[]
    : d.ratings;
  const topRated = [...rated].sort((a, b) => b.avg_rating - a.avg_rating).slice(0, 5);
  const myRank = player ? pts.findIndex(p => p.player_id === player.id) + 1 : 0;

  return (
    <div className="stack">
      <section className="club-hero" aria-label="واجهة نادي AVENGERS">
        <div className="club-hero-bg" aria-hidden="true" />
        <div className="club-hero-top">
          <span className="club-hero-kicker">EA SPORTS FC 27 · PRO CLUBS</span>
          {myRank > 0 && <span className="badge badge-gold">ترتيبك #{myRank}</span>}
        </div>
        <div className="club-hero-body">
          <Logo size={96} className="club-hero-logo" />
          <div className="grow">
            <h1 className="club-hero-name">AVENGERS</h1>
            <p className="club-hero-tag">نادي الأبطال… هنا تُصنع الانتصارات 🏆</p>
            <p className="club-hero-sub">أهلاً {player?.name || profile?.display_name || ''} 👋</p>
          </div>
        </div>
        <div className="club-hero-actions">
          <Link href="/players" className="btn btn-gold">عرض الفريق</Link>
          <Link href="/matches" className="btn btn-outline">استعراض المباريات</Link>
        </div>
        <div className="club-hero-meta">
          {d.titles > 0 && <Link href="/hall-of-fame" className="trophy-count" aria-label={`${d.titles} بطولات`}><span>🏆</span><b className="num">{d.titles}</b><small>بطولات</small></Link>}
          <FormGuide results={last5.map(resultOf).reverse()} />
          <div className="club-hero-ring"><Ring value={pct(w, played)} label="نسبة الفوز" /></div>
        </div>
      </section>

      {isAdmin && d.pending > 0 && (
        <Link href="/admin" className="alert alert-gold"><span>📥 لديك {d.pending} طلب انضمام بانتظار المراجعة</span><b>مراجعة ←</b></Link>
      )}

      {d.upcoming[0] && (
        <Link href={`/match?id=${d.upcoming[0].id}`} className="spotlight">
          <div className="row between gap-2 wrap">
            <span className="spotlight-label">{d.upcoming[0].status === 'live' ? '🔴 مباشر الآن' : 'المباراة القادمة'}</span>
            <Badge tone={d.upcoming[0].status === 'live' ? 'red' : 'blue'}>{MATCH_STATUS[d.upcoming[0].status]}</Badge>
          </div>
          <div className="spotlight-vs">
            <div className="spotlight-team"><Logo size={64} /><span>AVENGERS</span></div>
            <span className="spotlight-x">VS</span>
            <div className="spotlight-team"><span className="spotlight-shield">{d.upcoming[0].opponent.trim().charAt(0).toUpperCase()}</span><span>{d.upcoming[0].opponent}</span></div>
          </div>
          <div className="spotlight-when"><span>🗓️ {fmtDateTime(d.upcoming[0].scheduled_at)}</span><span>·</span><span>{MATCH_TYPES[d.upcoming[0].match_type] || d.upcoming[0].match_type}</span></div>
        </Link>
      )}

      <PageHeader title="إحصائيات الموسم" subtitle="أرقام النادي في المباريات المعتمدة"
        actions={<SeasonPicker seasons={seasons} value={season} onChange={setSeason} />} />

      <div className="grid g4">
        <Stat label="المباريات" value={played} />
        <Stat label="انتصارات" value={w} tone="green" />
        <Stat label="تعادلات" value={dr} />
        <Stat label="هزائم" value={l} tone="red" />
        <Stat label="أهداف مسجلة" value={gf} tone="gold" />
        <Stat label="أهداف مستقبلة" value={ga} />
        <Stat label="فارق الأهداف" value={<span className="num">{gf - ga > 0 ? '+' : ''}{gf - ga}</span>} tone={gf - ga >= 0 ? 'green' : 'red'} />
        <Stat label="🧤 كلين شيت" value={cleanSheets} tone="green" />
      </div>

      <div className="grid g2 stack-sm">
        <Card title="المباريات القادمة" actions={<Link href="/calendar" className="gold small">التقويم</Link>}>
          {d.upcoming.length ? <div className="col gap-2">{d.upcoming.map(m => <MatchCard key={m.id} m={m} />)}</div>
            : <Empty title="لا توجد مباريات قادمة" text={isAdmin ? 'أضف مباراة من صفحة المباريات' : undefined} />}
        </Card>
        <Card title="آخر المباريات" actions={<Link href="/matches" className="gold small">الكل</Link>}>
          {last5.length ? <div className="col gap-2">{last5.slice(0, 4).map(m => <MatchCard key={m.id} m={m} />)}</div>
            : <Empty title="لا توجد نتائج معتمدة بعد" />}
        </Card>
      </div>

      <Card title="تطور أداء النادي" actions={<span className="muted small">فارق الأهداف في كل مباراة</span>}>
        <LineChart data={d.done.map(m => ({ label: `ضد ${m.opponent} · ${fmtDateTime(m.scheduled_at)}`, value: (m.our_score || 0) - (m.their_score || 0) }))} />
      </Card>

      <div className="grid g3 stack-sm">
        <Card title="أفضل الهدافين">
          {scorers.length ? <Bars rows={scorers.map(x => ({ label: x.name, value: x.goals }))} /> : <Empty title="لا أهداف مسجلة بعد" />}
        </Card>
        <Card title="الأعلى نقاطاً" actions={<Link href="/standings" className="gold small">الترتيب</Link>}>
          {pts.length ? <div className="list">{pts.slice(0, 5).map((p, i) => (
            <Link key={p.player_id} href={`/player?id=${p.player_id}`} className="list-item">
              <span className={`rank rank-${i + 1}`}>{i + 1}</span><Avatar src={p.avatar_url} name={p.name} size={32} />
              <span className="grow">{p.name}</span><b className="gold num">{p.points}</b>
            </Link>))}</div> : <Empty title="لا نقاط بعد" />}
        </Card>
        <Card title="أفضل تقييمات الأداء">
          {topRated.length ? <div className="list">{topRated.map((r: any, i: number) => (
            <Link key={r.player_id} href={`/player?id=${r.player_id}`} className="list-item">
              <span className={`rank rank-${i + 1}`}>{i + 1}</span><Avatar src={r.players?.avatar_url} name={r.players?.name} size={32} />
              <span className="grow">{r.players?.name}</span><b className="num">{Number(r.avg_rating).toFixed(1)}</b>
            </Link>))}</div> : <Empty title="لا تقييمات بعد" />}
        </Card>
      </div>

      <Card title="آخر الإعلانات والتنبيهات" actions={<Link href="/notifications" className="gold small">الكل</Link>}>
        {d.notes.length ? <div className="list">{d.notes.map((n: any) => (
          <Link key={n.id} href={n.link || '/notifications'} className="list-item">
            <span style={{ width: 8, height: 8, borderRadius: 4, background: n.read_at ? 'transparent' : 'var(--gold)', flexShrink: 0 }} />
            <div className="grow"><b>{n.title}</b><div className="muted small">{n.body}</div></div>
            <small className="muted">{fmtDateTime(n.created_at)}</small>
          </Link>))}</div> : <Empty title="لا توجد تنبيهات" />}
      </Card>
    </div>
  );
}
