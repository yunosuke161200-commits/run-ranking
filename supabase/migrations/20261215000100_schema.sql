-- ランニングランキングアプリ：テーブル（基本設計書 3章の28テーブル）
-- 日付はすべて日本時間。距離はm、時間は秒で持つ。

create extension if not exists postgis with schema extensions;

-- ========== 利用者 ==========
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default 'ランナー' check (char_length(nickname) between 1 and 20),
  avatar_url text,
  avatar_color smallint not null default 0 check (avatar_color between 0 and 7),
  is_private boolean not null default false,
  home_mask_m integer not null default 500 check (home_mask_m between 300 and 3000),
  resting_hr smallint,
  level integer not null default 1,
  xp integer not null default 0,
  points integer not null default 0,
  equipped_frame uuid,
  equipped_color uuid,
  equipped_title uuid,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.push_tokens (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios','android')),
  created_at timestamptz not null default now()
);

create table public.data_sources (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('healthkit','health_connect','coros')),
  coros_token_enc bytea,            -- サーバーだけが読む（列の権限で隠す）
  coros_refresh_enc bytea,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, kind)
);

-- ========== つながり ==========
create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'accepted' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index on public.follows (followee_id, status);

create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index on public.blocks (blocked_id);

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  area text,
  description text check (char_length(description) <= 300),
  icon_url text,
  invite_code text not null unique default substr(replace(gen_random_uuid()::text,'-',''),1,8),
  max_members integer not null default 100 check (max_members between 2 and 100),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.league_members (
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  in_ranking boolean not null default true,
  invited_by uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index on public.league_members (user_id);

-- ========== 記録 ==========
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null check (source in ('healthkit','health_connect','coros')),
  source_id text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  local_date date not null,                       -- 走り始めた日（日本時間）
  duration_s integer not null check (duration_s >= 0),
  distance_m numeric(9,1) not null check (distance_m >= 0),
  elevation_gain_m numeric(7,1) not null default 0,
  avg_cadence smallint,
  avg_hr smallint,
  steps integer,
  is_manual boolean not null default false,
  check_kind text not null default 'full' check (check_kind in ('full','simple')),
  status text not null default 'accepted' check (status in ('accepted','pending','excluded')),
  status_reason text,
  xp_awarded integer not null default 0,
  created_at timestamptz not null default now(),
  unique (source, source_id),
  check (ended_at >= started_at)
);
create index on public.activities (user_id, local_date desc);
create index on public.activities (status) where status = 'pending';

create table public.activity_routes (
  activity_id uuid primary key references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  raw_route extensions.geography(LineString,4326),     -- 本人とサーバーだけ
  public_route extensions.geography(Geometry,4326),    -- 自宅周辺を切り取ったもの（途切れることがある）
  expires_at timestamptz not null default now() + interval '90 days'
);
create index on public.activity_routes (expires_at);

create table public.daily_totals (
  user_id uuid not null references public.profiles(id) on delete cascade,
  local_date date not null,
  distance_m numeric(10,1) not null default 0,
  elevation_m numeric(8,1) not null default 0,
  run_count smallint not null default 0,
  has_simple boolean not null default false,
  last_end_at timestamptz,
  primary key (user_id, local_date)
);
create index on public.daily_totals (local_date);

-- ========== ランキング ==========
create table public.period_results (
  id bigint generated always as identity primary key,
  scope text not null check (scope in ('league','following')),
  league_id uuid references public.leagues(id) on delete cascade,
  owner_id uuid references public.profiles(id) on delete cascade, -- フォロー中の順位はその人ごと
  period text not null check (period in ('day','week','month','year')),
  period_start date not null,
  metric text not null check (metric in ('distance','elevation','count')),
  user_id uuid not null references public.profiles(id) on delete cascade,
  rank integer not null,
  value numeric not null,
  finalized_at timestamptz not null default now()
);
create unique index period_results_uniq on public.period_results
  (scope, coalesce(league_id,'00000000-0000-0000-0000-000000000000'::uuid),
   coalesce(owner_id,'00000000-0000-0000-0000-000000000000'::uuid), period, period_start, metric, user_id);
