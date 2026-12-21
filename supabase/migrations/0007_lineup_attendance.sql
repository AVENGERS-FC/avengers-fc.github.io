-- 0007: إشعار اللاعبين عند اختيارهم في تشكيلة مباراة ليؤكدوا حضورهم أو غيابهم
create or replace function public.lineup_player_ids(p_slots jsonb, p_subs uuid[]) returns uuid[]
language sql immutable as $$
  select coalesce(array_agg(distinct x), '{}') from (
    select (s->>'player_id')::uuid x from jsonb_array_elements(coalesce(p_slots,'[]')) s where coalesce(s->>'player_id','') <> ''
    union select unnest(coalesce(p_subs,'{}'))) t;
$$;

create or replace function public.lineup_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old uuid[] := '{}'; v_opp text; r record;
begin
  if new.match_id is null then return new; end if;
  if tg_op = 'UPDATE' and old.match_id is not distinct from new.match_id then
    v_old := public.lineup_player_ids(old.slots, old.substitutes);
  end if;
  select opponent into v_opp from public.matches where id = new.match_id and status in ('upcoming','live');
  if not found then return new; end if;
  for r in
    select p.user_id, exists (select 1 from jsonb_array_elements(new.slots) s where s->>'player_id' = p.id::text) as starter
      from public.players p
     where p.id = any(public.lineup_player_ids(new.slots, new.substitutes))
       and not (p.id = any(v_old)) and p.user_id is not null
  loop
    perform public.notify_user(r.user_id, 'تم اختيارك في تشكيلة المباراة ⚽',
      'ضد ' || coalesce(v_opp, '') || ' — ' || case when r.starter then 'أساسي' else 'احتياط' end || '. ادخل وأكّد حضورك أو غيابك',
      '/lineup/?id=' || new.id);
  end loop;
  return new;
end $$;

drop trigger if exists lineups_notify on public.lineups;
create trigger lineups_notify after insert or update of slots, substitutes, match_id on public.lineups
  for each row execute function public.lineup_notify();
