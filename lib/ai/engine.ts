/**
 * بنية محركات تحليل المباريات — قابلة للتوسعة دون إعادة بناء التطبيق.
 *
 * المحرك المفعّل: "قراءة شاشة الإحصائيات" (OCR مجاني يعمل داخل المتصفح عبر tesseract.js).
 * يقرأ لقطة شاشة إحصائيات نهاية المباراة، أو إطاراً تلتقطه من فيديو على جهازك (لا يُرفع الفيديو لأي خادم).
 *
 * كل ما يعيده أي محرك هو "مسودة": لا يُحتسب شيء قبل مراجعة الإدارة واعتماد المباراة،
 * والقيم غير المقروءة تبقى null وتظهر "غير متاح". راجع docs/AI_ANALYSIS.md.
 */
import type { PlayerField, TeamStats } from './parse';
import type { GkRead, PanelPlayer, PanelTeam } from './fc27panel';

export type AnalysisOptions = {
  /** ترتيب أعمدة الأرقام بعد اسم اللاعب كما تظهر في الشاشة */
  columns: PlayerField[];
  /** موقع AVENGERS في شاشة إحصائيات الفريق */
  ourSide: 'left' | 'right';
  /** لغة واجهة اللعبة في الصورة */
  lang: 'eng' | 'ara+eng';
};

export type AnalysisInput = {
  matchId: string;
  images: Blob[];
  players: { id: string; name: string; fc_id: string }[];
  options: AnalysisOptions;
  /** قراءة لوحة "الملخص" لكل لاعب من مقطع FC 27 (تُحسب على الجهاز أثناء مسح المقطع) */
  panel?: { players: PanelPlayer[]; team: PanelTeam; summaryFrames: number };
  /** صورة صف اللاعب المضاء في الجدول لكل صف قُرئت لوحته — لمعرفة من هو اللاعب */
  rowBands?: { row: number; blob: Blob }[];
  /** قصاصات شريط النتيجة أعلى اليمين (من المقطع) */
  scoreCrops?: Blob[];
  /** قراءات تبويب "حراسة المرمى" */
  gk?: GkRead[];
};

export type PlayerDraft = {
  player_id: string;
  goals?: number | null;
  assists?: number | null;
  shots?: number | null;
  passes_completed?: number | null;   // null = غير متاح
  tackles_won?: number | null;        // null = غير متاح
  saves?: number | null;
  penalty_saves?: number | null;
  /** المركز في المباراة (من جدول اللعبة) */
  position?: string | null;
  is_starter?: boolean;
  rating?: number | null;
  /** 0..1 — جودة التعرف على اللاعب ونسبة الأرقام المقروءة */
  confidence: number;
  matched_text?: string;
};

export type AnalysisDraft = {
  our_score: number | null;
  their_score: number | null;
  team: Omit<TeamStats, 'our_score' | 'their_score'>;
  goals: { minute: number | null; player_id: string | null; note?: string }[];
  players: PlayerDraft[];
  top3: string[];
  summary: string | null;
  /** الحقول التي تعذّر استخراجها وتحتاج إدخالاً يدوياً */
  unavailable: string[];
  /** أشياء تحتاج مراجعة قبل الاعتماد (تعارض قراءات أو لاعب بدون لوحة). إذا فيها شيء ما يتم الاعتماد التلقائي */
  review?: string[];
  raw_text?: string;
};

export interface AnalysisEngine {
  id: string;
  name: string;
  description: string;
  analyze(input: AnalysisInput, onProgress?: (p: number, label: string) => void): Promise<AnalysisDraft>;
}

import { ocrEngine } from './engines/ocr';

export const ENGINES: AnalysisEngine[] = [ocrEngine];

export const getEngine = (id?: string | null) => ENGINES.find(e => e.id === id) || ENGINES[0] || null;
