/**
 * نظام النقاط الرسمي (مطابق لنقاط منظمة تيتانيوم) — نفس منطق approve_match في قاعدة البيانات.
 * الحساب الرسمي يتم في الخادم عند الاعتماد؛ هذا للعرض والمعاينة فقط.
 */
export const ASSIST4_POS = ['CM', 'CAM', 'LM', 'RM'];          // الوسط وصانع اللعب
export const CLEAN_SHEET_POS = ['GK', 'CB', 'LB', 'RB', 'CDM']; // الحارس والدفاع والظهير والارتكاز

export const POINTS = { goal: 3, assistMid: 4, assistOther: 2, appearance: 1, qualify: 1, motm: 3, cleanSheet: 5, per3Saves: 1, penaltySave: 5 };

export type PointsInput = {
  goals: number; assists: number; saves: number | null; penalty_saves?: number | null;
  rating: number | null; is_starter?: boolean; position: string | null;
};
export type PointsCtx = { theirScore: number | null; qualified: boolean; bestRating: number | null };

export function pointsBreakdown(r: PointsInput, ctx: PointsCtx): { label: string; pts: number }[] {
  const pos = r.position || '';
  const out: { label: string; pts: number }[] = [];
  if (r.goals > 0) out.push({ label: `${r.goals} هدف`, pts: r.goals * POINTS.goal });
  if (r.assists > 0) out.push({ label: `${r.assists} صناعة`, pts: r.assists * (ASSIST4_POS.includes(pos) ? POINTS.assistMid : POINTS.assistOther) });
  if (r.is_starter ?? true) out.push({ label: 'أساسي', pts: POINTS.appearance });
  if (ctx.theirScore === 0 && CLEAN_SHEET_POS.includes(pos)) out.push({ label: 'كلين شيت', pts: POINTS.cleanSheet });
  if (pos === 'GK' && (r.saves || 0) >= 3) out.push({ label: `${r.saves} تصديات`, pts: Math.floor((r.saves || 0) / 3) });
  if (pos === 'GK' && (r.penalty_saves || 0) > 0) out.push({ label: 'تصدي جزاء', pts: (r.penalty_saves || 0) * POINTS.penaltySave });
  if (r.rating != null && ctx.bestRating != null && r.rating === ctx.bestRating) out.push({ label: 'لاعب المباراة', pts: POINTS.motm });
  if (ctx.qualified) out.push({ label: 'تأهل', pts: POINTS.qualify });
  return out;
}
export const previewPoints = (r: PointsInput, ctx: PointsCtx) => pointsBreakdown(r, ctx).reduce((a, x) => a + x.pts, 0);
