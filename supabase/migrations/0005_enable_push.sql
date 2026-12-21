-- =====================================================================
-- AVENGERS CLUB — 0005: تفعيل إرسال Push (اختياري، شغّله عند تجهيز Push)
-- يحتاج: نشر Edge Function send-push + ضبط الأسرار (راجع docs/PUSH.md)
-- =====================================================================
create extension if not exists pg_net;

-- ضع رابط الدالة والسر الناتج من: node scripts/generate-vapid.mjs
-- insert into private.app_config(key, value) values
--   ('push_function_url', 'https://YOUR-PROJECT.supabase.co/functions/v1/send-push'),
--   ('push_webhook_secret', 'PASTE-SECRET')
-- on conflict (key) do update set value = excluded.value;
