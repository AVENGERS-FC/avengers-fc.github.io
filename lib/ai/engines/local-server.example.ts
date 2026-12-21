/**
 * مثال (غير مفعّل): محرك يرسل الصور إلى خادم تحليل تشغّله أنت مجاناً على جهازك
 * (مثلاً Python + OpenCV لتحليل لقطات اللعب). لا يُستخدم أي API مدفوع.
 * لتفعيله: انسخه إلى local-server.ts وأضفه إلى ENGINES في lib/ai/engine.ts.
 */
import type { AnalysisEngine } from '../engine';

export const localEngine: AnalysisEngine = {
  id: 'local-server',
  name: 'خادم تحليل محلي (مجاني)',
  description: 'يرسل الصور إلى خادم على شبكتك المحلية',
  async analyze(input) {
    const url = process.env.NEXT_PUBLIC_LOCAL_ANALYZER_URL; // مثال: http://192.168.1.10:8000
    if (!url) throw new Error('لم يتم ضبط عنوان خادم التحليل المحلي');
    const form = new FormData();
    input.images.forEach((b, i) => form.append('images', b, `frame-${i}.png`));
    form.append('players', JSON.stringify(input.players));
    form.append('options', JSON.stringify(input.options));
    const res = await fetch(`${url}/analyze`, { method: 'POST', body: form });
    if (!res.ok) throw new Error('فشل خادم التحليل');
    return res.json();
  },
};
