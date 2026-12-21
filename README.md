<p align="center"><img src="public/brand/logo.svg" width="120" alt="AVENGERS"></p>
<h1 align="center">AVENGERS CLUB</h1>
<p align="center">التطبيق الرسمي لإدارة نادي AVENGERS في EA SPORTS FC 27 Pro Clubs</p>

## المزايا
- لوحة تحكم بإحصائيات النادي ورسوم بيانية تفاعلية
- العضويات: طلب انضمام، قبول، رفض، تعليق، إعادة تفعيل
- المباريات: سجل دائم، نتائج، YouTube، تقارير، إحصائيات لكل لاعب، اعتماد إداري
- نظام النقاط الرسمي مع سجل لكل نقطة، وبدون أي تكرار عند إعادة الاعتماد
- تقييم الأداء من 10، منفصل عن النقاط
- الجوائز، تحليلات الأداء، قاعة الإنجازات
- التشكيلة على ملعب تفاعلي + تأكيد حضور المباريات والتدريبات
- البطولات وجداول الترتيب والتقويم
- العقود والمستحقات (للإدارة المخوّلة فقط، محمية بـ RLS)
- إشعارات فورية داخل التطبيق + إشعارات Push خارجه (iOS 16.4+ و Android) + تذكير قبل المباريات بـ 60 دقيقة
- تحليل آلي مجاني: قراءة شاشة إحصائيات نهاية المباراة (OCR داخل المتصفح) كمسودة يراجعها الإداري
- ترتيب الهدافين وصانعي الأهداف، أوسمة اللاعبين، إحصائيات الفريق (استحواذ، تسديدات)
- ثلاث صلاحيات وسجل عمليات (Audit Log)
- PWA للتثبيت على iPhone بدون App Store

## التقنيات (كلها مجانية)
Next.js 15 (تصدير ثابت) · TypeScript · Tailwind CSS · Supabase (PostgreSQL + Auth + RLS + Storage + Realtime + pg_cron + Edge Functions) · Web Push (VAPID) · tesseract.js · Cloudflare Pages · GitHub Actions

## الأوامر
```bash
npm install
npm run typecheck   # فحص الأنواع
npm test            # اختبارات محلل OCR
npm run build       # بناء الموقع في مجلد out
```

## البدء
راجع **[docs/SETUP.md](docs/SETUP.md)**. الخلاصة:
1. أنشئ مشروع Supabase مجاني وشغّل ملفات `supabase/migrations` بالترتيب.
2. انشر على Cloudflare Pages مع متغيري البيئة في `.env.example`.
3. أنشئ حسابك وعيّنه Super Admin.
4. ثبّت التطبيق على iPhone من Safari ← مشاركة ← إضافة إلى الشاشة الرئيسية.

## الملفات
| المسار | المحتوى |
|---|---|
| `app/` | صفحات التطبيق |
| `components/` | مكونات الواجهة |
| `lib/` | الاتصال بـ Supabase، الصلاحيات، الثوابت، محرك التحليل |
| `supabase/migrations/` | قاعدة البيانات والدوال والصلاحيات |
| `supabase/tests/` | اختبارات الأمان والنقاط |
| `public/brand/` | الشعار: SVG، PNG شفاف، الأصل |
| `public/icons/` | أيقونات iPhone و Android |
| `supabase/functions/send-push/` | إرسال إشعارات Push |
| `scripts/generate-vapid.mjs` | توليد مفاتيح Push |
| `.github/workflows/` | فحص البناء، النسخ الاحتياطي، keep-alive |
| `docs/` | الإعداد، الخدمات المجانية، دليل الإدارة، التحليل الآلي، الاختبارات |
