-- =====================================================================
-- AVENGERS CLUB — الدوال، المشغلات، الصلاحيات (RLS)
-- شغّله بعد 0001_schema.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- دوال الصلاحيات
-- ---------------------------------------------------------------------
create or replace function public.my_role() returns app_role
language sql stable security definer set search_path = public as $$
  select role from public.users where id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin','super_admin') from public.users where id = auth.uid()), false)
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'super_admin' from public.users where id = auth.uid()), false)
$$;

create or replace function public.can_manage_contracts() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'super_admin' or (role = 'admin' and can_manage_contracts)
                   from public.users where id = auth.uid()), false)
$$;

create or replace function public.my_player_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.players where user_id = auth.uid() and status = 'active'
$$;

-- عضو = إداري أو لاعب مفعّل
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.players where user_id = auth.uid() and status = 'active')
$$;

-- ---------------------------------------------------------------------
-- إنشاء صف المستخدم تلقائياً عند التسجيل
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, display_name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- منع أي مستخدم من رفع صلاحياته بنفسه
create or replace function public.protect_user_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.can_manage_contracts is distinct from old.can_manage_contracts) then
    -- auth.uid() فارغ = تنفيذ من SQL Editor أو مفتاح الخادم (لإنشاء أول Super Admin)
    if auth.uid() is not null and not public.is_super_admin() then
      raise exception 'غير مصرح بتغيير الصلاحيات';
    end if;
    if old.role = 'super_admin' and new.role <> 'super_admin'
       and (select count(*) from public.users where role = 'super_admin') <= 1 then
      raise exception 'لا يمكن إزالة آخر Super Admin';
    end if;
  end if;
  if new.id <> old.id then raise exception 'غير مسموح'; end if;
  return new;
end $$;

drop trigger if exists users_protect_role on public.users;
create trigger users_protect_role before update on public.users
  for each row execute function public.protect_user_role();

-- ---------------------------------------------------------------------
-- الإشعارات
-- ---------------------------------------------------------------------
create or replace function public.notify_user(p_user uuid, p_title text, p_body text, p_link text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body, link) values (p_user, p_title, p_body, p_link);
$$;

create or replace function public.notify_members(p_title text, p_body text, p_link text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body, link)
  select u.id, p_title, p_body, p_link from public.users u
  where u.role in ('admin','super_admin')
     or exists (select 1 from public.players p where p.user_id = u.id and p.status = 'active');
