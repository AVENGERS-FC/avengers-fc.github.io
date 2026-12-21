/**
 * شريط النتيجة أعلى يمين شاشة FC 27 بعد المباراة: "90:00 LAROGA 1-2 AVENGERS"
 * الفريق اللي قبل الرقم الأول = صاحب الرقم الأول. نحدد مكان AVENGERS ونعطي كل رقم لصاحبه.
 */
export const SCORE_BOX = { x: 0.55, y: 0, w: 0.45, h: 0.16 };

export type ScoreRead = { ours: number; theirs: number; opponent: string };

const isUs = (w: string) => /^[A4][VW][E3][NM]/i.test(w) || /VENGERS|AVENG/i.test(w);

export function parseScoreBanner(text: string): ScoreRead | null {
  for (const raw of text.split(/\r?\n|\|/)) {
    const line = raw.replace(/[–—]/g, '-');
    const m = line.match(/(?<![\d:])(\d{1,2})\s*-\s*(\d{1,2})(?![\d:])/);
    if (!m || m.index == null) continue;
    const before = line.slice(0, m.index), after = line.slice(m.index + m[0].length);
    const wb = before.split(/\s+/).filter(w => /[A-Za-z]{3,}/.test(w)), wa = after.split(/\s+/).filter(w => /[A-Za-z]{3,}/.test(w));
    const a = Number(m[1]), b = Number(m[2]);
    const usAfter = wa.some(isUs), usBefore = wb.some(isUs);
    if (usAfter === usBefore) continue; // لازم AVENGERS في جهة وحدة بالضبط
    const clean = (w?: string) => (w || '').replace(/[^A-Za-z0-9_]/g, '');
    return usAfter ? { ours: b, theirs: a, opponent: clean(wb[wb.length - 1]) } : { ours: a, theirs: b, opponent: clean(wa[0]) };
  }
  return null;
}

/** تصويت عبر عدة لقطات للشريط: نحتاج قراءتين متطابقتين على الأقل */
export function voteScore(reads: (ScoreRead | null)[]) {
  const m = new Map<string, { r: ScoreRead; n: number }>();
  for (const r of reads) if (r) { const k = `${r.ours}-${r.theirs}`; const e = m.get(k) || { r, n: 0 }; e.n++; m.set(k, e); }
  const all = [...m.values()].sort((a, b) => b.n - a.n);
  const total = all.reduce((s, e) => s + e.n, 0);
  if (!all.length || all[0].n < 2 || all[0].n / total < 0.7) return { score: null, frames: total, agree: all[0]?.n || 0 };
  return { score: all[0].r, frames: total, agree: all[0].n };
}
