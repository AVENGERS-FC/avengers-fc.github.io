/** أوسمة اللاعب — تُحسب من المباريات المعتمدة فقط (لا تُخزّن ولا تُمنح يدوياً) */
export type Medal = { id: string; icon: string; title: string; desc: string; earned: boolean; count?: number };

export function computeMedals(stats: any[], ratings: any[], position?: string | null, tx: any[] = []): Medal[] {
  const apps = stats.length;
  const goals = stats.reduce((a, s) => a + (s.goals || 0), 0);
  const hatTricks = stats.filter(s => s.goals >= 3).length;
  const playmaker = stats.filter(s => s.assists >= 2).length;
  const motm = tx.filter(t => t.kind === 'motm').length;
  const wall = stats.filter(s => (s.tackles_won || 0) >= 8).length;
  const cleanSheets = stats.filter(s => s.clean_sheet).length;
  const elite = ratings.filter(r => Number(r.rating) >= 9).length;
  const m = (id: string, icon: string, title: string, desc: string, n: number, need = 1): Medal => ({ id, icon, title, desc, earned: n >= need, count: n });
  const list = [
    m('debut', '🎽', 'الظهور الأول', 'شارك في أول مباراة معتمدة', apps),
    m('apps10', '🔟', '10 مباريات', 'شارك في 10 مباريات معتمدة', apps, 10),
    m('apps50', '🏟️', '50 مباراة', 'شارك في 50 مباراة معتمدة', apps, 50),
    m('goals10', '⚽', 'هداف', 'سجّل 10 أهداف', goals, 10),
    m('hattrick', '🎩', 'هاتريك', 'سجّل 3 أهداف أو أكثر في مباراة', hatTricks),
    m('playmaker', '🎯', 'صانع اللعب', 'صنع هدفين أو أكثر في مباراة', playmaker),
    m('motm', '⭐', 'نجم المباراة', 'لاعب المباراة (أعلى تقييم)', motm),
    m('wall', '🧱', 'الجدار', '8 افتكاكات صحيحة أو أكثر في مباراة', wall),
    m('elite', '💎', 'أداء استثنائي', 'تقييم 9 أو أعلى في مباراة', elite),
  ];
  if (position === 'GK' || cleanSheets > 0) list.push(m('clean5', '🧤', position === 'GK' ? 'الحارس الأمين' : 'الدفاع الحديدي', '5 مباريات بشباك نظيفة', cleanSheets, 5));
  return list;
}