create index on public.period_results (user_id, rank) where rank <= 3;

-- ========== 区間 ==========
create table public.segments (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  name text not null,
  start_point extensions.geography(Point,4326) not null,
  end_point extensions.geography(Point,4326) not null,
  path extensions.geography(LineString,4326),
  distance_m numeric(8,1) not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.segment_efforts (
  id bigint generated always as identity primary key,
  segment_id uuid not null references public.segments(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  elapsed_s integer not null check (elapsed_s > 0),
  started_at timestamptz not null,
  unique (segment_id, activity_id)
);
create index on public.segment_efforts (segment_id, elapsed_s);

-- ========== チーム戦 ==========
create table public.team_battles (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  name text not null,
  metric text not null default 'sum' check (metric in ('sum','avg')),
  starts_on date not null,
  ends_on date not null,
  win_points integer not null default 150,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create table public.battle_teams (
  id uuid primary key default gen_random_uuid(),
  battle_id uuid not null references public.team_battles(id) on delete cascade,
  name text not null,
  color text not null default '#0B7F73'
);

create table public.battle_members (
  team_id uuid not null references public.battle_teams(id) on delete cascade,
  battle_id uuid not null references public.team_battles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (battle_id, user_id)
);

-- ========== 交流 ==========
create table public.league_goals (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  title text not null,
  metric text not null check (metric in ('distance','elevation','count')),
  target numeric not null check (target > 0),
  starts_on date not null,
  ends_on date not null,
  reward_points integer not null default 200,
  badge_cosmetic_id uuid,
  achieved_at timestamptz
);

create table public.checkpoints (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  name text not null,
  location extensions.geography(Point,4326) not null,
  radius_m integer not null default 30,
  starts_on date not null,
  ends_on date not null,
  bonus_points integer not null default 50
);

create table public.checkpoint_visits (
  checkpoint_id uuid not null references public.checkpoints(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  visited_at timestamptz not null,
  primary key (checkpoint_id, user_id)   -- 同じスポットは期間中1回
);

create table public.cheers (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  comment text check (char_length(comment) <= 60),
  created_at timestamptz not null default now()
);
create unique index cheers_one_like on public.cheers (activity_id, user_id) where comment is null;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('activity','cheer','profile')),
  target_id uuid not null,
  league_id uuid references public.leagues(id) on delete cascade,
  reason text not null,
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

-- ========== ゲーム ==========
create table public.missions (
  id uuid primary key default gen_random_uuid(),
  cadence text not null check (cadence in ('daily','weekly','monthly')),
  code text not null unique,
  title text not null,
  rule jsonb not null,
  xp integer not null,
  points integer not null
);

create table public.user_missions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  period_start date not null,
  target numeric not null,
  progress numeric not null default 0,
  completed_at timestamptz,
  unique (user_id, mission_id, period_start)
);

create table public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null,
  reason text not null,
  ref_id text,
  local_date date not null,
  created_at timestamptz not null default now()
);
create index on public.xp_events (user_id, local_date);

create table public.point_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null,
  reason text not null,
  ref_id text,
  created_at timestamptz not null default now()
);
create index on public.point_events (user_id);

create table public.cosmetics (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('frame','color','title')),
  code text not null unique,
  name text not null,
  price_points integer,            -- 称号はnull（条件で手に入る）
  unlock_rule jsonb,
  style jsonb not null default '{}'
);

create table public.user_cosmetics (
  user_id uuid not null references public.profiles(id) on delete cascade,
  cosmetic_id uuid not null references public.cosmetics(id) on delete cascade,
  acquired_at timestamptz not null default now(),
  primary key (user_id, cosmetic_id)
);

alter table public.profiles
  add foreign key (equipped_frame) references public.cosmetics(id) on delete set null,
  add foreign key (equipped_color) references public.cosmetics(id) on delete set null,
  add foreign key (equipped_title) references public.cosmetics(id) on delete set null;

-- ========== その他 ==========
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  actor_id uuid references public.profiles(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
