-- =====================================================================
-- AVENGERS CLUB — 0004: مراجعة أمنية + إشعارات Push + إحصائيات الفريق
-- شغّله بعد 0003
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) إصلاحات أمنية من المراجعة
-- ---------------------------------------------------------------------

-- (أ) سجل العمليات كان يُظهر بيانات العقود والدفعات لأي إداري.
--     الآن: صفوف العقود والدفعات تظهر فقط لمن يملك صلاحية العقود.
drop policy if exists audit_read on public.audit_logs;
create policy audit_read on public.audit_logs for select to authenticated
  using (public.is_admin() and (table_name not in ('contracts','payments') or public.can_manage_contracts()));

-- (ب) المستخدم يستطيع فقط تعليم إشعاره كمقروء (لا تعديل العنوان أو النص)
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- (ج) المستخدم يعدّل اسمه المعروض فقط؛ الصلاحيات عبر set_user_role
revoke update on public.users from authenticated;
grant update (display_name) on public.users to authenticated;

-- (د) سجل تعديلات اللاعبين على أنفسهم (الحضور) ضمن السجل
drop trigger if exists audit_attendance on public.attendance;
create trigger audit_attendance after insert or update or delete on public.attendance
  for each row execute function public.audit_trigger();

-- (هـ) set_user_role يعمل الآن رغم سحب صلاحية التعديل المباشر (دالة security definer)
create or replace function public.set_user_role(p_user uuid, p_role app_role, p_contracts boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'هذه العملية للـ Super Admin فقط'; end if;
  if p_user = auth.uid() and p_role <> 'super_admin' then raise exception 'لا يمكنك تخفيض صلاحيتك بنفسك'; end if;
  update public.users set role = p_role, can_manage_contracts = (p_contracts and p_role <> 'player') where id = p_user;
  if not found then raise exception 'المستخدم غير موجود'; end if;
end $$;

-- ---------------------------------------------------------------------
-- 2) إحصائيات الفريق للمباراة (من شاشة إحصائيات نهاية المباراة)
--    كلها اختيارية: null = غير متاح
-- ---------------------------------------------------------------------
alter table public.matches
  add column if not exists possession int check (possession between 0 and 100),
  add column if not exists shots int check (shots >= 0),
  add column if not exists shots_on_target int check (shots_on_target >= 0),
  add column if not exists team_passes int check (team_passes >= 0),
  add column if not exists team_tackles int check (team_tackles >= 0),
  add column if not exists opp_shots int check (opp_shots >= 0),
  add column if not exists team_stats_source stat_source;

alter table public.player_statistics
  add column if not exists shots int check (shots >= 0);

-- إحصائيات الفريق تُقفل أيضاً بعد الاعتماد
create or replace function public.guard_match() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if new.is_approved then raise exception 'لا يمكن إنشاء مباراة معتمدة مباشرة'; end if;
    return new;
  end if;
  if new.is_approved is distinct from old.is_approved
     and coalesce(current_setting('app.match_approval', true), '') <> 'on' then
    raise exception 'استخدم زر الاعتماد أو إعادة الفتح';
  end if;
  if old.is_approved and new.is_approved and
     (new.our_score is distinct from old.our_score or new.their_score is distinct from old.their_score
      or new.status is distinct from old.status or new.season_id is distinct from old.season_id
      or new.possession is distinct from old.possession or new.shots is distinct from old.shots
      or new.shots_on_target is distinct from old.shots_on_target or new.team_passes is distinct from old.team_passes
      or new.team_tackles is distinct from old.team_tackles or new.opp_shots is distinct from old.opp_shots) then
    raise exception 'المباراة معتمدة؛ أعد فتحها قبل تعديل النتيجة أو إحصائيات الفريق';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 3) إشعارات Push خارج التطبيق (Web Push + VAPID)
-- ---------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;
revoke all on public.push_subscriptions from anon;

-- إعدادات خاصة غير مكشوفة للواجهة (مخطط خارج API)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.app_config (key text primary key, value text not null);

-- عند إنشاء أي إشعار: استدعاء Edge Function لإرساله كـ Push (إن كان مُعداً)
-- لا يفشل إنشاء الإشعار أبداً إذا لم يُعد Push أو تعذّر الإرسال.
create or replace function public.push_on_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text;
begin
  select value into v_url from private.app_config where key = 'push_function_url';
  select value into v_secret from private.app_config where key = 'push_webhook_secret';
  if v_url is null or v_secret is null or to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    return new;
  end if;
  begin
    execute 'select net.http_post(url := $1, body := $2, headers := $3)'
      using v_url,
            jsonb_build_object('notification_id', new.id),
            jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret);
  exception when others then
    raise warning 'push dispatch failed: %', sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function public.push_on_notification();

-- ---------------------------------------------------------------------
-- 4) ملخص إداري سريع (للإدارة فقط)
-- ---------------------------------------------------------------------
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  select jsonb_build_object(
    'active_players', (select count(*) from players where status = 'active'),
    'suspended_players', (select count(*) from players where status = 'suspended'),
    'pending_requests', (select count(*) from membership_requests where status = 'pending'),
    'admins', (select count(*) from users where role in ('admin','super_admin')),
    'matches_total', (select count(*) from matches),
    'matches_awaiting_approval', (select count(*) from matches where status = 'completed' and not is_approved),
    'matches_upcoming', (select count(*) from matches where status in ('upcoming','live')),
    'tournaments_active', (select count(*) from tournaments where status <> 'finished'),
    'push_devices', (select count(*) from push_subscriptions),
    'contracts_expiring', case when public.can_manage_contracts()
        then (select count(*) from contracts where ends_on between current_date and current_date + 30) end,
    'contracts_outstanding', case when public.can_manage_contracts()
        then (select coalesce(sum(c.total_value - coalesce((select sum(amount) from payments p where p.contract_id = c.id), 0)), 0) from contracts c) end
  ) into r;
  return r;
end $$;
