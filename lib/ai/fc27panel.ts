/**
 * قارئ لوحة "الملخص" في شاشة "أداء اللاعبين" (EA SPORTS FC 27 · Pro Clubs).
 *
 * الشاشة: الجدول على اليسار (اللاعب المحدد صفه مضاء)، وعلى اليمين لوحة بعمودين:
 *   العمود الأول = إجمالي الفريق، العمود الثاني = اللاعب المحدد. الصفوف بترتيب ثابت:
 *   0 أهداف · 1 مساعدات · 2 تسديدات · 3 دقة التسديد% · 4 تمريرات · 5 دقة التمرير% · 6 مراوغات
 *   7 نجاح المراوغات% · 8 تدخلات · 9 نجاح التدخلات% · ...
 *
 * الأرقام بخط اللعبة الثابت، فنقرأها بمطابقة قوالب الأرقام (أدق بكثير من OCR العام على أرقام صغيرة)،
 * والقوالب مدرّبة على مقطع حقيقي من اللعبة (scripts/train-fc27-digits.ts).
 * كل شيء يعمل على الجهاز بدون أي خدمة خارجية.
 */
import DIGITS from './fc27-digits.json';

/** إطار صورة RGBA. يمكن أن يكون جزءاً من إطار أكبر: (ox, oy) موضعه، و width/height مقاس الإطار الكامل */
export type Frame = { width: number; height: number; data: Uint8ClampedArray | Uint8Array; ox?: number; oy?: number; cw?: number };

export const PANEL = { y0: 0.239, dy: 0.0353, team: [0.65, 0.692] as const, player: [0.692, 0.738] as const };
export const TABLE_ROWS = { y0: 0.308, dy: 0.0441, x: [0.09, 0.16] as const, count: 11 };
/** صفوف اللوحة التي نحتاجها */
export const R = { goals: 0, assists: 1, shots: 2, shotAcc: 3, passes: 4, passAcc: 5, tackles: 8, tackleAcc: 9 } as const;
const PLAYER_ROWS = [R.goals, R.assists, R.shots, R.passes, R.passAcc, R.tackles, R.tackleAcc];
const TEAM_ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const UP = 4, TH = 165, GW = 12, GH = 20;

function minAt(f: Frame, x: number, y: number) {
  const ox = f.ox || 0, oy = f.oy || 0, cw = f.cw || f.width;
  const i = ((y - oy) * cw + (x - ox)) * 4, d = f.data;
  const a = d[i], b = d[i + 1], c = d[i + 2];
  return a < b ? (a < c ? a : c) : (b < c ? b : c);
}

/** يقص خلية ويكبّرها ×4 (قناة الحد الأدنى من RGB: الأبيض يبقى عالياً والأصفر/الأخضر الملوّن ينخفض) */
function cellUp(f: Frame, x0: number, x1: number, y0: number, y1: number) {
  const w = x1 - x0, h = y1 - y0, W = w * UP, H = h * UP;
  const src = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) src[y * w + x] = minAt(f, x0 + x, y0 + y);
  const out = new Float32Array(W * H);
  for (let Y = 0; Y < H; Y++) {
    const sy = Math.min(h - 1, Math.max(0, (Y + 0.5) / UP - 0.5)), y0i = Math.floor(sy), y1i = Math.min(h - 1, y0i + 1), fy = sy - y0i;
    for (let X = 0; X < W; X++) {
      const sx = Math.min(w - 1, Math.max(0, (X + 0.5) / UP - 0.5)), x0i = Math.floor(sx), x1i = Math.min(w - 1, x0i + 1), fx = sx - x0i;
      const a = src[y0i * w + x0i], b = src[y0i * w + x1i], c = src[y1i * w + x0i], d = src[y1i * w + x1i];
      out[Y * W + X] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    }
  }
  return { W, H, g: out };
}

type Glyph = { feat: Float32Array; ar: number; h: number };

function resize(src: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(GW * GH);
  for (let Y = 0; Y < GH; Y++) {
    const sy = Math.min(h - 1, Math.max(0, (Y + 0.5) * h / GH - 0.5)), y0 = Math.floor(sy), y1 = Math.min(h - 1, y0 + 1), fy = sy - y0;
    for (let X = 0; X < GW; X++) {
      const sx = Math.min(w - 1, Math.max(0, (X + 0.5) * w / GW - 0.5)), x0 = Math.floor(sx), x1 = Math.min(w - 1, x0 + 1), fx = sx - x0;
      out[Y * GW + X] = (src[y0 * w + x0] * (1 - fx) + src[y0 * w + x1] * fx) * (1 - fy) + (src[y1 * w + x0] * (1 - fx) + src[y1 * w + x1] * fx) * fy;
    }
  }
  return out;
}