$$;
revoke execute on function public.notify_user(uuid,text,text,text) from public, anon, authenticated;
revoke execute on function public.notify_members(text,text,text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- سجل العمليات Audit Log
-- ---------------------------------------------------------------------
create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  v_id := coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id',
                   (to_jsonb(coalesce(new, old))->>'match_id') || ':' || (to_jsonb(coalesce(new, old))->>'player_id'));
  insert into public.audit_logs (actor, action, table_name, row_id, old_data, new_data)
  values (auth.uid(), tg_op, tg_table_name, v_id,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['users','players','membership_requests','matches','player_statistics','player_ratings',
                           'points_transactions','awards','contracts','payments','seasons','club_settings','tournaments']
  loop
    execute format('drop trigger if exists audit_%1$s on public.%1$I', t);
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function public.audit_trigger()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- العضوية
-- ---------------------------------------------------------------------
create or replace function public.review_membership(p_request uuid, p_approve boolean, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare r public.membership_requests; v_player uuid;
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  select * into r from public.membership_requests where id = p_request for update;
  if not found then raise exception 'الطلب غير موجود'; end if;
  if r.status <> 'pending' then raise exception 'تمت مراجعة هذا الطلب مسبقاً'; end if;

  if p_approve then
    if exists (select 1 from public.players where lower(fc_id) = lower(r.fc_id) and user_id is distinct from r.user_id) then
      raise exception 'معرف FC27 مستخدم للاعب آخر';
    end if;
    insert into public.players (user_id, name, fc_id, primary_position, secondary_position, bio)
    values (r.user_id, r.name, r.fc_id, r.primary_position, r.secondary_position, r.extra_info)
    on conflict (user_id) do update set status = 'active', name = excluded.name, fc_id = excluded.fc_id,
      primary_position = excluded.primary_position, secondary_position = excluded.secondary_position
    returning id into v_player;
    perform public.notify_user(r.user_id, 'تم قبول طلب انضمامك 🎉', 'مرحباً بك في نادي AVENGERS', '/');
  else
    perform public.notify_user(r.user_id, 'تم رفض طلب الانضمام', coalesce(p_note, 'يمكنك التواصل مع الإدارة'), '/join');
  end if;

  update public.membership_requests
     set status = case when p_approve then 'approved'::request_status else 'rejected'::request_status end,
         reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note
   where id = p_request;
  return v_player;
end $$;

-- تعديل اللاعب لبياناته المسموح بها فقط
create or replace function public.update_my_player(p_avatar_url text, p_bio text, p_secondary_position text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.players set avatar_url = p_avatar_url, bio = p_bio, secondary_position = p_secondary_position
   where user_id = auth.uid();
  if not found then raise exception 'لا يوجد ملف لاعب مرتبط بحسابك'; end if;
end $$;

create or replace function public.set_user_role(p_user uuid, p_role app_role, p_contracts boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'هذه العملية للـ Super Admin فقط'; end if;
  update public.users set role = p_role, can_manage_contracts = (p_contracts and p_role <> 'player') where id = p_user;
end $$;

-- ---------------------------------------------------------------------
-- حماية المباريات المعتمدة من التلاعب
-- ---------------------------------------------------------------------
create or replace function public.guard_match() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if new.is_approved then raise exception 'لا يمكن إنشاء مباراة معتمدة مباشرة'; end if;
    return new;
  end if;
  -- الاعتماد وإلغاؤه فقط عبر approve_match / reopen_match
  if new.is_approved is distinct from old.is_approved
     and coalesce(current_setting('app.match_approval', true), '') <> 'on' then
    raise exception 'استخدم زر الاعتماد أو إعادة الفتح';
  end if;
  if old.is_approved and new.is_approved and
     (new.our_score is distinct from old.our_score or new.their_score is distinct from old.their_score
      or new.status is distinct from old.status or new.season_id is distinct from old.season_id) then
    raise exception 'المباراة معتمدة؛ أعد فتحها قبل تعديل النتيجة';
  end if;
  return new;
end $$;

drop trigger if exists matches_guard on public.matches;
create trigger matches_guard before insert or update on public.matches
  for each row execute function public.guard_match();

create or replace function public.guard_match_children() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_match uuid := coalesce(new.match_id, old.match_id);
begin
  if exists (select 1 from public.matches where id = v_match and is_approved)
     and coalesce(current_setting('app.match_approval', true), '') <> 'on' then
    raise exception 'المباراة معتمدة؛ أعد فتحها قبل تعديل الإحصائيات أو التقييمات';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_table_name = 'player_statistics' then new.updated_at := now(); end if;
  return new;
end $$;

drop trigger if exists stats_guard on public.player_statistics;
create trigger stats_guard before insert or update or delete on public.player_statistics
  for each row execute function public.guard_match_children();
drop trigger if exists ratings_guard on public.player_ratings;
create trigger ratings_guard before insert or update or delete on public.player_ratings
  for each row execute function public.guard_match_children();

-- إشعارات المباريات (إضافة / تغيير موعد)
create or replace function public.match_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_members('مباراة جديدة ⚽', 'ضد ' || new.opponent || ' — ' ||
      to_char(new.scheduled_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI'), '/match?id=' || new.id);
  elsif new.scheduled_at is distinct from old.scheduled_at and new.status = 'upcoming' then
    update public.matches set reminder_sent = false where id = new.id and reminder_sent;
    perform public.notify_members('تغيير موعد مباراة ⏰', 'ضد ' || new.opponent || ' — الموعد الجديد ' ||
      to_char(new.scheduled_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI'), '/match?id=' || new.id);
  end if;
  return new;
end $$;

drop trigger if exists matches_notify on public.matches;
create trigger matches_notify after insert or update of scheduled_at on public.matches
  for each row execute function public.match_notify();

-- ---------------------------------------------------------------------
-- نظام النقاط الرسمي + الاعتماد (بدون تكرار)
--   هدف 5 | افتكاك صحيح 5 | تمريرة صحيحة 3
--   أفضل لاعب عند الفوز 15 | الثاني 10 | الثالث 5
-- ---------------------------------------------------------------------
create or replace function public.approve_match(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.matches; v_win boolean;
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  select * into m from public.matches where id = p_match for update;
  if not found then raise exception 'المباراة غير موجودة'; end if;
  if m.status <> 'completed' then raise exception 'يجب أن تكون حالة المباراة "مكتملة"'; end if;
  if m.our_score is null or m.their_score is null then raise exception 'أدخل النتيجة أولاً'; end if;
  if m.is_approved then raise exception 'المباراة معتمدة مسبقاً'; end if;
  if m.season_id is null then
    update public.matches set season_id = (select id from public.seasons where is_current) where id = p_match;
    select * into m from public.matches where id = p_match;
  end if;

  perform set_config('app.match_approval', 'on', true);
  v_win := m.our_score > m.their_score;

  -- احذف أي نقاط آلية سابقة لهذه المباراة ثم أعد الحساب (لا تكرار أبداً)
  delete from public.points_transactions where match_id = p_match and kind <> 'adjustment';

  insert into public.points_transactions (player_id, match_id, season_id, kind, quantity, points, created_by)
  select s.player_id, p_match, m.season_id, x.kind, x.qty, x.qty * x.per, auth.uid()
  from public.player_statistics s
  cross join lateral (values ('goal'::points_kind, s.goals, 5),
                             ('tackle'::points_kind, coalesce(s.tackles_won,0), 5),
                             ('pass'::points_kind, coalesce(s.passes_completed,0), 3)) as x(kind, qty, per)
  where s.match_id = p_match and x.qty > 0;

  if v_win then
    insert into public.points_transactions (player_id, match_id, season_id, kind, quantity, points, created_by)
    select s.player_id, p_match, m.season_id,
           (array['mvp1','mvp2','mvp3']::points_kind[])[s.match_rank], 1,
           (array[15,10,5])[s.match_rank], auth.uid()
    from public.player_statistics s where s.match_id = p_match and s.match_rank is not null;
  end if;

  update public.player_statistics set verified = true where match_id = p_match;
  update public.matches set is_approved = true, approved_by = auth.uid(), approved_at = now() where id = p_match;
  perform set_config('app.match_approval', 'off', true);

  perform public.notify_members('تم اعتماد نتيجة المباراة ✅',
    'AVENGERS ' || m.our_score || ' - ' || m.their_score || ' ' || m.opponent || ' — تم تحديث النقاط والترتيب',
    '/match?id=' || p_match);
end $$;

create or replace function public.reopen_match(p_match uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'اكتب سبب إعادة الفتح'; end if;
  perform set_config('app.match_approval', 'on', true);
  delete from public.points_transactions where match_id = p_match and kind <> 'adjustment';
  update public.matches set is_approved = false, approved_by = null, approved_at = null where id = p_match and is_approved;
  if not found then raise exception 'المباراة غير معتمدة'; end if;
  perform set_config('app.match_approval', 'off', true);
  insert into public.audit_logs (actor, action, table_name, row_id, new_data)
  values (auth.uid(), 'REOPEN', 'matches', p_match::text, jsonb_build_object('reason', p_reason));
end $$;

-- تعديل يدوي للنقاط مع سبب إلزامي
create or replace function public.adjust_points(p_player uuid, p_points int, p_reason text, p_match uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  if p_points = 0 then raise exception 'القيمة لا يمكن أن تكون صفراً'; end if;
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'سبب التعديل إلزامي'; end if;
  insert into public.points_transactions (player_id, match_id, season_id, kind, quantity, points, reason, created_by)
  values (p_player, p_match, (select id from public.seasons where is_current), 'adjustment', 1, p_points, p_reason, auth.uid());
  select user_id into v_user from public.players where id = p_player;
  if v_user is not null then
    perform public.notify_user(v_user, 'تعديل على نقاطك',
      (case when p_points > 0 then '+' else '' end) || p_points || ' نقطة — ' || p_reason, '/standings');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- تذكير قبل 60 دقيقة (يُشغّل كل 5 دقائق عبر pg_cron)
-- ---------------------------------------------------------------------
create or replace function public.send_due_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select m.id, m.opponent, m.scheduled_at, t.name as tname
           from public.matches m
           left join public.tournament_matches tm on tm.match_id = m.id
           left join public.tournaments t on t.id = tm.tournament_id
           where m.status = 'upcoming' and not m.reminder_sent
             and m.scheduled_at between now() and now() + interval '60 minutes'
           for update of m skip locked
  loop
    perform public.notify_members(coalesce('🏆 ' || r.tname || ' — ', '') || 'المباراة بعد أقل من ساعة',
      'ضد ' || r.opponent || ' الساعة ' || to_char(r.scheduled_at at time zone 'Asia/Riyadh', 'HH24:MI'), '/match?id=' || r.id);
    update public.matches set reminder_sent = true where id = r.id;
    n := n + 1;
  end loop;
  for r in select id, title, scheduled_at from public.trainings
           where not reminder_sent and scheduled_at between now() and now() + interval '60 minutes'
  loop
    perform public.notify_members('🏃 ' || r.title || ' بعد أقل من ساعة',
      'الساعة ' || to_char(r.scheduled_at at time zone 'Asia/Riyadh', 'HH24:MI'), '/calendar');
    update public.trainings set reminder_sent = true where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.send_due_reminders() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- العروض الإحصائية (تحترم RLS للمستخدم)
-- ---------------------------------------------------------------------
create or replace view public.v_player_season_stats with (security_invoker = true) as
select p.id as player_id, p.name, p.fc_id, p.avatar_url, p.primary_position, p.status,
       m.season_id,
       count(distinct s.match_id) as appearances,
       coalesce(sum(s.goals),0) as goals,
       coalesce(sum(s.assists),0) as assists,
       coalesce(sum(s.passes_completed),0) as passes,
       coalesce(sum(s.tackles_won),0) as tackles,
       coalesce(sum(s.saves),0) as saves,
       count(*) filter (where s.clean_sheet) as clean_sheets,
       count(*) filter (where s.match_rank = 1 and m.our_score > m.their_score) as motm
from public.players p
join public.player_statistics s on s.player_id = p.id
join public.matches m on m.id = s.match_id and m.is_approved
group by p.id, m.season_id;

create or replace view public.v_player_points with (security_invoker = true) as
select p.id as player_id, p.name, p.avatar_url, p.primary_position, t.season_id,
       coalesce(sum(t.points),0)::int as points
from public.players p
join public.points_transactions t on t.player_id = p.id
group by p.id, t.season_id;

create or replace view public.v_player_rating_avg with (security_invoker = true) as
select r.player_id, m.season_id, round(avg(r.rating),2) as avg_rating, count(*) as rated_matches, max(r.rating) as best_rating
from public.player_ratings r join public.matches m on m.id = r.match_id and m.is_approved
group by r.player_id, m.season_id;

create or replace view public.v_club_summary with (security_invoker = true) as
select season_id,
       count(*) as played,
       count(*) filter (where our_score > their_score) as wins,
       count(*) filter (where our_score = their_score) as draws,
       count(*) filter (where our_score < their_score) as losses,
       coalesce(sum(our_score),0) as goals_for,
       coalesce(sum(their_score),0) as goals_against
from public.matches where is_approved and status = 'completed'
group by season_id;

create or replace view public.v_contract_balances with (security_invoker = true) as
select c.*, p.name as player_name,
       coalesce((select sum(amount) from public.payments x where x.contract_id = c.id),0) as paid,
       c.total_value - coalesce((select sum(amount) from public.payments x where x.contract_id = c.id),0) as remaining,
       (c.ends_on - current_date) as days_left
from public.contracts c join public.players p on p.id = c.player_id;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['users','club_settings','seasons','players','membership_requests','tournaments','matches',
    'tournament_matches','tournament_standings','match_players','player_statistics','player_ratings','points_transactions',
    'analysis_jobs','awards','hall_of_fame','lineups','trainings','attendance','contracts','payments','notifications','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- users
drop policy if exists users_select on public.users;
create policy users_select on public.users for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists users_update on public.users;
create policy users_update on public.users for update to authenticated
  using (id = auth.uid() or public.is_super_admin()) with check (id = auth.uid() or public.is_super_admin());

-- إعدادات النادي
drop policy if exists settings_select on public.club_settings;
create policy settings_select on public.club_settings for select to authenticated using (true);
drop policy if exists settings_update on public.club_settings;
create policy settings_update on public.club_settings for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- جداول يقرأها الأعضاء ويكتبها الإداريون
do $$ declare t text; begin
  foreach t in array array['seasons','players','tournaments','matches','tournament_matches','tournament_standings',
                           'match_players','player_statistics','player_ratings','hall_of_fame','lineups','trainings']
  loop
    execute format('drop policy if exists %1$s_read on public.%1$I', t);
    execute format('create policy %1$s_read on public.%1$I for select to authenticated using (public.is_member())', t);
    execute format('drop policy if exists %1$s_write on public.%1$I', t);
    execute format('create policy %1$s_write on public.%1$I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;
-- المتقدم بطلب انضمام يحتاج قراءة المواسم فقط
drop policy if exists seasons_read_all on public.seasons;
create policy seasons_read_all on public.seasons for select to authenticated using (true);

-- طلبات الانضمام
drop policy if exists req_select on public.membership_requests;
create policy req_select on public.membership_requests for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists req_insert on public.membership_requests;
create policy req_insert on public.membership_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null
              and not exists (select 1 from public.players p where p.user_id = auth.uid()));

-- النقاط: قراءة فقط؛ الكتابة عبر الدوال المعتمدة
drop policy if exists points_read on public.points_transactions;
create policy points_read on public.points_transactions for select to authenticated using (public.is_member());

-- الجوائز: اللاعب يرى المعتمدة فقط
drop policy if exists awards_read on public.awards;
create policy awards_read on public.awards for select to authenticated using (public.is_admin() or (public.is_member() and is_approved));
drop policy if exists awards_write on public.awards;
create policy awards_write on public.awards for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- التحليل الآلي: إدارة فقط
drop policy if exists jobs_admin on public.analysis_jobs;
create policy jobs_admin on public.analysis_jobs for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- الحضور: اللاعب يؤكد حضوره فقط
drop policy if exists att_read on public.attendance;
create policy att_read on public.attendance for select to authenticated using (public.is_member());
drop policy if exists att_insert on public.attendance;
create policy att_insert on public.attendance for insert to authenticated
  with check (public.is_admin() or player_id = public.my_player_id());
drop policy if exists att_update on public.attendance;
create policy att_update on public.attendance for update to authenticated
  using (public.is_admin() or player_id = public.my_player_id())
  with check (public.is_admin() or player_id = public.my_player_id());
drop policy if exists att_delete on public.attendance;
create policy att_delete on public.attendance for delete to authenticated using (public.is_admin());

-- العقود والدفعات: الإدارة المخوّلة فقط (على مستوى قاعدة البيانات)
drop policy if exists contracts_all on public.contracts;
create policy contracts_all on public.contracts for all to authenticated
  using (public.can_manage_contracts()) with check (public.can_manage_contracts());
drop policy if exists payments_all on public.payments;
create policy payments_all on public.payments for all to authenticated
  using (public.can_manage_contracts()) with check (public.can_manage_contracts());

-- الإشعارات: كل مستخدم يرى إشعاراته فقط
drop policy if exists notif_select on public.notifications;
create policy notif_select on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notif_update on public.notifications;
create policy notif_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists notif_delete on public.notifications;
create policy notif_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

-- سجل العمليات: الإدارة قراءة فقط
drop policy if exists audit_read on public.audit_logs;
create policy audit_read on public.audit_logs for select to authenticated using (public.is_admin());

-- لا وصول للزوار غير المسجلين
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.points_transactions, public.audit_logs from authenticated;
revoke insert, delete on public.notifications from authenticated;
grant usage on all sequences in schema public to authenticated;
