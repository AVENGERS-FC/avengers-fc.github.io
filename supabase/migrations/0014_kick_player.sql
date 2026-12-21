-- طرد لاعب من النادي (Super Admin فقط): يفقد الدخول للنادي ويرجع فقط لو قدّم طلب انضمام جديد وانقبل.
-- سجله وإحصائياته ونقاطه تبقى محفوظة (للتاريخ)، ولو انقبل من جديد يرجع لنفس ملفه.
alter table public.players add column if not exists kicked_at timestamptz;
alter table public.players add column if not exists kick_reason text;

create or replace function public.kick_player(p_player uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not public.is_super_admin() then raise exception 'الطرد للـ Super Admin فقط'; end if;
  select user_id into v_user from public.players where id = p_player;
  if not found then raise exception 'اللاعب غير موجود'; end if;
  if v_user = auth.uid() then raise exception 'ما تقدر تطرد نفسك'; end if;
  if v_user is not null and exists (select 1 from public.users where id = v_user and role = 'super_admin') then
    raise exception 'ما تقدر تطرد Super Admin — نزّل صلاحيته أول';
  end if;
  update public.players set status = 'suspended', kicked_at = now(), kick_reason = nullif(btrim(coalesce(p_reason, '')), '') where id = p_player;
  -- لو كان إداري تنسحب صلاحياته
  if v_user is not null then
    update public.users set role = 'player', can_manage_contracts = false where id = v_user;
    perform public.notify_user(v_user, 'تم طردك من نادي AVENGERS', coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'تقدر تقدّم طلب انضمام جديد والإدارة تقرر'), '/join');
  end if;
end $$;
revoke all on function public.kick_player(uuid, text) from public, anon;
grant execute on function public.kick_player(uuid, text) to authenticated;

-- المطرود يقدر يرسل طلب انضمام جديد (طلب معلّق واحد فقط — يضمنه الفهرس one_pending_request)
drop policy if exists req_insert on public.membership_requests;
create policy req_insert on public.membership_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null
              and not exists (select 1 from public.players p where p.user_id = auth.uid() and p.kicked_at is null));

-- القبول من جديد يرجّع اللاعب لنفس ملفه ويشيل الطرد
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
    on conflict (user_id) do update set status = 'active', kicked_at = null, kick_reason = null, name = excluded.name, fc_id = excluded.fc_id,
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
