-- =====================================================================
-- AVENGERS CLUB — قاعدة البيانات (Supabase / PostgreSQL)
-- شغّل هذا الملف مرة واحدة في Supabase → SQL Editor
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- الأنواع
-- ---------------------------------------------------------------------
do $$ begin
  create type app_role as enum ('super_admin','admin','player');
  create type member_status as enum ('active','suspended');
  create type request_status as enum ('pending','approved','rejected');
  create type match_status as enum ('upcoming','live','completed','cancelled');
  create type stat_source as enum ('manual','ai');
  create type points_kind as enum ('goal','tackle','pass','mvp1','mvp2','mvp3','adjustment');
  create type attendance_status as enum ('confirmed','declined','maybe');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- المستخدمون (مرتبط بـ auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role app_role not null default 'player',
  can_manage_contracts boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.club_settings (
  id int primary key default 1 check (id = 1),
  club_name text not null default 'AVENGERS',
  platform text not null default 'EA SPORTS FC 27 Pro Clubs',
  youtube_channel text,
  ai_analysis_enabled boolean not null default false,
  ai_engine text,                       -- اسم محرك التحليل المجاني إن أضيف لاحقاً
  updated_at timestamptz not null default now()
);
insert into public.club_settings (id) values (1) on conflict do nothing;

create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  starts_on date not null,
  ends_on date,
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists one_current_season on public.seasons (is_current) where is_current;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.users(id) on delete set null,
  name text not null,
  fc_id text not null,
  primary_position text not null,
  secondary_position text,
  avatar_url text,
  bio text,
  shirt_number int check (shirt_number between 1 and 99),
  status member_status not null default 'active',
  joined_at timestamptz not null default now()
);
create unique index if not exists players_fc_id_unique on public.players (lower(fc_id));

create table if not exists public.membership_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 1),
  fc_id text not null check (length(trim(fc_id)) > 1),
  primary_position text not null,
  secondary_position text,
  extra_info text,
  status request_status not null default 'pending',
  reviewed_by uuid references public.users(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);
create unique index if not exists one_pending_request on public.membership_requests (user_id) where status = 'pending';

-- ---------------------------------------------------------------------
-- البطولات والمباريات
-- ---------------------------------------------------------------------
create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  season_id uuid references public.seasons(id) on delete set null,
  name text not null,
  format text,                         -- دوري / خروج مغلوب / مجموعات
  starts_on date,
  ends_on date,
  status text not null default 'upcoming' check (status in ('upcoming','ongoing','finished')),
  result text,                         -- بطل / وصيف / نصف النهائي ...
  is_achievement boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  season_id uuid references public.seasons(id) on delete set null,
  opponent text not null check (length(trim(opponent)) > 0),
  scheduled_at timestamptz not null,
  match_type text not null default 'friendly',   -- ودية / دوري / بطولة / كأس
  our_score int check (our_score >= 0),
  their_score int check (their_score >= 0),
  status match_status not null default 'upcoming',
  youtube_url text,
  video_path text,                     -- ملف فيديو مرفوع (اختياري) في Storage
  report text,
  is_approved boolean not null default false,
  approved_by uuid references public.users(id),
  approved_at timestamptz,
  reminder_sent boolean not null default false,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists matches_time_idx on public.matches (scheduled_at);

create table if not exists public.tournament_matches (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  match_id uuid not null unique references public.matches(id) on delete cascade,
  stage text,                          -- دور المجموعات / ربع النهائي ...
  primary key (tournament_id, match_id)
);

create table if not exists public.tournament_standings (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  team_name text not null,
  played int not null default 0, won int not null default 0, drawn int not null default 0, lost int not null default 0,
  goals_for int not null default 0, goals_against int not null default 0,
  points int not null default 0,
  unique (tournament_id, team_name)
);

create table if not exists public.match_players (
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  position text,
  is_starter boolean not null default true,
  primary key (match_id, player_id)
);

