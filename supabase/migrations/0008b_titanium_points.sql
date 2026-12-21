-- 0008b: نظام النقاط الرسمي الجديد (مطابق لنقاط منظمة تيتانيوم)
--   هدف 3 لكل المراكز | صناعة 4 للوسط وصانع اللعب (CM, CAM, LM, RM) و2 لباقي المراكز
--   مشاركة أساسياً 1 | التأهل 1 لجميع لاعبي النادي | لاعب المباراة (أعلى تقييم) 3
--   كلين شيت 5 للحارس والدفاع والظهير والارتكاز (GK, CB, LB, RB, CDM)
--   كل 3 تصديات للحارس 1 (لا تُجمع البقايا بين المباريات) | تصدي ركلة جزاء 5
--   لا نقاط فوز ولا نقاط دقائق
alter table public.player_statistics add column if not exists penalty_saves int not null default 0 check (penalty_saves >= 0);
alter table public.matches add column if not exists qualified boolean not null default false;

create or replace function public.approve_match(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.matches; v_best numeric;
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
  delete from public.points_transactions where match_id = p_match and kind <> 'adjustment';

  -- مركز اللاعب في المباراة (من التشكيلة المسجلة) وإلا مركزه الأساسي
  create temp table _ps on commit drop as
  select s.player_id, s.goals, s.assists, coalesce(s.saves, 0) as saves, s.penalty_saves,
         coalesce(mp.position, p.primary_position) as pos, coalesce(mp.is_starter, true) as starter
    from public.player_statistics s
    join public.players p on p.id = s.player_id
    left join public.match_players mp on mp.match_id = s.match_id and mp.player_id = s.player_id
   where s.match_id = p_match;

  insert into public.points_transactions (player_id, match_id, season_id, kind, quantity, points, created_by)
  select x.player_id, p_match, m.season_id, x.kind, x.qty, x.pts, auth.uid()
  from (
    select player_id, 'goal'::points_kind kind, goals qty, goals * 3 pts from _ps where goals > 0
    union all
    select player_id, 'assist', assists, assists * (case when pos in ('CM','CAM','LM','RM') then 4 else 2 end) from _ps where assists > 0
    union all
    select player_id, 'appearance', 1, 1 from _ps where starter
    union all
    select player_id, 'clean_sheet', 1, 5 from _ps where m.their_score = 0 and pos in ('GK','CB','LB','RB','CDM')
    union all
    select player_id, 'saves', saves, saves / 3 from _ps where pos = 'GK' and saves >= 3
    union all
    select player_id, 'penalty_save', penalty_saves, penalty_saves * 5 from _ps where pos = 'GK' and penalty_saves > 0
  ) x;

  -- لاعب المباراة: أعلى تقييم (عند التساوي يأخذها الجميع)
  select max(r.rating) into v_best from public.player_ratings r join _ps on _ps.player_id = r.player_id where r.match_id = p_match;
  if v_best is not null then
    insert into public.points_transactions (player_id, match_id, season_id, kind, quantity, points, created_by)
    select r.player_id, p_match, m.season_id, 'motm', 1, 3, auth.uid()
      from public.player_ratings r join _ps on _ps.player_id = r.player_id
     where r.match_id = p_match and r.rating = v_best;
  end if;

  -- التأهل: نقطة لجميع لاعبي النادي النشطين
  if m.qualified then
    insert into public.points_transactions (player_id, match_id, season_id, kind, quantity, points, created_by)
    select p.id, p_match, m.season_id, 'qualify', 1, 1, auth.uid() from public.players p where p.status = 'active';
  end if;

  update public.player_statistics s set verified = true,
         clean_sheet = (m.their_score = 0 and _ps.pos in ('GK','CB','LB','RB','CDM'))
    from _ps where s.match_id = p_match and s.player_id = _ps.player_id;
  update public.matches set is_approved = true, approved_by = auth.uid(), approved_at = now() where id = p_match;
  perform set_config('app.match_approval', 'off', true);

  perform public.notify_members('تم اعتماد نتيجة المباراة ✅',
    'AVENGERS ' || m.our_score || ' - ' || m.their_score || ' ' || m.opponent || ' — تم تحديث النقاط والترتيب',
    '/match?id=' || p_match);
end $$;