/** يقسم الخلية إلى أرقام منفصلة (أعمدة الحبر المتصلة) */
function glyphs(c: { W: number; H: number; g: Float32Array }): Glyph[] {
  const { W, H, g } = c;
  const col = new Int32Array(W);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (g[y * W + x] > TH) col[x]++;
  const runs: [number, number][] = [];
  for (let x = 0; x < W;) {
    if (col[x] > 0) { const s = x; while (x < W && col[x] > 0) x++; runs.push([s, x]); } else x++;
  }
  // رقمان ملتصقان: نقسم عند أضعف عمود في المنتصف
  const split: [number, number][] = [];
  for (const [s, e] of runs) {
    let top = H, bot = -1;
    for (let y = 0; y < H; y++) for (let x = s; x < e; x++) if (g[y * W + x] > TH) { if (y < top) top = y; if (y > bot) bot = y; }
    const hh = bot - top + 1;
    if (hh > 0 && (e - s) / hh > 1.05) {
      let best = s + Math.floor((e - s) / 2), bv = Infinity;
      for (let x = s + Math.floor((e - s) * 0.3); x < s + Math.ceil((e - s) * 0.7); x++) if (col[x] < bv) { bv = col[x]; best = x; }
      split.push([s, best], [best + 1, e]);
    } else split.push([s, e]);
  }
  const out: Glyph[] = [];
  for (const [s, e] of split) {
    if (e <= s) continue;
    let top = H, bot = -1;
    for (let y = 0; y < H; y++) for (let x = s; x < e; x++) if (g[y * W + x] > TH) { if (y < top) top = y; if (y > bot) bot = y; }
    if (bot < top) continue;
    const w = e - s, h = bot - top + 1, sub = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sub[y * w + x] = Math.min(1, Math.max(0, (g[(top + y) * W + s + x] - 80) / 150));
    out.push({ feat: resize(sub, w, h), ar: w / h, h });
  }
  return out;
}

type Tmpl = { d: string; v: number[]; ar: number };
const TEMPLATES = (DIGITS as { templates: Tmpl[] }).templates;

function classify(gl: Glyph, templates: Tmpl[] = TEMPLATES) {
  let best = '', bd = Infinity;
  for (const t of templates) {
    let s = 0;
    for (let i = 0; i < gl.feat.length; i++) s += Math.abs(t.v[i] - gl.feat[i]);
    const d = s / gl.feat.length + 0.5 * Math.abs(t.ar - gl.ar);
    if (d < bd) { bd = d; best = t.d; }
  }
  return best;
}

type Geo = { y0: number; dy: number };
function cellBox(f: Frame, x: readonly [number, number], row: number, geo: Geo = PANEL) {
  const yc = (geo.y0 + geo.dy * row) * f.height, half = 0.47 * geo.dy * f.height;
  return [Math.floor(x[0] * f.width), Math.floor(x[1] * f.width), Math.floor(yc - half), Math.floor(yc + half)] as const;
}

/** الأرقام الكبيرة في الخلية (يتجاهل النقاط والشوائب) */
export function cellGlyphs(f: Frame, x: readonly [number, number], row: number, geo?: Geo) {
  const [x0, x1, y0, y1] = cellBox(f, x, row, geo);
  const c = cellUp(f, x0, x1, y0, y1);
  const gs = glyphs(c);
  if (!gs.length) return null;
  const hmax = Math.max(...gs.map(g => g.h));
  if (hmax < c.H * 0.35) return null;
  return gs.filter(g => g.h >= hmax * 0.7);
}

/** يقرأ رقم خلية: نص الأرقام أو null لو الخلية فاضية/غير واضحة */
export function readCell(f: Frame, x: readonly [number, number], row: number, templates?: Tmpl[], geo?: Geo): string | null {
  const gs = cellGlyphs(f, x, row, geo);
  if (!gs || !gs.length) return null;
  return gs.map(g => classify(g, templates)).join('') || null;
}

/** أي صف في الجدول مضاء (اللاعب المحدد)، ومدى وضوح الإضاءة */
export function highlightRow(f: Frame) {
  const x0 = Math.floor(TABLE_ROWS.x[0] * f.width), x1 = Math.floor(TABLE_ROWS.x[1] * f.width);
  let best = -1, bv = -1, second = -1;
  for (let i = 0; i < TABLE_ROWS.count; i++) {
    const yc = (TABLE_ROWS.y0 + TABLE_ROWS.dy * i) * f.height, vals: number[] = [];
    for (const dy of [-7, -5, 5, 7]) {
      const y = Math.floor(yc + dy * f.height / 510);
      for (let x = x0; x < x1; x++) vals.push(minAt(f, x, y));
    }
    vals.sort((a, b) => a - b);
    const v = vals[Math.floor(vals.length / 3)];
    if (v > bv) { second = bv; bv = v; best = i; } else if (v > second) second = v;
  }
  return { row: best, level: bv, margin: bv - second };
}

