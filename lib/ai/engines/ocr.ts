import type { AnalysisEngine } from '../engine';
import { FIELD_LABEL, parsePlayerLines, parseTeamStats, suggestTop3 } from '../parse';
import { FC27_TABLE_BOX, parseFc27Table, voteFc27, type Fc27Row } from '../fc27';
import { mergePanel } from '../fc27merge';
import { TABLE_ROWS } from '../fc27panel';

/** يقص جدول "أداء اللاعبين" من الإطار ويكبّره ويعكس ألوانه (نص داكن على خلفية فاتحة) لقراءة أدق */
async function cropFc27Table(blob: Blob, B: { x: number; y: number; w: number; h: number } = FC27_TABLE_BOX): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const sx = bmp.width * B.x, sy = bmp.height * B.y, sw = bmp.width * B.w, sh = bmp.height * B.h;
  const s = Math.max(1, 1100 / sw);
  const c = document.createElement('canvas'); c.width = Math.round(sw * s); c.height = Math.round(sh * s);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height), px = img.data;
  let mn = 255, mx = 0;
  for (let i = 0; i < px.length; i += 4) { const g = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000; px[i] = g; if (g < mn) mn = g; if (g > mx) mx = g; }
  const k = mx > mn ? 255 / (mx - mn) : 1;
  for (let i = 0; i < px.length; i += 4) { const v = 255 - (px[i] - mn) * k; px[i] = px[i + 1] = px[i + 2] = v; }
  ctx.putImageData(img, 0, 0);
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('تعذّر تجهيز الصورة'))), 'image/png'));
}

/**
 * محرك OCR مجاني بالكامل: tesseract.js يعمل داخل المتصفح.
 * عند أول استخدام يُحمّل ملف اللغة (~10MB) من CDN مجاني ثم يُخزّن في المتصفح.
 * لا يحتاج مفتاح API ولا خادماً ولا رفع الصور.
 */
export const ocrEngine: AnalysisEngine = {
  id: 'ocr-stats-screen',
  name: 'قراءة شاشة الإحصائيات (OCR مجاني)',
  description: 'يقرأ لقطة شاشة إحصائيات نهاية المباراة أو إطاراً من فيديو على جهازك',
  async analyze(input, onProgress) {
    if (!input.images.length) throw new Error('أضف لقطة شاشة واحدة على الأقل');
    onProgress?.(0, 'تحميل محرك القراءة…');
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker(input.options.lang, 1, {
      logger: (m: { status: string; progress: number }) => { if (m.status === 'recognizing text') onProgress?.(m.progress, 'قراءة الصورة…'); },
    });
    let text = '';
    const tableFrames: Fc27Row[][] = [];
    let tableText = '';
    const rowPlayer = new Map<number, Fc27Row>();
    try {
      // 1) جدول "أداء اللاعبين" في FC 27: يُقرأ من كل إطار ثم تصويت الأغلبية
      await worker.setParameters({ tessedit_pageseg_mode: '6' as any });
      for (let i = 0; i < input.images.length; i++) {
        onProgress?.(i / input.images.length, `قراءة جدول اللاعبين ${i + 1} من ${input.images.length}…`);
        const { data } = await worker.recognize(await cropFc27Table(input.images[i]));
        tableText += data.text + '\n';
        tableFrames.push(parseFc27Table(data.text, input.players));
      }
      // 1ب) من هو اللاعب في كل صف مضاء قرأنا لوحته؟ نقرأ اسم الصف نفسه
      for (const b of input.rowBands || []) {
        const yc = TABLE_ROWS.y0 + TABLE_ROWS.dy * b.row;
        const { data } = await worker.recognize(await cropFc27Table(b.blob, { x: FC27_TABLE_BOX.x, y: yc - TABLE_ROWS.dy / 2, w: FC27_TABLE_BOX.w, h: TABLE_ROWS.dy }));
        const r = parseFc27Table(data.text, input.players)[0];
        if (r) rowPlayer.set(b.row, r);
      }
      // 2) إذا ما كانت الشاشة جدول FC 27: قراءة الصورة كاملة بالأعمدة اللي حددتها الإدارة
      if (!tableFrames.some(f => f.length >= 3)) {
        await worker.setParameters({ tessedit_pageseg_mode: '3' as any });
        for (let i = 0; i < input.images.length; i++) {
          onProgress?.(i / input.images.length, `قراءة الصورة ${i + 1} من ${input.images.length}…`);
          const { data } = await worker.recognize(input.images[i]);
          text += data.text + '\n';
        }
      }
    } finally {
      await worker.terminate();
    }

    if (tableFrames.some(f => f.length >= 3)) {
      const voted = voteFc27(tableFrames);
      const missing = input.players.length - voted.length;
      if (input.panel?.players.length) return mergePanel(voted, input.panel, rowPlayer, input.players.length, tableFrames.length, tableText);
      return {
        our_score: null, their_score: null,
        team: { possession: null, shots: null, shots_on_target: null, team_passes: null, team_tackles: null, opp_shots: null },
        goals: [],
        players: voted.map(v => ({ player_id: v.player_id, rating: v.rating, goals: v.goals, assists: v.assists, position: v.position, is_starter: true,
          confidence: v.confidence, matched_text: v.matched_text })),
        top3: [],
        summary: `قرأت جدول "أداء اللاعبين" من ${tableFrames.length} إطار وتعرفت على ${voted.length} لاعب (المركز والتقييم والأهداف والصناعة)${missing > 0 ? `، و${missing} من قائمة النادي ما كانوا في الجدول` : ''}.`,
        unavailable: ['النتيجة (أدخلها تحت)', 'تصديات الحارس وركلات الجزاء (يدوي)'],
        raw_text: tableText.slice(0, 6000),
      };
    }

    const parsed = parsePlayerLines(text, input.players, input.options.columns);
    const team = parseTeamStats(text, input.options.ourSide);
    const fields = input.options.columns.filter(c => c !== 'skip');
    const unavailable: string[] = [];
    for (const f of fields) if (!parsed.some(p => p.values[f as keyof typeof p.values] != null)) unavailable.push(FIELD_LABEL[f]);
    const missingPlayers = input.players.length - parsed.length;
    if (team.possession == null) unavailable.push('الاستحواذ');
    if (team.shots == null) unavailable.push('تسديدات الفريق');
    if (team.our_score == null) unavailable.push('النتيجة');

    return {
      our_score: team.our_score, their_score: team.their_score,
      team: { possession: team.possession, shots: team.shots, shots_on_target: team.shots_on_target, team_passes: team.team_passes, team_tackles: team.team_tackles, opp_shots: team.opp_shots },
      goals: [],
      players: parsed.map(p => ({ player_id: p.player_id, ...p.values, confidence: p.confidence, matched_text: p.matched_text })),
      top3: suggestTop3(parsed),
      summary: `تم التعرف على ${parsed.length} لاعب${missingPlayers > 0 ? `، ولم يُعثر على ${missingPlayers} من قائمة النادي في الصورة` : ''}. راجع كل رقم قبل الاعتماد.`,
      unavailable,
      raw_text: text.slice(0, 6000),
    };
  },
};
