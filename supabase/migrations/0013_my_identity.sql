-- اللاعب يعدّل اسمه في الموقع وآيدي السوني (معرّف FC) حقه بنفسه في أي وقت
create or replace function public.update_my_identity(p_name text, p_fc_id text)
returns void language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_name, '')); f text := btrim(coalesce(p_fc_id, ''));
begin
  if length(n) < 2 or length(n) > 40 then raise exception 'الاسم لازم يكون من 2 إلى 40 حرف'; end if;
  if length(f) < 2 or length(f) > 32 or f !~ '^[A-Za-z0-9_.-]+$' then
    raise exception 'آيدي السوني: من 2 إلى 32 حرف إنجليزي أو رقم أو _ . - بدون مسافات';
  end if;
  if exists (select 1 from public.players where lower(fc_id) = lower(f) and user_id is distinct from auth.uid()) then
    raise exception 'هذا الآيدي مستخدم من لاعب ثاني';
  end if;
  update public.players set name = n, fc_id = f where user_id = auth.uid();
  if not found then raise exception 'لا يوجد ملف لاعب مرتبط بحسابك'; end if;
  update public.users set display_name = n where id = auth.uid();
end $$;
revoke all on function public.update_my_identity(text, text) from public, anon;
grant execute on function public.update_my_identity(text, text) to authenticated;
