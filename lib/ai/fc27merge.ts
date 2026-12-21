/**
 * يدمج قراءة جدول FC 27 (المركز والتقييم بالـ OCR) مع قراءة لوحة "الملخص" لكل لاعب (قوالب الأرقام):
 * الأهداف والصناعة والتسديدات والتمريرات الصحيحة والتدخلات الناجحة + إحصائيات الفريق.
 * أي تعارض بين المصدرين أو لاعب ما انقرأت لوحته يُكتب في review ويوقف الاعتماد التلقائي.
 */
import type { AnalysisDraft, PlayerDraft } from './engine';
import type { Fc27Row } from './fc27';
import type { PanelPlayer, PanelTeam } from './fc27panel';

type Voted = { player_id: string; rating: number | null; goals: number | null; assists: number | null; position: string | null; frames: number; confidence: number; matched_text: string };

export function mergePanel(voted: Voted[], panel: { players: PanelPlayer[]; team: PanelTeam; summaryFrames: number },
  rowPlayer: Map<number, Pick<Fc27Row, 'player_id' | 'name_read'>>, rosterSize: number, tableFrames: number, rawText = ''): AnalysisDraft {
  const review: string[] = [];
  const byPlayer = new Map<string, PanelPlayer>();
  for (const p of panel.players) {
    const who = rowPlayer.get(p.row);
    if (!who) { review.push(`صف رقم ${p.row + 1} في الجدول: انقرأت أرقامه بس ما تعرفت على اسم اللاعب`); continue; }
    if (byPlayer.has(who.player_id)) { review.push(`${who.name_read}: ظهر في صفين مختلفين`); continue; }
    byPlayer.set(who.player_id, p);
  }
  const players: PlayerDraft[] = voted.map(v => {
    const p = byPlayer.get(v.player_id);
    if (!p) {
      review.push(`${v.matched_text}: ما وقف المقطع على لوحته (التمريرات والتدخلات غير مقروءة)`);
      return { player_id: v.player_id, rating: v.rating, goals: v.goals, assists: v.assists, position: v.position, is_starter: true,
        shots: null, passes_completed: null, tackles_won: null, confidence: Math.min(v.confidence, 0.5), matched_text: v.matched_text };
    }
    // الأهداف والصناعة من مصدرين: الجدول واللوحة. لازم يتطابقون
    if (v.goals != null && p.goals != null && v.goals !== p.goals) review.push(`${v.matched_text}: الأهداف ${v.goals} في الجدول و${p.goals} في اللوحة`);
    if (v.assists != null && p.assists != null && v.assists !== p.assists) review.push(`${v.matched_text}: الصناعة ${v.assists} في الجدول و${p.assists} في اللوحة`);
    if (v.rating == null) review.push(`${v.matched_text}: التقييم غير مقروء`);
    if (p.frames < 2 || p.share < 0.75) review.push(`${v.matched_text}: لوحته ظهرت لحظة قصيرة — وقّف عليه أطول`);
    return {
      player_id: v.player_id, rating: v.rating, position: v.position, is_starter: true,
      goals: p.goals ?? v.goals, assists: p.assists ?? v.assists,
      shots: p.shots, passes_completed: p.passes_completed, tackles_won: p.tackles_won,
      confidence: Number(Math.min(v.confidence, p.share).toFixed(2)), matched_text: v.matched_text,
    };
  });
  // مجموع أهداف وصناعات اللاعبين لازم يساوي رقم الفريق في اللوحة
  const sum = (k: 'goals' | 'assists') => players.reduce((a, p) => a + (p[k] || 0), 0);
  if (panel.team.goals != null && sum('goals') !== panel.team.goals) review.push(`مجموع أهداف اللاعبين ${sum('goals')} لا يساوي أهداف الفريق ${panel.team.goals}`);
  if (panel.team.assists != null && sum('assists') !== panel.team.assists) review.push(`مجموع الصناعات ${sum('assists')} لا يساوي صناعات الفريق ${panel.team.assists}`);
  const missing = rosterSize - voted.length;
  return {
    our_score: panel.team.goals, their_score: null,
    team: { possession: null, shots: panel.team.shots, shots_on_target: panel.team.shots_on_target, team_passes: panel.team.team_passes, team_tackles: panel.team.team_tackles, opp_shots: null },
    goals: [], players, top3: [],
    summary: `قرأت جدول "أداء اللاعبين" (${tableFrames} إطار) ولوحة كل لاعب (${panel.summaryFrames} إطار ثابت): ${byPlayer.size} من ${voted.length} لاعب مكتملين بالأهداف والصناعة والتسديد والتمرير والتدخلات والتقييم${missing > 0 ? `، و${missing} من قائمة النادي ما لعبوا` : ''}. التمريرات = الصحيحة (العدد × دقة التمرير)، والتدخلات = الناجحة (العدد × نسبة النجاح).`,
    unavailable: ['أهداف الخصم (اكتبها تحت لو ما ظهرت)', 'تصديات الحارس وركلات الجزاء (يدوي)'],
    review,
    raw_text: rawText.slice(0, 6000),
  };
}