create table if not exists public.player_statistics (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  goals int not null default 0 check (goals >= 0),
  assists int not null default 0 check (assists >= 0),
  passes_completed int check (passes_completed >= 0),   -- null = غير متاح
  tackles_won int check (tackles_won >= 0),             -- null = غير متاح
  saves int check (saves >= 0),
  clean_sheet boolean not null default false,
  match_rank int check (match_rank in (1,2,3)),         -- أفضل 1/2/3 في المباراة
  source stat_source not null default 'manual',
  verified boolean not null default false,              -- راجعته الإدارة
  notes text,
  updated_at timestamptz not null default now(),
  unique (match_id, player_id)
);
create unique index if not exists one_rank_per_match on public.player_statistics (match_id, match_rank) where match_rank is not null;

create table if not exists public.player_ratings (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  rating numeric(3,1) not null check (rating between 1 and 10),
  strengths text[] not null default '{}',   -- تمرير، دفاع، تمركز ...
  comment text,
  rated_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  unique (match_id, player_id)
);

create table if not exists public.points_transactions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  match_id uuid references public.matches(id) on delete cascade,
  season_id uuid references public.seasons(id) on delete set null,
  kind points_kind not null,
  quantity int not null default 1,
  points int not null,
  reason text,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  check (kind <> 'adjustment' or (reason is not null and length(trim(reason)) > 2)),
  check (kind = 'adjustment' or match_id is not null)
);
-- يمنع احتساب نفس النوع مرتين لنفس اللاعب في نفس المباراة
create unique index if not exists points_no_duplicates on public.points_transactions (match_id, player_id, kind) where kind <> 'adjustment';

-- ---------------------------------------------------------------------
-- تحليل الفيديو (اختياري)
-- ---------------------------------------------------------------------
create table if not exists public.analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  engine text not null,
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  result jsonb,                         -- مسودة فقط؛ لا تُعتمد إلا بمراجعة الإدارة
  error text,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- الجوائز وقاعة الإنجازات
-- ---------------------------------------------------------------------
create table if not exists public.awards (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  category text not null check (category in ('best_player','top_scorer','best_playmaker','best_defender','best_goalkeeper','most_improved','most_appearances')),
  player_id uuid not null references public.players(id) on delete cascade,
  stats_snapshot jsonb,
  note text,
  is_approved boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (season_id, category)
);

create table if not exists public.hall_of_fame (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('champion','legend','achievement','record')),
  title text not null,
  description text,
  season_id uuid references public.seasons(id) on delete set null,
  player_id uuid references public.players(id) on delete set null,
  happened_on date,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- التشكيلات والحضور
-- ---------------------------------------------------------------------
create table if not exists public.lineups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  formation text not null,
  match_id uuid references public.matches(id) on delete set null,
  slots jsonb not null default '[]',   -- [{slot,label,x,y,player_id}]
  substitutes uuid[] not null default '{}',
  is_default boolean not null default false,
  created_by uuid references public.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.trainings (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'تدريب',
  scheduled_at timestamptz not null,
  notes text,
  reminder_sent boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  match_id uuid references public.matches(id) on delete cascade,
  training_id uuid references public.trainings(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  status attendance_status not null,
  updated_at timestamptz not null default now(),
  check ((match_id is null) <> (training_id is null))
);
create unique index if not exists attendance_match_u on public.attendance (match_id, player_id) where match_id is not null;
create unique index if not exists attendance_training_u on public.attendance (training_id, player_id) where training_id is not null;

-- ---------------------------------------------------------------------
-- العقود والمستحقات (إدارة مخوّلة فقط)
-- ---------------------------------------------------------------------
create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  total_value numeric(12,2) not null default 0 check (total_value >= 0),
  currency text not null default 'SAR',
  notes text,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null default current_date,
  note text,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- الإشعارات وسجل العمليات
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  table_name text,
  row_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
