/**
 * قارئ جدول "أداء اللاعبين" في EA SPORTS FC 27 (Pro Clubs).
 * الجدول على يسار الشاشة: المركز | الاسم | التقييم | الأهداف (له) | الصناعة (مساعدة)
 * يُقرأ من عدة إطارات ثم يُؤخذ رأي الأغلبية لكل رقم، فأي خطأ قراءة في إطار واحد لا يؤثر.
 */
import { levenshtein, normDigits, type RosterPlayer } from './parse';

/** منطقة الجدول كنسبة من الإطار (مقاسة على شاشة اللعبة) */
export const FC27_TABLE_BOX = { x: 0.03, y: 0.27, w: 0.325, h: 0.55 };

const POS_MAP: Record<string, string> = {
  GK: 'GK', CB: 'CB', LCB: 'CB', RCB: 'CB', LB: 'LB', LWB: 'LB', RB: 'RB', RWB: 'RB',
  CDM: 'CDM', LDM: 'CDM', RDM: 'CDM', CM: 'CM', LCM: 'CM', RCM: 'CM', CAM: 'CAM', LAM: 'CAM', RAM: 'CAM',
  LM: 'LM', RM: 'RM', LW: 'LW', RW: 'RW', ST: 'ST', LS: 'ST', RS: 'ST', CF: 'CF', LF: 'CF', RF: 'CF',
};

export type Fc27Row = { player_id: string; game_pos: string; position: string; name_read: string;
  rating: number | null; goals: number | null; assists: number | null; clean: number };

/** اسم للمقارنة: أحرف وأرقام فقط، ويوحّد الأحرف المتشابهة في القراءة (I/l/1 و O/0) */
const key = (s: string) => normDigits(s).toLowerCase().replace(/[^a-z0-9]/g, '').replace(/[l1|]/g, 'i').replace(/0/g, 'o');

/**
 * يحوّل كلمة مقروءة إلى رقم: يعيد [القيمة، هل القراءة نظيفة] أو null.
 * ملاحظة مقاسة على شاشة اللعبة: الأرقام غير الصفرية تُقرأ نظيفة، أما الصفر فكثيراً ما يُقرأ
 * كحروف أو مع قوس مثل "oO" "ie)" "Le]" "2)" — هذه تُحسب صفراً بوزن منخفض ويحسمها التصويت.
 */
function num(tok: string): [number, boolean] | null {
  const t = normDigits(tok);
  if (/^\d+([.,]\d+)?$/.test(t)) return [Number(t.replace(',', '.')), true];
  if (/^[oOQD]{1,2}$/.test(t)) return [0, true];
  if (/[)\]]/.test(t)) return [0, false];
  if (/^[a-zA-Z]{1,3}[.]?$/.test(t)) return [0, false];
  return null;
}

function matchName(name: string, roster: RosterPlayer[]) {
  const k = key(name);
  if (k.length < 2) return null;
  let best: { p: RosterPlayer; d: number } | null = null;
  for (const p of roster) for (const c of [p.fc_id, p.name]) {
    const ck = key(c);
    if (!ck) continue;
    const d = levenshtein(k, ck);
    const allowed = ck.length <= 4 ? 0 : Math.max(1, Math.floor(ck.length / 4));
    if (d <= allowed && (!best || d < best.d)) best = { p, d };
  }
  return best?.p || null;
}

/** يقرأ نص إطار واحد من الجدول */
export function parseFc27Table(text: string, roster: RosterPlayer[]): Fc27Row[] {
  const rows: Fc27Row[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const toks = raw.trim().split(/\s+/).filter(t => t && !/^[^\w\u0660-\u0669]+$/.test(t));
    // التقييم: أول رقم بصيغة 6.7 أو 67 بعد كلمتين على الأقل (المركز + الاسم)
    let ri = -1;
    for (let i = 1; i < toks.length; i++) if (/^\d{1,2}([.,]\d)?$/.test(normDigits(toks[i]))) { ri = i; break; }
    if (ri < 1) continue;
    const posTok = toks[0].toUpperCase().replace('COM', 'CDM').replace('C0M', 'CDM');
    const hasPos = !!POS_MAP[posTok];
    // جرّب الاسم بدون كلمة المركز، ثم مع إزالة كلمات زائدة بداية السطر
    let p: RosterPlayer | null = null, name = '';
    for (let start = hasPos ? 1 : 0; start < ri && !p; start++) { name = toks.slice(start, ri).join(' '); p = matchName(name, roster); }
    if (!p) continue;
    let rating = Number(normDigits(toks[ri]).replace(',', '.'));
    if (!/[.,]/.test(toks[ri]) && rating >= 10 && rating <= 99) rating = rating / 10; // "78" = 7.8
    if (!(rating >= 1 && rating <= 10)) rating = NaN;
    const g = toks[ri + 1] != null ? num(toks[ri + 1]) : null;
    const a = toks[ri + 2] != null ? num(toks[ri + 2]) : null;
    rows.push({
      player_id: p.id, game_pos: hasPos ? posTok : '', position: hasPos ? POS_MAP[posTok] : '', name_read: name,
      rating: Number.isFinite(rating) ? rating : null,
      goals: g && g[0] <= 20 ? g[0] : null, assists: a && a[0] <= 20 ? a[0] : null,
      clean: (g?.[1] ? 1 : 0) + (a?.[1] ? 1 : 0),
    });
  }
  return rows;
}

/** رأي الأغلبية عبر الإطارات: القراءة النظيفة وزنها 1 والمشكوك فيها 0.4 */
export function voteFc27(frames: Fc27Row[][]) {
  const by = new Map<string, Fc27Row[]>();
  for (const f of frames) for (const r of f) by.set(r.player_id, [...(by.get(r.player_id) || []), r]);
  const pick = (vals: [number | null, number][]) => {
    const tally = new Map<number, number>();
    for (const [v, w] of vals) if (v != null) tally.set(v, (tally.get(v) || 0) + w);
    let best: number | null = null, bw = 0, total = 0;
    for (const [v, w] of tally) { total += w; if (w > bw) { best = v; bw = w; } }
    return { value: best, share: total ? bw / total : 0 };
  };
  return [...by.entries()].map(([player_id, rs]) => {
    const rating = pick(rs.map(r => [r.rating, 1]));
    const goals = pick(rs.map(r => [r.goals, r.clean >= 2 ? 1 : 0.4]));
    const assists = pick(rs.map(r => [r.assists, r.clean >= 2 ? 1 : 0.4]));
    const position = pick(rs.filter(r => r.game_pos).map(r => [Object.keys(POS_MAP).indexOf(r.game_pos), 1]));
    const seen = rs.length / Math.max(1, frames.length);
    return {
      player_id, rating: rating.value, goals: goals.value, assists: assists.value,
      position: position.value != null ? POS_MAP[Object.keys(POS_MAP)[position.value]] : null,
      frames: rs.length,
      confidence: Number((Math.min(1, seen) * ((rating.share + goals.share + assists.share) / 3)).toFixed(2)),
      matched_text: rs[0].name_read,
    };
  });
}
