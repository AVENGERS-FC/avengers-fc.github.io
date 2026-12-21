'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase, errMsg } from '@/lib/supabase';
import { ENGINES, getEngine, type AnalysisDraft, type AnalysisOptions } from '@/lib/ai/engine';
import { FIELD_LABEL, type PlayerField } from '@/lib/ai/parse';
import { FC27_TABLE_BOX } from '@/lib/ai/fc27';
import { GkTracker, PanelTracker, readGk, readPanel, summarizePanels, type GkRead } from '@/lib/ai/fc27panel';
import { SCORE_BOX } from '@/lib/ai/fc27score';
import { fmtDateTime } from '@/lib/format';
import { Badge, Button, Field, Notice, Select, useToast } from './ui';

/** زر اختيار ملف يشتغل على آيفون: زر حقيقي يفتح input مخفي (بدون label داخل label) */
function FilePick({ accept, multiple, onFiles, className, children }: { accept: string; multiple?: boolean; onFiles: (f: FileList | null) => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.click()}>{children}</button>
      <input ref={ref} type="file" accept={accept} multiple={multiple} tabIndex={-1} aria-hidden
        style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none', overflow: 'hidden' }}
        onChange={e => { onFiles(e.target.files); e.target.value = ''; }} />
    </>
  );
}