export type PanelRead = { t: number; hl: number; hlMargin: number; team: (string | null)[]; player: (string | null)[] };

/** قراءة إطار واحد: الصف المضاء + عمود الفريق + عمود اللاعب */
export function readPanel(f: Frame, t = 0): PanelRead {
  const h = highlightRow(f);
  return {
    t, hl: h.row, hlMargin: h.margin,
    team: TEAM_ROWS.map(r => readCell(f, PANEL.team, r)),
    player: PLAYER_ROWS.map(r => readCell(f, PANEL.player, r)),
  };
}

/**
 * يتابع الإطارات بالترتيب ويقبل فقط القراءات الثابتة:
 * - اللوحة تتأخر لحظة عن إضاءة الصف، فبعد تغيير اللاعب ننتظر حتى تتغير اللوحة فعلاً (أو 0.8 ثانية)
 * - نقبل الإطار فقط إذا كانت قراءته مطابقة للإطار اللي قبله (ما فيه حركة انتقال)
 */
export class PanelTracker {
  samples: PanelRead[] = [];
  private lastHl = -1; private prevSig: string | null = null; private waitSig: string | null = null; private changedAt = 0;
  feed(p: PanelRead) {
    const sig = p.player.join('|') + '#' + p.team.join('|');
    if (p.hl !== this.lastHl) { this.waitSig = this.prevSig; this.changedAt = p.t; this.lastHl = p.hl; this.prevSig = sig; return false; }
    const stable = sig === this.prevSig;
    this.prevSig = sig;
    if (this.waitSig != null) {
      if (sig !== this.waitSig && stable) this.waitSig = null;
      else if (p.t - this.changedAt >= 0.8 && stable) this.waitSig = null;
      else return false;
    }
    if (!stable || p.hlMargin < 12 || p.player.some(v => v == null) || p.team.slice(0, 6).some(v => v == null)) return false;
    this.samples.push(p);
    return true;
  }
}

const n = (s: string | null | undefined) => (s == null || !/^\d+$/.test(s) ? null : Number(s));

function vote(vals: (string | null)[]) {
  const m = new Map<string, number>();
  for (const v of vals) if (v != null) m.set(v, (m.get(v) || 0) + 1);
  let best: string | null = null, bc = 0, tot = 0;
  for (const [v, c] of m) { tot += c; if (c > bc) { best = v; bc = c; } }
  return { value: best, share: tot ? bc / tot : 0, count: bc };
}

export type PanelPlayer = {
  row: number; frames: number; share: number;
  goals: number | null; assists: number | null; shots: number | null;
  passes: number | null; pass_acc: number | null; tackles: number | null; tackle_acc: number | null;
  passes_completed: number | null; tackles_won: number | null;
};
export type PanelTeam = { goals: number | null; assists: number | null; shots: number | null; shots_on_target: number | null; team_passes: number | null; team_tackles: number | null };

const pct = (a: number | null, p: number | null) => (a == null || p == null || p > 100 ? null : Math.round(a * p / 100));

/**
 * يجمع القراءات المقبولة: يحدد توقيع لوحة "الملخص" (الأكثر تكراراً لعمود الفريق، لأن تبويبات الهجوم/الدفاع لها أرقام مختلفة)
 * ثم يصوّت لكل صف مضاء على كل رقم.
 */
export function summarizePanels(samples: PanelRead[]) {
  const teamSig = (p: PanelRead) => p.team.slice(0, 10).join('|');
  const sigVote = vote(samples.map(teamSig));
  const good = samples.filter(p => teamSig(p) === sigVote.value);
  const T = good[0]?.team || [];
  const tn = (i: number) => n(T[i]);
  const team: PanelTeam = {
    goals: tn(0), assists: tn(1), shots: tn(2), shots_on_target: pct(tn(2), tn(3)),
    team_passes: pct(tn(4), tn(5)), team_tackles: pct(tn(8), tn(9)),
  };
  const byRow = new Map<number, PanelRead[]>();
  for (const p of good) byRow.set(p.hl, [...(byRow.get(p.hl) || []), p]);
  const players: PanelPlayer[] = [];
  for (const [row, list] of byRow) {
    const f = (i: number) => vote(list.map(p => p.player[i]));
    const vs = PLAYER_ROWS.map((_, i) => f(i));
    const [g, a, sh, pa, pacc, tk, tacc] = vs.map(v => n(v.value));
    players.push({
      row, frames: list.length, share: Math.min(...vs.map(v => v.share)),
      goals: g, assists: a, shots: sh, passes: pa, pass_acc: pacc, tackles: tk, tackle_acc: tacc,
      passes_completed: pct(pa, pacc), tackles_won: pct(tk, tacc),
    });
  }
  players.sort((a, b) => a.row - b.row);
  return { team, players, summaryFrames: good.length, otherFrames: samples.length - good.length };
}

