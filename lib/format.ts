const TZ = 'Asia/Riyadh';
export const fmtDate = (d?: string | null) =>
  d ? new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeZone: TZ }).format(new Date(d)) : '—';
export const fmtDateTime = (d?: string | null) =>
  d ? new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ }).format(new Date(d)) : '—';
export const fmtTime = (d?: string | null) =>
  d ? new Intl.DateTimeFormat('ar-SA-u-nu-latn', { timeStyle: 'short', timeZone: TZ }).format(new Date(d)) : '—';
export const fmtMoney = (n: number, cur = 'SAR') =>
  new Intl.NumberFormat('ar-SA-u-nu-latn', { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(n || 0);
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** قيمة لحقل datetime-local من تاريخ ISO (بتوقيت الجهاز) */
export const toLocalInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
};
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

export function resultOf(m: { our_score: number | null; their_score: number | null }) {
  if (m.our_score == null || m.their_score == null) return null;
  return m.our_score > m.their_score ? 'W' : m.our_score === m.their_score ? 'D' : 'L';
}

/** يستخرج معرف فيديو YouTube من الرابط */
export function youtubeId(url?: string | null) {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|v=|\/live\/|\/embed\/|\/shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}
