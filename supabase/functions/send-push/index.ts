// Supabase Edge Function: send-push
// يُستدعى من قاعدة البيانات (مشغّل notifications_push) عند إنشاء أي إشعار،
// ويرسله كإشعار Push لكل أجهزة صاحب الإشعار المسجلة.
//
// الأسرار المطلوبة (supabase secrets set ...):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@example.com), PUSH_WEBHOOK_SECRET
// SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY متاحان تلقائياً داخل Edge Functions ولا يوضعان في الواجهة أبداً.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`missing secret ${k}`);
  return v;
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  try {
    if (req.headers.get('x-webhook-secret') !== env('PUSH_WEBHOOK_SECRET')) {
      return new Response('unauthorized', { status: 401 });
    }
    const { notification_id } = await req.json();
    if (!notification_id) return new Response('bad request', { status: 400 });

    webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
    const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

    const { data: n, error } = await db.from('notifications').select('id,user_id,title,body,link').eq('id', notification_id).single();
    if (error || !n) return new Response('notification not found', { status: 404 });

    const { data: subs } = await db.from('push_subscriptions').select('id,endpoint,p256dh,auth').eq('user_id', n.user_id);
    const payload = JSON.stringify({ title: n.title, body: n.body ?? '', link: n.link ?? '/' });

    let sent = 0, removed = 0;
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 6, urgency: 'high' });
        sent++;
        await db.from('push_subscriptions').update({ last_used_at: new Date().toISOString() }).eq('id', s.id);
      } catch (e: any) {
        // 404/410 = الاشتراك انتهى (حُذف التطبيق أو أُلغي الإذن) → نحذفه
        if (e?.statusCode === 404 || e?.statusCode === 410) {
          await db.from('push_subscriptions').delete().eq('id', s.id);
          removed++;
        } else {
          console.error('push failed', s.endpoint.slice(0, 40), e?.statusCode, e?.body);
        }
      }
    }
    return Response.json({ sent, removed });
  } catch (e) {
    console.error(e);
    return new Response('error', { status: 500 });
  }
});
