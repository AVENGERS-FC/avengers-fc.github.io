-- =====================================================================
-- AVENGERS CLUB — التخزين، التذكير التلقائي، التحديث الفوري
-- شغّله بعد 0002
-- =====================================================================

-- 1) حاويات التخزين
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('match-videos', 'match-videos', false) on conflict (id) do nothing;

-- الصور الشخصية: الكل يقرأ، وكل مستخدم يرفع داخل مجلده فقط: avatars/<user_id>/...
drop policy if exists "avatars read" on storage.objects;
create policy "avatars read" on storage.objects for select using (bucket_id = 'avatars');
drop policy if exists "avatars own write" on storage.objects;
create policy "avatars own write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "avatars own update" on storage.objects;
create policy "avatars own update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "avatars own delete" on storage.objects;
create policy "avatars own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- فيديوهات المباريات: الإدارة فقط (الخطة المجانية = 1GB تخزين إجمالي، احذف الفيديو بعد التحليل)
drop policy if exists "videos admin" on storage.objects;
create policy "videos admin" on storage.objects for all to authenticated
  using (bucket_id = 'match-videos' and public.is_admin())
  with check (bucket_id = 'match-videos' and public.is_admin());

-- 2) تذكير قبل 60 دقيقة كل 5 دقائق (pg_cron متاح مجاناً في Supabase)
create extension if not exists pg_cron;
select cron.unschedule('avengers-reminders') where exists (select 1 from cron.job where jobname = 'avengers-reminders');
select cron.schedule('avengers-reminders', '*/5 * * * *', $$select public.send_due_reminders()$$);

-- 3) إشعارات فورية داخل التطبيق (Realtime)
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;
