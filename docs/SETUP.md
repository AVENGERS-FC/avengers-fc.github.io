# دليل الإعداد والنشر المجاني — AVENGERS CLUB

كل الخطوات تتم من المتصفح، ولا تحتاج بطاقة دفع ولا دومين.

---

## 1) إنشاء قاعدة البيانات على Supabase (مجاناً)

1. ادخل إلى https://supabase.com وأنشئ حساباً مجانياً (يمكن الدخول بحساب GitHub).
2. اضغط **New project** واختر:
   - الاسم: `avengers-club`
   - كلمة مرور قوية لقاعدة البيانات (احفظها، تحتاجها للنسخ الاحتياطي فقط)
   - المنطقة: الأقرب لكم (مثلاً Frankfurt أو Mumbai)
   - الخطة: **Free**
3. بعد جاهزية المشروع افتح **SQL Editor** ← **New query** وشغّل الملفات بالترتيب، كل ملف كاملاً:
   1. `supabase/migrations/0001_schema.sql`
   2. `supabase/migrations/0002_logic_security.sql`
   3. `supabase/migrations/0003_storage_cron_realtime.sql`
   4. `supabase/migrations/0004_security_push_teamstats.sql`
   5. (اختياري لإشعارات Push) `0005_enable_push.sql`، راجع [PUSH.md](PUSH.md)
   > إذا ظهر خطأ في الملف الثالث بخصوص `pg_cron`: افتح **Database → Extensions** وفعّل `pg_cron` ثم أعد تشغيل الملف.
4. من **Authentication → URL Configuration**:
   - **Site URL**: رابط التطبيق بعد النشر (مثل `https://avengers-club.pages.dev`)
   - أضف نفس الرابط في **Redirect URLs** مع `/**` في آخره.
5. من **Project Settings → API** انسخ:
   - `Project URL` ← هذا `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key ← هذا `NEXT_PUBLIC_SUPABASE_ANON_KEY`

> ⚠️ **لا تستخدم مفتاح `service_role` في التطبيق أبداً.** مفتاح `anon` آمن للواجهة لأن كل الحماية مطبقة داخل قاعدة البيانات (RLS).

---

## 2) إنشاء حساب الـ Super Admin بأمان

1. افتح التطبيق بعد النشر، وأنشئ حسابك من شاشة **حساب جديد**، وأكّد بريدك.
2. في Supabase افتح **SQL Editor** وشغّل (غيّر البريد لبريدك):

```sql
update public.users set role = 'super_admin'
where id = (select id from auth.users where email = 'your@email.com');
```

3. سجّل خروج ثم دخول. ستظهر لك **لوحة الإدارة** و**العقود**.
4. من لوحة الإدارة ← **المواسم**: أنشئ أول موسم.
5. إن أردت أن تكون لاعباً أيضاً: قدّم طلب انضمام من حسابك ثم اقبله من لوحة الإدارة.

لماذا هذه الطريقة آمنة؟ تغيير الصلاحيات محمي بمشغّل في قاعدة البيانات: لا يستطيع أي مستخدم رفع صلاحياته من التطبيق، والتغيير مسموح فقط من SQL Editor (لصاحب المشروع) أو من Super Admin آخر. ولا يمكن حذف آخر Super Admin.

---

## 3) التحقق من البناء قبل النشر (مجاني على GitHub)

بعد رفع المشروع إلى GitHub، ملف `.github/workflows/ci.yml` يشغّل تلقائياً:
`npm install` ← `npm run typecheck` ← `npm test` ← `npm run build` + اختبارات أمان قاعدة البيانات.
افتح تبويب **Actions** في المستودع: ✅ يعني نجح كل شيء، و ❌ تضغط عليه فتظهر رسالة الخطأ كاملة (انسخها وأرسلها لإصلاحها).

## 4) نشر التطبيق مجاناً على Cloudflare Pages

### الطريقة أ — عبر GitHub (الأسهل للتحديثات)
1. أنشئ مستودعاً **خاصاً (Private)** على GitHub وارفع مجلد المشروع كاملاً.
2. ادخل https://dash.cloudflare.com ← **Workers & Pages** ← **Create** ← **Pages** ← **Connect to Git** واختر المستودع.
3. إعدادات البناء:
   - Framework preset: **Next.js (Static HTML Export)**
   - Build command: `npm run build`
   - Build output directory: `out`
4. **Environment variables** (Production):
   - `NEXT_PUBLIC_SUPABASE_URL` = رابط المشروع
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = مفتاح anon
   - `NODE_VERSION` = `20`
   - (اختياري) `NEXT_PUBLIC_VAPID_PUBLIC_KEY` لإشعارات Push
5. **Save and Deploy**. بعد دقائق تحصل على رابط مثل `https://avengers-club.pages.dev`.
6. ارجع لخطوة Supabase رقم 4 وضع هذا الرابط.