/** للتدريب: الأرقام الكبيرة في خلية كخصائص */
export function glyphFeatures(f: Frame, x: readonly [number, number], row: number) {
  return (cellGlyphs(f, x, row) || []).map(g => ({ v: Array.from(g.feat), ar: g.ar }));
}

// ======================= تبويب "حراسة المرمى" للحارس =======================
/**
 * قبل التمرير، الصفوف بالترتيب: 0 تسديدات متلقاة · 1 على المرمى · 2 تصديات · 3 أهداف متلقاة · 4 نجاح التصدي%
 * 5 تصديات باللكم · 6 من الاندفاع · 7 تصديات ركلات الجزاء · 8 أهداف من ركلات جزاء · 9 تصديات الترجيح · 10 أهداف الترجيح
 * 11 تشتيت بالقبضة · 12 استقبال العرضيات. عمود واحد (الحارس فقط).
 */
export const GK = { y0: 0.307, dy: 0.0349, x: [0.652, 0.69] as const, rows: 13 };
export type GkRead = { t: number; hl: number; hlMargin: number; v: (string | null)[]; other: number };

export function readGk(f: Frame, t = 0): GkRead {
  const h = highlightRow(f);
  const v = Array.from({ length: GK.rows }, (_, r) => readCell(f, GK.x, r, undefined, GK));
  // في تبويب الملخص عمود اللاعب الثاني فيه أرقام؛ في حراسة المرمى فاضي
  let other = 0;
  for (let r = 0; r < 8; r++) if (readCell(f, PANEL.player, r, undefined, GK)) other++;
  return { t, hl: h.row, hlMargin: h.margin, v, other };
}

const gkValid = (p: GkRead) => {
  if (p.other > 0 || p.hlMargin < 12 || p.v.some(x => x == null || !/^\d+$/.test(x))) return false;
  const [faced, onT, saves, conceded] = p.v.map(Number);
  // على المرمى = تصديات + أهداف متلقاة، والمتلقاة ≥ على المرمى ≥ التصديات — يرفض التبويبات الثانية والقائمة المتحركة
  return faced >= onT && onT >= saves && onT === saves + conceded;
};

/** يقبل إطار الحارس لما يكون ثابت (نفس القراءة مرتين متتاليتين) وصحيح حسابياً */
export class GkTracker {
  samples: GkRead[] = [];
  private prev: string | null = null;
  feed(p: GkRead) {
    const sig = p.hl + ':' + p.v.join(',');
    const stable = sig === this.prev;
    this.prev = sig;
    if (!stable || !gkValid(p)) return false;
    this.samples.push(p);
    return true;
  }
}

export type GkResult = { row: number; saves: number; penalty_saves: number; conceded: number; shots_on_target: number; frames: number };

/**
 * أحياناً اللعبة تعرض أصفاراً لحظة فتح التبويب قبل ما تظهر الأرقام: نختار القراءة اللي أهدافها المتلقاة = أهداف الخصم في النتيجة،
 * وإذا النتيجة غير معروفة نفضّل القراءة غير الصفرية الأطول ثباتاً.
 */
export function summarizeGk(samples: GkRead[], theirScore?: number | null, gkRows?: Set<number>): GkResult | null {
  const groups = new Map<string, GkRead[]>();
  for (const s of samples) {
    if (gkRows && !gkRows.has(s.hl)) continue; // فقط صف الحارس (مركزه GK في الجدول)
    const k = s.hl + ':' + s.v.join(','); groups.set(k, [...(groups.get(k) || []), s]); }
  let cands = [...groups.values()];
  if (theirScore != null) cands = cands.filter(g => Number(g[0].v[3]) === theirScore);
  const nonZero = cands.filter(g => g[0].v.some(x => x !== '0'));
  if (nonZero.length) cands = nonZero;
  cands.sort((a, b) => b.length - a.length);
  const g = cands[0];
  if (!g) return null;
  const v = g[0].v.map(Number);
  return { row: g[0].hl, saves: v[2], penalty_saves: v[7], conceded: v[3], shots_on_target: v[1], frames: g.length };
}
