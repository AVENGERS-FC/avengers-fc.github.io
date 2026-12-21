-- إيقاف العقد مؤقتاً (أسابيع الإجازة) واستكماله: الأيام الموقوفة تنضاف لنهاية العقد
alter table public.contracts add column if not exists paused_at date;
alter table public.contracts add column if not exists paused_days integer not null default 0;

create or replace function public.pause_contract(cid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_contracts() then raise exception 'غير مصرح'; end if;
  update public.contracts set paused_at = current_date where id = cid and paused_at is null;
end $$;

create or replace function public.resume_contract(cid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_contracts() then raise exception 'غير مصرح'; end if;
  update public.contracts
     set ends_on = ends_on + (current_date - paused_at),
         paused_days = paused_days + (current_date - paused_at),
         paused_at = null
   where id = cid and paused_at is not null;
end $$;

revoke all on function public.pause_contract(uuid) from public, anon;
revoke all on function public.resume_contract(uuid) from public, anon;
grant execute on function public.pause_contract(uuid) to authenticated;
grant execute on function public.resume_contract(uuid) to authenticated;

-- الأيام المتبقية تتجمد وقت الإيقاف
drop view if exists public.v_contract_balances;
create view public.v_contract_balances with (security_invoker = true) as
select c.*, p.name as player_name,
       coalesce((select sum(amount) from public.payments x where x.contract_id = c.id),0) as paid,
       coalesce(c.remaining_override, c.total_value - coalesce((select sum(amount) from public.payments x where x.contract_id = c.id),0)) as remaining,
       (c.ends_on - coalesce(c.paused_at, current_date)) as days_left
from public.contracts c join public.players p on p.id = c.player_id;
grant select on public.v_contract_balances to authenticated;

drop function if exists public.my_contracts();
create function public.my_contracts()
returns table (id uuid, starts_on date, ends_on date, total_value numeric, currency text, paid numeric, remaining numeric, days_left integer, paused_at date, paused_days integer)
language sql stable security definer set search_path = public as $$
  select b.id, b.starts_on, b.ends_on, b.total_value, b.currency, b.paid, b.remaining, b.days_left, b.paused_at, b.paused_days
  from (
    select c.*, coalesce((select sum(amount) from public.payments x where x.contract_id = c.id), 0) as paid,
           coalesce(c.remaining_override, c.total_value - coalesce((select sum(amount) from public.payments x where x.contract_id = c.id), 0)) as remaining,
           (c.ends_on - coalesce(c.paused_at, current_date)) as days_left
    from public.contracts c
  ) b
  where b.player_id = public.my_player_id() and public.my_player_id() is not null
  order by b.ends_on desc
$$;
revoke all on function public.my_contracts() from public, anon;
grant execute on function public.my_contracts() to authenticated;
