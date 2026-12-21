// يولّد مفاتيح VAPID لإشعارات Push بدون أي مكتبات خارجية: node scripts/generate-vapid.mjs
// المفتاح العام يوضع في NEXT_PUBLIC_VAPID_PUBLIC_KEY (آمن)، والخاص في أسرار Supabase فقط.
import { generateKeyPairSync, randomBytes } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pubJwk = publicKey.export({ format: 'jwk' });
const privJwk = privateKey.export({ format: 'jwk' });
const b64u = (s) => Buffer.from(s, 'base64url');
const rawPublic = Buffer.concat([Buffer.from([4]), b64u(pubJwk.x), b64u(pubJwk.y)]).toString('base64url');
const rawPrivate = b64u(privJwk.d).toString('base64url');
const webhookSecret = randomBytes(24).toString('base64url');

console.log(`
# 1) في Cloudflare Pages (متغير بيئة) وفي .env.local:
NEXT_PUBLIC_VAPID_PUBLIC_KEY=${rawPublic}

# 2) أسرار Supabase (لا تضعها في الكود أبداً):
npx supabase secrets set VAPID_PUBLIC_KEY=${rawPublic} VAPID_PRIVATE_KEY=${rawPrivate} VAPID_SUBJECT=mailto:admin@example.com PUSH_WEBHOOK_SECRET=${webhookSecret}

# 3) في Supabase SQL Editor (بعد نشر الدالة):
insert into private.app_config(key, value) values
  ('push_function_url', 'https://YOUR-PROJECT.supabase.co/functions/v1/send-push'),
  ('push_webhook_secret', '${webhookSecret}')
on conflict (key) do update set value = excluded.value;
`);
