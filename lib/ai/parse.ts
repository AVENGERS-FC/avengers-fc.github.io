/**
 * تحويل نص OCR من شاشة إحصائيات نهاية المباراة إلى مسودة إحصائيات.
 * دوال نقية (بدون متصفح) — مُختبرة في lib/ai/parse.test.ts
 *
 * المبدأ: لا نختلق أي رقم. ما لا يُقرأ بوضوح يبقى null ويُعرض "غير متاح".
 */

export type PlayerField = 'rating' | 'goals' | 'assists' | 'shots' | 'passes_completed' | 'tackles_won' | 'saves' | 'skip';
export const FIELD_LABEL: Record<PlayerField, string> = {
  rating: 'التقييم', goals: 'أهداف', assists: 'صناعة', shots: 'تسديدات',
  passes_completed: 'تمريرات صحيحة', tackles_won: 'افتكاكات صحيحة', saves: 'تصديات', skip: 'تجاهل العمود',
};
/** الحدود المنطقية — أي قيمة خارجها تُرفض */
const LIMITS: Record<Exclude<PlayerField, 'skip'>, [number, number, boolean]> = {
  rating: [1, 10, true], goals: [0, 20, false], assists: [0, 20, false], shots: [0, 40, false],
  passes_completed: [0, 250, false], tackles_won: [0, 60, false], saves: [0, 40, false],
};

export type RosterPlayer = { id: string; name: string; fc_id: string };
export type ParsedPlayer = {
  player_id: string; matched_text: string; match_quality: 'exact' | 'fuzzy';
  values: Partial<Record<Exclude<PlayerField, 'skip'>, number | null>>;
  rejected: string[]; confidence: number;
};
export type TeamStats = {
  our_score: number | null; their_score: number | null;
  possession: number | null; shots: number | null; shots_on_target: number | null;
  team_passes: number | null; team_tackles: number | null; opp_shots: number | null;
};

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const normDigits = (s: string) => s.replace(/[٠-٩]/g, d => String(AR_DIGITS.indexOf(d))).replace(/٫/g, '.');
export const norm = (s: string) => normDigits(s).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '');

export function levenshtein(a: string, b: string) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** يبحث عن لاعب من القائمة داخل السطر. يعيد اللاعب ومكان الاسم في السطر */
export function findPlayer(line: string, roster: RosterPlayer[]) {
  const tokens = normDigits(line).split(/\s+/).filter(Boolean);
  let best: { p: RosterPlayer; quality: 'exact' | 'fuzzy'; tokenIdx: number; dist: number } | null = null;
  for (const p of roster) {
    for (const cand of [p.fc_id, p.name]) {
      const c = norm(cand);
      if (c.length < 3) continue;
      tokens.forEach((t, i) => {
        const nt = norm(t);
        if (!nt) return;
        if (nt === c) { if (!best || best.dist > 0) best = { p, quality: 'exact', tokenIdx: i, dist: 0 }; return; }
        const maxDist = c.length <= 5 ? 0 : Math.max(1, Math.floor(c.length / 5)); // الأسماء القصيرة: تطابق تام فقط
        const d = levenshtein(nt, c);
        if (maxDist > 0 && d <= maxDist && (!best || d < best.dist)) best = { p, quality: 'fuzzy', tokenIdx: i, dist: d };
      });
    }
  }
  return best as { p: RosterPlayer; quality: 'exact' | 'fuzzy'; tokenIdx: number; dist: number } | null;
}