/** مثل Field لكن بدون <label> عشان الأزرار داخله تنضغط عادي */
function Block({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

const DEFAULT_COLS: PlayerField[] = ['rating', 'goals', 'assists', 'shots', 'passes_completed', 'tackles_won'];
const OPT_KEY = 'avengers.ocr.options';
const loadOpts = (): AnalysisOptions => {
  try { const v = JSON.parse(localStorage.getItem(OPT_KEY) || ''); if (v?.columns) return v; } catch { /* first use */ }
  return { columns: DEFAULT_COLS, ourSide: 'left', lang: 'eng' };
};

type Img = { url: string; blob: Blob; from: 'upload' | 'video' };

/** لوحة التحليل الآلي — تنتج مسودة فقط، والإدارة تراجع وتعتمد */
const AUTO_KEY = 'avengers.ai.autoApprove';
const brightness = (g: Uint8Array) => g.reduce((a, x) => a + x, 0) / g.length;
const sigDiff = (a: Uint8Array, b: Uint8Array) => { let t = 0; for (let i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]); return t / a.length; };

export function AnalysisPanel({ match, players, onApply, onApplyAndApprove }: {
  match: any; players: any[]; onApply: (d: AnalysisDraft) => void; onApplyAndApprove?: (d: AnalysisDraft) => Promise<{ note?: string; review?: string } | undefined>;
}) {
  const toast = useToast();
  const [settings, setSettings] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [opts, setOpts] = useState<AnalysisOptions>({ columns: DEFAULT_COLS, ourSide: 'left', lang: 'eng' });
  const [images, setImages] = useState<Img[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ p: number; label: string } | null>(null);
  const [draft, setDraft] = useState<AnalysisDraft | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const panelRef = useRef<{ panel: ReturnType<typeof summarizePanels> | undefined; bands: { row: number; blob: Blob }[]; scoreCrops: Blob[]; gk: GkRead[] } | null>(null);
  const [pendingScan, setPendingScan] = useState(false);
  const [score, setScore] = useState<{ ours: string; theirs: string }>({ ours: match.our_score != null ? String(match.our_score) : '', theirs: match.their_score != null ? String(match.their_score) : '' });
  const withScore = (d: AnalysisDraft): AnalysisDraft => ({ ...d,
    our_score: d.our_score ?? (score.ours === '' ? null : Number(score.ours)), their_score: d.their_score ?? (score.theirs === '' ? null : Number(score.theirs)) });
  const [approving, setApproving] = useState(false);
  const [autoApprove, setAutoApprove] = useState(() => { try { return localStorage.getItem(AUTO_KEY) !== 'off'; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem(AUTO_KEY, autoApprove ? 'on' : 'off'); } catch { /* private mode */ } }, [autoApprove]);

  const loadJobs = () => supabase.from('analysis_jobs').select('*').eq('match_id', match.id).order('created_at', { ascending: false }).limit(5)
    .then(({ data }) => setJobs(data || []));
  useEffect(() => {
    setOpts(loadOpts());
    supabase.from('club_settings').select('*').single().then(({ data }) => setSettings(data));
    loadJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.id]);
  useEffect(() => { try { localStorage.setItem(OPT_KEY, JSON.stringify(opts)); } catch { /* private mode */ } }, [opts]);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach(u => URL.revokeObjectURL(u)), []); // تنظيف الذاكرة عند مغادرة الصفحة
  const track = (u: string) => { urls.current.push(u); return u; };

  // كل الـ hooks لازم تكون قبل أي return مبكر، وإلا React يطيح الصفحة (Rendered more hooks than during the previous render)
  useEffect(() => {
    if (pendingScan && videoUrl && videoRef.current) { setPendingScan(false); autoScan(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingScan, videoUrl]);

  const engine = getEngine(settings?.ai_engine);
  if (!settings) return null;
  if (!settings.ai_analysis_enabled || !engine) {
    return (
      <Notice tone="blue">
        <div><b>التحليل الآلي غير مفعّل</b>
          <p className="small mt-2">يمكن للـ Super Admin تفعيله من لوحة الإدارة ← الإعدادات. المحرك المتاح ({ENGINES.map(e => e.name).join('، ')}) مجاني ويعمل داخل المتصفح بدون مفاتيح. الإدخال اليدوي متاح دائماً.</p></div>
      </Notice>
    );
  }

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    panelRef.current = null;
    const list = [...files].filter(f => f.type.startsWith('image/')).map(f => ({ url: track(URL.createObjectURL(f)), blob: f as Blob, from: 'upload' as const }));
    setImages(x => [...x, ...list]);
  };
  const captureFrame = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) { toast('شغّل الفيديو وأوقفه على شاشة الإحصائيات أولاً', 'red'); return; }
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    c.toBlob(b => { if (b) { setImages(x => [...x, { url: track(URL.createObjectURL(b)), blob: b, from: 'video' }]); toast('تم التقاط الإطار'); } }, 'image/png');
  };
  const setCol = (i: number, f: PlayerField) => setOpts(o => ({ ...o, columns: o.columns.map((c, j) => (j === i ? f : c)) }));

  async function approveDraft(d: AnalysisDraft) {
    if (!onApplyAndApprove) return;
    setApproving(true);
    try { const r = await onApplyAndApprove(withScore(d)); toast(`تم الاعتماد واحتساب النقاط تلقائياً ✅${r?.note ? ` — ${r.note}` : ''}`); if (r?.review) toast(r.review, 'red'); }
    catch (e) { toast(errMsg(e), 'red'); }
    finally { setApproving(false); }
  }

  /** يمسح المقطع ويلتقط تلقائياً الشاشات الثابتة (شاشات الإحصائيات) ويتجاهل اللعب المتحرك */
  async function autoScan() {
    const v = videoRef.current;
    if (!v) return;
    try {
      setDraft(null); panelRef.current = null;
      setProgress({ p: 0, label: 'تجهيز المقطع…' });
      if (!(v.duration > 0)) await new Promise(r => v.addEventListener('loadedmetadata', r, { once: true }));
      try { await v.play(); v.pause(); } catch { /* iOS قد يمنع التشغيل التلقائي؛ التقديم يكفي */ }
      const dur = v.duration;
      // 10 إطارات في الثانية: نلحق كل لاعب حتى لو المرور عليه سريع
      const step = 0.1;
      let lastT = -99;
      const W = 48, H = 27;
      const small = document.createElement('canvas'); small.width = W; small.height = H;
      const sctx = small.getContext('2d', { willReadFrequently: true })!;
      const B = FC27_TABLE_BOX;
      const sig = () => { sctx.drawImage(v, v.videoWidth * B.x, v.videoHeight * B.y, v.videoWidth * B.w, v.videoHeight * B.h, 0, 0, W, H); const d = sctx.getImageData(0, 0, W, H).data; const g = new Uint8Array(W * H); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; return g; };
      // لوحة "الملخص" تُقرأ من إطار مصغّر (ارتفاع 720 كحد أقصى) بقوالب أرقام خط اللعبة
      const k = Math.min(1, 720 / (v.videoHeight || 720));
      const pc = document.createElement('canvas'); pc.width = Math.round(v.videoWidth * k); pc.height = Math.round(v.videoHeight * k);
      const pctx = pc.getContext('2d', { willReadFrequently: true })!;
      const tracker = new PanelTracker(); const gkTracker = new GkTracker(); const bands = new Map<number, Blob>();
      // شريط النتيجة أعلى اليمين: نقص منطقته كل 0.3 ثانية لما يكون فيها نص أبيض
      const scoreCrops: Blob[] = []; let lastScoreT = -99;
      const cropScore = () => new Promise<Blob | null>(res => { const c = document.createElement('canvas'); const S = SCORE_BOX; c.width = Math.round(v.videoWidth * S.w); c.height = Math.round(v.videoHeight * S.h); c.getContext('2d')!.drawImage(v, v.videoWidth * S.x, v.videoHeight * S.y, c.width, c.height, 0, 0, c.width, c.height); c.toBlob(b => res(b), 'image/png'); });
      const bannerInk = (d: Uint8ClampedArray, w: number, h: number) => { let ink = 0, tot = 0; for (let y = Math.floor(h * 0.05); y < h * 0.11; y++) for (let x = Math.floor(w * 0.6); x < w * 0.95; x++) { const i = (y * w + x) * 4; tot++; if (Math.min(d[i], d[i + 1], d[i + 2]) > 170) ink++; } return ink / tot; };
      const seek = (t: number) => new Promise<void>(res => { const done = () => res(); v.addEventListener('seeked', done, { once: true }); v.currentTime = t; setTimeout(done, 1500); });
      const grab = () => new Promise<Blob | null>(res => { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')!.drawImage(v, 0, 0); c.toBlob(b => res(b), 'image/png'); });
      let prev: Uint8Array | null = null; const kept: Img[] = [];
      for (let t = 0; t < dur; t += step) {
        await seek(t);
        const g = sig();
        // جدول اللاعبين: إطار كل ثانية تقريباً لما يكون ثابتاً (للتصويت على التقييم والمركز)
        const stable = prev && sigDiff(g, prev) < 6;
        if (kept.length < 10 && stable && brightness(g) > 15 && t - lastT >= 0.9) {
          const b = await grab();
          if (b) { kept.push({ url: track(URL.createObjectURL(b)), blob: b, from: 'video' }); lastT = t; }
        }
        prev = g;
        pctx.drawImage(v, 0, 0, pc.width, pc.height);
        const pdata = pctx.getImageData(0, 0, pc.width, pc.height).data;
        const ink = bannerInk(pdata, pc.width, pc.height);
        if (scoreCrops.length < 24 && t - lastScoreT >= 0.3 && ink > 0.01 && ink < 0.4) { const b = await cropScore(); if (b) { scoreCrops.push(b); lastScoreT = t; } }
        const pr = readPanel({ width: pc.width, height: pc.height, data: pdata }, t);
        if (tracker.feed(pr) && !bands.has(pr.hl)) { const b = await grab(); if (b) bands.set(pr.hl, b); }
        const gr = readGk({ width: pc.width, height: pc.height, data: pdata }, t);
        if (gkTracker.feed(gr) && !bands.has(gr.hl)) { const b = await grab(); if (b) bands.set(gr.hl, b); }
        setProgress({ p: t / dur, label: `مسح المقطع… ${bands.size} لاعب انقرأت لوحته` });
      }
      setProgress(null);
      if (!kept.length) { toast('ما لقيت شاشات إحصائيات ثابتة في المقطع — وقّف المقطع على شاشة الإحصائيات ثانيتين أو أكثر', 'red'); return; }
      panelRef.current = { panel: tracker.samples.length ? summarizePanels(tracker.samples) : undefined, bands: [...bands].map(([row, blob]) => ({ row, blob })), scoreCrops, gk: gkTracker.samples };
      setImages(kept);
      await analyze(kept);
    } catch (e) { setProgress(null); toast(errMsg(e), 'red'); }
  }
  async function analyze(list: Img[] = images) {
    if (!engine) return;
    setDraft(null);
    let jobId: string | null = null;
    try {
      const ins = await supabase.from('analysis_jobs').insert({ match_id: match.id, engine: engine.id, status: 'running' }).select('id').single();
      if (ins.error) throw ins.error;
      jobId = ins.data.id;
      const d = await engine.analyze(
        { matchId: match.id, images: list.map(i => i.blob), players: players.map(p => ({ id: p.id, name: p.name, fc_id: p.fc_id })), options: opts,
          panel: panelRef.current?.panel, rowBands: panelRef.current?.bands, scoreCrops: panelRef.current?.scoreCrops, gk: panelRef.current?.gk },
        (p, label) => setProgress({ p, label }));
      await supabase.from('analysis_jobs').update({ status: 'done', result: d }).eq('id', jobId);
      const ds = withScore(d);
      if (d.our_score != null && score.ours !== '' && Number(score.ours) !== d.our_score)
        d.review = [...(d.review || []), `أهداف AVENGERS في المقطع ${d.our_score} وأنت كاتب ${score.ours}`];
      const review = [...(d.review || [])];
      if (!match.leg) review.push('حدد الجولة (ذهاب / إياب / فاصلة) فوق ثم اضغط اعتماد');
      d.review = review;
      setDraft({ ...d });
      if (autoApprove && onApplyAndApprove && !match.is_approved && d.players.length && ds.our_score != null && ds.their_score != null && !review.length) {
        await approveDraft(d);
      } else toast(review.length ? `اكتمل التحليل — فيه ${review.length} نقطة تحتاج مراجعتك قبل الاعتماد` : ds.their_score == null ? 'اكتمل التحليل — اكتب أهداف الخصم ثم اضغط اعتماد' : 'اكتمل التحليل — راجع المسودة قبل التطبيق', review.length ? 'red' : undefined);
    } catch (e) {
      if (jobId) await supabase.from('analysis_jobs').update({ status: 'failed', error: errMsg(e) }).eq('id', jobId);
      toast(errMsg(e), 'red');
    } finally { setProgress(null); loadJobs(); }
  }

  const name = (id: string) => players.find(p => p.id === id)?.name || '—';
  const val = (v: any) => (v == null ? <span className="muted small">غير متاح</span> : v);

  return (
    <div className="stack">
      {!match.leg && !match.is_approved && <Notice tone="red"><b>قبل رفع المقطع:</b> حدد الجولة فوق (ذهاب / إياب / فاصلة) عشان يحسب التأهل بمجموع المباراتين.</Notice>}
      <Notice tone="gold">النتائج مسودة فقط. لا يُحتسب أي شيء قبل مراجعتك واعتماد المباراة، وإعادة التحليل لا تكرر النقاط. الصور والفيديو تُعالج على جهازك ولا تُرفع لأي خادم.</Notice>

      {match.youtube_url && (
        <Notice tone="blue">
          <div className="stack-sm">
            <b>📸 استخراج الإحصائيات من فيديو YouTube</b>
            <ol className="small" style={{ paddingInlineStart: 18, margin: 0, lineHeight: 1.9 }}>
              <li>شغّل فيديو المباراة فوق وقدّمه لـ<b>شاشة إحصائيات نهاية المباراة</b> وأوقفه.</li>
              <li>خذ لقطة شاشة بالجوال (آيفون: زر الجنب + رفع الصوت). خذ لقطة للاعبين ولقطة للفريق.</li>
              <li>اضغط الزر تحت واختر اللقطات، ثم اضغط <b>تحليل</b> وراجع الأرقام.</li>
            </ol>
            <FilePick className="btn btn-gold" accept="image/*" multiple onFiles={addFiles}>🖼️ اختيار لقطات الشاشة من الصور</FilePick>
            <span className="muted small">YouTube لا يسمح للمواقع بقراءة الفيديو مباشرة، لذلك نستخدم لقطة الشاشة.</span>
          </div>
        </Notice>
      )}

      <div className="grid g2 stack-sm">
        <div className="stack">
          <Block label="1) 📹 أدرج مقطع الإحصائيات من جوالك" hint="صوّر أو سجّل شاشات إحصائيات نهاية المباراة (وقّف على كل شاشة ثانيتين). الذكاء الاصطناعي يلقط الشاشات ويقرأ الأرقام بنفسه. المقطع ما يُرفع لأي مكان">
            <FilePick className="btn btn-ghost" accept="video/*" onFiles={fs => { const f = fs?.[0]; if (f) { setVideoUrl(track(URL.createObjectURL(f))); setPendingScan(true); } }}>📹 إدراج مقطع</FilePick>
          </Block>
          <Block label="أو لقطات شاشة (سكرين شوت) للإحصائيات" hint="من جهاز اللعب أو تطبيق الجوال (لقطة لإحصائيات اللاعبين ولقطة لإحصائيات الفريق)">
            <FilePick className="btn btn-ghost" accept="image/*" multiple onFiles={addFiles}>🖼️ اختيار لقطات الشاشة</FilePick>
          </Block>
          {videoUrl && <>
            <video ref={videoRef} src={videoUrl} controls playsInline muted preload="auto" style={{ width: '100%', borderRadius: 12, background: '#000' }} />
            <div className="row gap-2 wrap">
              <Button variant="outline" onClick={autoScan} disabled={!!progress}>🤖 مسح المقطع تلقائياً</Button>
              <Button variant="ghost" onClick={captureFrame}>📸 التقاط الإطار الحالي يدوياً</Button>
            </div>
          </>}
          {images.length > 0 && (
            <div className="row wrap gap-2">
              {images.map((im, i) => (
                <div key={im.url} style={{ position: 'relative' }}>
                  <img src={im.url} alt={`لقطة ${i + 1}`} style={{ width: 96, height: 60, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--line-2)' }} />
                  <button className="icon-btn" style={{ position: 'absolute', top: -8, left: -8, width: 24, height: 24, fontSize: 11 }} aria-label="إزالة"
                    onClick={() => setImages(x => x.filter((_, j) => j !== i))}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="stack">
          <Field label="2) ترتيب أعمدة الأرقام بعد اسم اللاعب (كما في الصورة)">
            <div className="col gap-2">
              {opts.columns.map((c, i) => (
                <div key={i} className="row gap-2">
                  <span className="rank">{i + 1}</span>
                  <Select value={c} onChange={e => setCol(i, e.target.value as PlayerField)} style={{ minHeight: 38 }}>
                    {(Object.keys(FIELD_LABEL) as PlayerField[]).map(f => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}
                  </Select>
                  <button className="icon-btn" style={{ width: 38, height: 38 }} aria-label="حذف العمود" onClick={() => setOpts(o => ({ ...o, columns: o.columns.filter((_, j) => j !== i) }))}>✕</button>
                </div>
              ))}
              <Button small variant="ghost" onClick={() => setOpts(o => ({ ...o, columns: [...o.columns, 'skip'] }))}>+ عمود</Button>
            </div>
          </Field>
          <div className="grid g2">
            <Field label="مكان AVENGERS في شاشة الفريق"><Select value={opts.ourSide} onChange={e => setOpts({ ...opts, ourSide: e.target.value as 'left' | 'right' })}><option value="left">يسار</option><option value="right">يمين</option></Select></Field>
            <Field label="لغة اللعبة في الصورة"><Select value={opts.lang} onChange={e => setOpts({ ...opts, lang: e.target.value as 'eng' | 'ara+eng' })}><option value="eng">English</option><option value="ara+eng">العربية + English</option></Select></Field>
          </div>
        </div>
      </div>

      {progress ? (
        <div className="stack"><p className="small">{progress.label}</p><div className="bar-track"><div className="bar-fill" style={{ width: `${Math.round(progress.p * 100)}%` }} /></div></div>
      ) : <Button onClick={() => analyze()} disabled={!images.length}>🤖 3) تحليل ({images.length} صورة)</Button>}
      {onApplyAndApprove && !match.is_approved && (
        <div className="row gap-2 wrap" style={{ alignItems: 'center' }}>
          <span className="small"><b>النتيجة:</b> AVENGERS</span>
          <input className="input input-sm" style={{ width: 64 }} type="number" min={0} inputMode="numeric" aria-label="أهداف AVENGERS" value={score.ours} onChange={e => setScore({ ...score, ours: e.target.value })} />
          <span>-</span>
          <input className="input input-sm" style={{ width: 64 }} type="number" min={0} inputMode="numeric" aria-label="أهداف الخصم" value={score.theirs} onChange={e => setScore({ ...score, theirs: e.target.value })} />
          <span className="small">{match.opponent}</span>
          {score.theirs === '0' ? <span className="small">🧤 كلين شيت</span> : null}
        </div>
      )}
      {onApplyAndApprove && !match.is_approved && (
        <label className="check small"><input type="checkbox" checked={autoApprove} onChange={e => setAutoApprove(e.target.checked)} /> اعتمد المباراة واحسب النقاط تلقائياً بعد التحليل (تقدر تعيد فتحها وتصحح أي رقم)</label>
      )}
      {approving && <Notice tone="blue">جارٍ حفظ الإحصائيات واعتماد المباراة واحتساب النقاط…</Notice>}

      {draft && (
        <div className="card stack" style={{ borderColor: '#6aa9ff55' }}>
          <h3>المسودة المستخرجة — راجعها</h3>
          {draft.summary && <p className="small">{draft.summary}</p>}
          <div className="row wrap gap-2 small">
            <Badge tone="blue">النتيجة: {draft.our_score ?? '؟'} - {draft.their_score ?? '؟'}</Badge>
            <Badge>الاستحواذ: {draft.team.possession != null ? `${draft.team.possession}%` : 'غير متاح'}</Badge>
            <Badge>التسديدات: {draft.team.shots ?? 'غير متاح'}</Badge>
            <Badge>على المرمى: {draft.team.shots_on_target ?? 'غير متاح'}</Badge>
            <Badge>التمريرات: {draft.team.team_passes ?? 'غير متاح'}</Badge>
            <Badge>الافتكاكات: {draft.team.team_tackles ?? 'غير متاح'}</Badge>
          </div>
          {draft.players.length > 0 ? (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>اللاعب</th><th className="num">المركز</th><th className="num">تقييم</th><th className="num">أهداف</th><th className="num">صناعة</th><th className="num">تصديات</th><th className="num">جزاء</th><th className="num">تسديد</th><th className="num">تمرير</th><th className="num">افتكاك</th><th className="num">الثقة</th></tr></thead>
              <tbody>{draft.players.map(p => (
                <tr key={p.player_id} title={p.matched_text}>
                  <td><b>{name(p.player_id)}</b></td><td className="num">{p.position || '—'}</td><td className="num">{val(p.rating)}</td><td className="num">{val(p.goals)}</td><td className="num">{val(p.assists)}</td><td className="num">{val(p.saves)}</td><td className="num">{val(p.penalty_saves)}</td>
                  <td className="num">{val(p.shots)}</td><td className="num">{val(p.passes_completed)}</td><td className="num">{val(p.tackles_won)}</td>
                  <td className="num"><Badge tone={p.confidence >= 0.8 ? 'green' : p.confidence >= 0.5 ? 'gold' : 'red'}>{Math.round(p.confidence * 100)}%</Badge></td>
                </tr>))}</tbody></table></div>
          ) : <Notice tone="red">لم يُتعرف على أي لاعب من قائمة النادي. تأكد من وضوح الصورة وأن أسماء اللاعبين في الصورة تطابق أسماءهم أو معرفات FC في التطبيق.</Notice>}
          {!!draft.review?.length && (
            <Notice tone="red"><div><b>تحتاج مراجعتك قبل الاعتماد ({draft.review.length}):</b>
              <ul className="small" style={{ margin: '6px 0 0', paddingInlineStart: 18 }}>{draft.review.map((r, i) => <li key={i}>{r}</li>)}</ul></div></Notice>
          )}
          {draft.unavailable.length > 0 && <p className="small">⚠️ غير متاح ويحتاج إدخالاً يدوياً: {draft.unavailable.join('، ')}</p>}
          {draft.raw_text && <details><summary className="small muted" style={{ cursor: 'pointer' }}>النص المقروء من الصورة</summary>
            <pre className="small ltr" style={{ whiteSpace: 'pre-wrap', background: '#000', padding: 10, borderRadius: 10, maxHeight: 220, overflow: 'auto', textAlign: 'left' }}>{draft.raw_text}</pre></details>}
          {!match.is_approved && (
            <div className="row gap-2 wrap">
              {onApplyAndApprove && <Button loading={approving} onClick={() => approveDraft(draft)} disabled={!draft.players.length}>✓ اعتماد واحتساب النقاط</Button>}
              <Button variant="ghost" onClick={() => onApply(draft)} disabled={!draft.players.length && draft.team.possession == null}>مراجعة وتعديل قبل الاعتماد</Button>
            </div>
          )}
        </div>
      )}

      {jobs.length > 0 && (
        <details>
          <summary className="small muted" style={{ cursor: 'pointer' }}>سجل التحليلات السابقة ({jobs.length})</summary>
          <div className="list mt-2">{jobs.map(j => (
            <div key={j.id} className="list-item">
              <span className="grow small">{fmtDateTime(j.created_at)}{j.error ? ` — ${j.error}` : ''}</span>
              <Badge tone={j.status === 'done' ? 'green' : j.status === 'failed' ? 'red' : 'gold'}>{j.status === 'done' ? 'مكتمل' : j.status === 'failed' ? 'فشل' : 'جارٍ'}</Badge>
              {j.result && !match.is_approved && <Button small variant="ghost" onClick={() => setDraft(j.result)}>عرض</Button>}
            </div>))}</div>
        </details>
      )}
    </div>
  );
}
