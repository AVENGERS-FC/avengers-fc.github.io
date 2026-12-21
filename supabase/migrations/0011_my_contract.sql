-- اللاعب يشوف عقده هو فقط (للقراءة) — بدون ملاحظات الإدارة، ولا يشوف عقود غيره.
-- جداول العقود تبقى محمية بالكامل (الإدارة المخوّلة فقط)؛ هذي الدوال ترجع صفوف اللاعب نفسه فقط.
create or replace function public.my_contracts()
returns table (id uuid, starts_on date, ends_on date, total_value numeric, currency text, paid numeric, remaining numeric, days_left integer)
language sql stable security definer set search_path = public as $$
  select b.id, b.starts_on, b.ends_on, b.total_value, b.currency, b.paid, b.remaining, b.days_left
  from (
    select c.*, coalesce((select sum(amount) from public.payments x where x.contract_id = c.id), 0) as paid,
           coalesce(c.remaining_override, c.total_value - coalesce((select sum(amount) from public.payments x where x.contract_id = c.id), 0)) as remaining,
           (c.ends_on - current_date) as days_left
    from public.contracts c
  ) b
  where b.player_id = public.my_player_id() and public.my_player_id() is not null
  order by b.ends_on desc
$$;

create or replace function public.my_payments()
returns table (contract_id uuid, amount numeric, paid_on date)
language sql stable security definer set search_path = public as $$
  select p.contract_id, p.amount, p.paid_on
  from public.payments p join public.contracts c on c.id = p.contract_id
  where c.player_id = public.my_player_id() and public.my_player_id() is not null
  order by p.paid_on desc
$$;

revoke all on function public.my_contracts() from public, anon;
revoke all on function public.my_payments() from public, anon;
grant execute on function public.my_contracts() to authenticated;
grant execute on function public.my_payments() to authenticated;