/** يستخرج الأرقام بعد اسم اللاعب ويطابقها مع ترتيب الأعمدة الذي حدده الإداري */
export function parsePlayerLines(text: string, roster: RosterPlayer[], columns: PlayerField[]): ParsedPlayer[] {
  const out = new Map<string, ParsedPlayer>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const hit = findPlayer(line, roster);
    if (!hit) continue;
    const tokens = normDigits(line).split(/\s+/).filter(Boolean);
    const after = tokens.slice(hit.tokenIdx + 1).join(' ');
    const nums = (after.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(',', '.'));
    const values: ParsedPlayer['values'] = {};
    const rejected: string[] = [];
    let found = 0, expected = 0;
    columns.forEach((col, i) => {
      if (col === 'skip') return;
      expected++;
      const rawNum = nums[i];
      if (rawNum == null) { values[col] = null; return; }
      const v = Number(rawNum);
      const [lo, hi, decimal] = LIMITS[col];
      if (!Number.isFinite(v) || v < lo || v > hi || (!decimal && !Number.isInteger(v))) { values[col] = null; rejected.push(`${col}=${rawNum}`); return; }
      values[col] = v; found++;
    });
    const confidence = Number(((hit.quality === 'exact' ? 0.95 : 0.65) * (expected ? found / expected : 0)).toFixed(2));
    const prev = out.get(hit.p.id);
    if (!prev || prev.confidence < confidence) {
      out.set(hit.p.id, { player_id: hit.p.id, matched_text: line, match_quality: hit.quality, values, rejected, confidence });
    }
  }
  return [...out.values()];
}

const TEAM_KEYS: [keyof TeamStats, RegExp][] = [
  ['shots_on_target', /(shots?\s*on\s*target|on\s*target|على\s*المرمى|بين\s*القائمين)/i],
  ['possession', /(possession|الاستحواذ|استحواذ)/i],
  ['shots', /(^|\s)(shots?|التسديدات|تسديدات)(\s|$)/i],
  ['team_passes', /(passes|pass\s*completed|التمريرات|تمريرات)/i],
  ['team_tackles', /(tackles?|الافتكاك|افتكاكات|العرقلات)/i],
];

/**
 * إحصائيات الفريق: كل سطر فيه اسم الإحصائية ورقمان (الفريق الأيسر / الأيمن).
 * ourSide يحدده الإداري حسب مكان AVENGERS في الشاشة.
 */
export function parseTeamStats(text: string, ourSide: 'left' | 'right'): TeamStats {
  const res: TeamStats = { our_score: null, their_score: null, possession: null, shots: null, shots_on_target: null, team_passes: null, team_tackles: null, opp_shots: null };
  const pick = (a: number, b: number) => (ourSide === 'left' ? [a, b] : [b, a]);
  for (const raw of text.split(/\r?\n/)) {
    const line = normDigits(raw).trim();
    if (!line) continue;
    for (const [key, re] of TEAM_KEYS) {
      if (res[key] != null || !re.test(line)) continue;
      const nums = (line.match(/\d+(?:\.\d+)?/g) || []).map(Number);
      if (nums.length < 2) break;
      const [ours, theirs] = pick(nums[0], nums[nums.length - 1]);
      if (key === 'possession') {
        if (ours + theirs >= 98 && ours + theirs <= 102 && ours <= 100) res.possession = Math.round(ours);
      } else if (Number.isInteger(ours) && Number.isInteger(theirs)) {
        res[key] = ours;
        if (key === 'shots') res.opp_shots = theirs;
      }
      break;
    }
  }
  // النتيجة: أول نمط واضح مثل "3 - 1" في السطر
  for (const raw of text.split(/\r?\n/)) {
    const m = normDigits(raw).match(/(?:^|\D)(\d{1,2})\s*[-–:]\s*(\d{1,2})(?:\D|$)/);
    if (m) { const [o, t] = pick(Number(m[1]), Number(m[2])); res.our_score = o; res.their_score = t; break; }
  }
  return res;
}

/** أفضل 3 حسب التقييم المستخرج فقط (إن وُجد) — اقتراح يراجعه الإداري */
export function suggestTop3(players: ParsedPlayer[]) {
  return players.filter(p => p.values.rating != null).sort((a, b) => (b.values.rating as number) - (a.values.rating as number)).slice(0, 3).map(p => p.player_id);
}