### الطريقة ب — من جهازك مباشرة
```bash
npm install
cp .env.example .env.local      # ثم ضع القيم الحقيقية
npm run build                    # يُنتج مجلد out
npx wrangler pages deploy out --project-name avengers-club
```

### التشغيل محلياً للتجربة
```bash
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3000
```

---

## 5) تثبيت التطبيق على iPhone (بدون App Store وبدون رسوم Apple)

1. افتح رابط التطبيق في **Safari** (يجب Safari تحديداً).
2. اضغط زر **المشاركة** (المربع مع السهم للأعلى) أسفل الشاشة.
3. مرّر للأسفل واختر **إضافة إلى الشاشة الرئيسية**.
4. تأكد أن الاسم **AVENGERS** واضغط **إضافة**.
5. ستظهر أيقونة شعار النادي على الشاشة الرئيسية، ويفتح التطبيق بشاشة كاملة بدون شريط Safari.

على Android: افتح الرابط في Chrome ← القائمة ⋮ ← **تثبيت التطبيق**.

---

## 6) الإشعارات

| الإشعار | كيف يعمل |
|---|---|
| إضافة مباراة / تغيير موعد / اعتماد نتيجة / قبول عضوية / تعديل النقاط | يُنشأ تلقائياً داخل قاعدة البيانات |
| التذكير قبل المباراة بـ 60 دقيقة | مهمة `pg_cron` كل 5 دقائق (مجانية) |
| داخل التطبيق | جرس مع عدّاد فوري (Realtime). يعمل بدون أي إعداد |
| خارج التطبيق (Push) | يحتاج إعداداً لمرة واحدة: [PUSH.md](PUSH.md). على iPhone يتطلب iOS 16.4+ وإضافة التطبيق للشاشة الرئيسية |

## 7) الصيانة

- **إيقاف المشروع المجاني:** Supabase يوقف المشروع المجاني بعد أسبوع بدون نشاط. استخدام النادي الأسبوعي يكفي عادةً، ولتقليل الاحتمال فعّل ملف `.github/workflows/keepalive.yml` بإضافة السرّين `SUPABASE_URL` و `SUPABASE_ANON_KEY` في إعدادات المستودع ← Secrets. إذا توقف المشروع، أعد تشغيله من لوحة Supabase بضغطة (البيانات لا تُحذف).
- **النسخ الاحتياطي:** الخطة المجانية لا تشمل نسخاً تلقائية. فعّل `.github/workflows/backup.yml` بإضافة سرّ `SUPABASE_DB_URL` (من Supabase ← Connect ← Session pooler). ينتج نسخة أسبوعية تحفظها GitHub 90 يوماً.
- **رسائل البريد:** خدمة البريد المدمجة في Supabase محدودة بعدد قليل من الرسائل في الساعة. إذا كثر التسجيل دفعة واحدة، يمكن ربط SMTP مجاني (مثل Brevo) من Authentication ← SMTP.
- **التحديثات:** أي تعديل ترفعه على GitHub يُنشر تلقائياً.
