/**
 * نظام الكأس: ذهاب وإياب، والتأهل بمجموع المباراتين، وإذا تعادل المجموع تُلعب فاصلة.
 * نقطة التأهل تُعطى مرة وحدة في المباراة اللي تحسم المواجهة (الإياب أو الفاصلة).
 */
export type Leg = 'first' | 'second' | 'decider';
export const LEG_LABEL: Record<Leg, string> = { first: 'ذهاب', second: 'إياب', decider: 'فاصلة' };

type M = { id: string; opponent: string; scheduled_at: string; leg?: Leg | null; status?: string; our_score: number | null; their_score: number | null; qualified?: boolean | null };

const same = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');

/** مباراة الذهاب لنفس الخصم (آخر ذهاب قبل هذي المباراة) */
export function firstLegOf(m: M, all: M[]) {
  return all.filter(x => x.id !== m.id && x.leg === 'first' && same(x.opponent, m.opponent) && x.scheduled_at <= m.scheduled_at && x.our_score != null && x.their_score != null)
    .sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at))[0] || null;
}

export type CupDecision = { qualified: boolean; aggregate?: { ours: number; theirs: number }; note: string; review?: string };

/** يحدد التأهل لما تنعتمد مباراة بنتيجتها */
export function decideQualification(m: M, ours: number, theirs: number, all: M[]): CupDecision {
  if (m.leg === 'first') return { qualified: false, note: `ذهاب: ${ours}-${theirs} — التأهل يتحدد بعد الإياب` };
  if (m.leg === 'second') {
    const f = firstLegOf(m, all);
    if (!f) return { qualified: !!m.qualified, note: 'إياب', review: `ما لقيت مباراة ذهاب معتمدة ضد ${m.opponent} — التأهل ما انحسب` };
    const agg = { ours: ours + f.our_score!, theirs: theirs + f.their_score! };
    if (agg.ours > agg.theirs) return { qualified: true, aggregate: agg, note: `المجموع ${agg.ours}-${agg.theirs}: تأهلنا ✅` };
    if (agg.ours < agg.theirs) return { qualified: false, aggregate: agg, note: `المجموع ${agg.ours}-${agg.theirs}: خرجنا` };
    return { qualified: false, aggregate: agg, note: `المجموع ${agg.ours}-${agg.theirs}: تعادل — التأهل يتحدد في الفاصلة` };
  }
  // فاصلة أو مباراة وحدة: فوز = تأهل، خسارة = خروج، تعادل = يبقى مثل ما حددته الإدارة
  if (ours !== theirs) return { qualified: ours > theirs, note: ours > theirs ? 'تأهلنا ✅' : 'خرجنا' };
  return { qualified: !!m.qualified, note: 'تعادل', review: 'المباراة تعادل — حدد التأهل بنفسك (ترجيح)' };
}
