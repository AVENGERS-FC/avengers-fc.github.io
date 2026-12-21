-- المتبقي يدوي اختياري: إذا كتبته الإدارة يُعتمد، وإذا فاضي يُحسب (القيمة - المدفوع)
alter table public.contracts add column if not exists remaining_override numeric(12,2) check (remaining_override >= 0);
drop view if exists public.v_contract_balances;
create view public.v_contract_balances with (security_invoker = true) as
select c.*, p.name as player_name,
       coalesce((select sum(amount) from public.payments x where x.contract_id = c.id),0) as paid,
       coalesce(c.remaining_override, c.total_value - coalesce((select sum(amount) from public.payments x where x.contract_id = c.id),0)) as remaining,
       (c.ends_on - current_date) as days_left
from public.contracts c join public.players p on p.id = c.player_id;
grant select on public.v_contract_balances to authenticated;
