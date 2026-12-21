import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key && !url.includes('YOUR-PROJECT'));

export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** يحوّل أخطاء Supabase/PostgreSQL إلى رسالة عربية مفهومة */
export function errMsg(e: any): string {
  const m: string = e?.message || String(e || '');
  if (/Invalid login credentials/i.test(m)) return 'البريد أو كلمة المرور غير صحيحة';
  if (/Email not confirmed/i.test(m)) return 'أكّد بريدك الإلكتروني أولاً من الرسالة المرسلة لك';
  if (/User already registered/i.test(m)) return 'هذا البريد مسجّل مسبقاً';
  if (/Password should be/i.test(m)) return 'كلمة المرور قصيرة (6 أحرف على الأقل)';
  if (/row-level security|permission denied/i.test(m)) return 'ليست لديك صلاحية لهذه العملية';
  if (/duplicate key|unique/i.test(m)) return 'هذه البيانات موجودة مسبقاً';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'تعذّر الاتصال بالخادم، تحقق من الإنترنت';
  return m || 'حدث خطأ غير متوقع';
}
