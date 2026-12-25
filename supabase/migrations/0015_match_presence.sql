-- الحضور الفعلي في المباراة (تسجله الإدارة): حاضر / غايب — منفصل عن تأكيد اللاعب قبل المباراة
create table if not exists public.match_presence (
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  present boolean not null,
  marked_by uuid default auth.uid() references public.users(id) on delete set null,
  marked_at timestamptz not null default now(),
  primary key (match_id, player_id)
);
alter table public.match_presence enable row level security;
drop policy if exists presence_read on public.match_presence;
create policy presence_read on public.match_presence for select to authenticated using (public.is_member());
drop policy if exists presence_write on public.match_presence;
create policy presence_write on public.match_presence for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.match_presence to authenticated;
