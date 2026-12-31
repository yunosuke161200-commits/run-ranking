-- 走る画面のボス戦：結果をサーバーに保存し、倒したら報酬を渡す。
--
-- 流れ：走り始め → start_boss_run（今日の回数を確かめ、挑戦を作る）
--       走り終わり → finish_boss_run（スマホが記録した位置の点列をサーバーで数え直し、ダメージと報酬を決める）
-- ダメージ・報酬はすべてサーバーが決める（アプリが送るのは位置の点列だけ）。
-- 管理者の「動かずに試す」は is_test = true で別に記録し、回数にも報酬にも数えない。
--
-- 数字はまだ仮：報酬（コイン・経験値・素材・真髄の出る確率）は boss_run_bosses の列を書き換えれば変えられる。
-- 古い「ご当地ボス」の仕組み（boss_challenges など）には触れない。

-- ========== ボスのマスター ==========
create table if not exists public.boss_run_bosses (
  id text primary key,
  name text not null,
  stars integer not null check (stars between 1 and 5),
  hp integer not null check (hp > 0),
  coins integer not null default 0,
  xp integer not null default 0,
  materials jsonb not null default '{}'::jsonb,   -- 倒すと必ず出る素材 {"shell": 3, ...}
  legend_item text,                                -- ごくまれに出る真髄
  legend_rate numeric not null default 0.05 check (legend_rate between 0 and 1)
);
alter table public.boss_run_bosses enable row level security;
revoke all on public.boss_run_bosses from anon;
revoke insert, update, delete on public.boss_run_bosses from authenticated;
grant select on public.boss_run_bosses to authenticated;
create policy boss_run_bosses_select on public.boss_run_bosses for select to authenticated using (true);

-- ミズハム：小型・ふつう（HP100＝10km分）。数字は仮
insert into public.boss_run_bosses (id, name, stars, hp, coins, xp, materials, legend_item, legend_rate)
values ('mizuham', 'ミズハム', 3, 100, 50, 120,
        '{"shell": 3, "ma": 5, "kou": 2, "shou": 1}'::jsonb, 'shin_mizuham', 0.05)
on conflict (id) do nothing;

-- ========== 挑戦の記録 ==========
create table if not exists public.boss_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  boss_id text not null references public.boss_run_bosses(id),
  is_test boolean not null default false,
  status text not null default 'active' check (status in ('active', 'defeated', 'ended', 'abandoned')),
  hp integer not null,
  local_date date not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  distance_m numeric,
  duration_s integer,
  damage numeric,
  point_count integer,
  reward jsonb
);
create index if not exists boss_runs_user_day on public.boss_runs (user_id, local_date, boss_id)
  where status = 'defeated' and not is_test;
create index if not exists boss_runs_user_started on public.boss_runs (user_id, started_at desc);
alter table public.boss_runs enable row level security;
revoke all on public.boss_runs from anon;
revoke insert, update, delete on public.boss_runs from authenticated;
grant select on public.boss_runs to authenticated;
create policy boss_runs_select on public.boss_runs for select to authenticated using (user_id = auth.uid());

-- ========== 持っている素材 ==========
create table if not exists public.user_materials (
  user_id uuid not null references auth.users(id) on delete cascade,
  material text not null,
  qty integer not null default 0 check (qty >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, material)
);
alter table public.user_materials enable row level security;
revoke all on public.user_materials from anon;
revoke insert, update, delete on public.user_materials from authenticated;
grant select on public.user_materials to authenticated;
create policy user_materials_select on public.user_materials for select to authenticated using (user_id = auth.uid());

-- ========== 計算 ==========
-- 1kmあたりの基本ダメージ。アプリの src/features/play/damage.ts の BASE_DAMAGE_PER_KM と同じ値にする
-- （走りながらの表示はアプリ、確定はこちら。レベル・装備・型の上乗せが入るときは両方を直す）
create or replace function public.boss_run_damage(distance_m double precision) returns double precision
language sql immutable set search_path = '' as $$
  select (greatest(distance_m, 0) / 1000) * 10
$$;

create or replace function public.boss_run_haversine_m(lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision) returns double precision
language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(sqrt(least(1.0,
    sin(radians(lat2 - lat1) / 2) ^ 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2)))
$$;

-- 位置の点列 [[緯度, 経度, 時刻(ミリ秒), 精度(m)], ...] から距離（m）を出す。
-- アプリの src/features/run/tracker.pure.ts の distanceM と同じ数え方：
-- 精度50mより悪い点は捨てる／時速40km（秒速11m）を超える飛びは数えない（飛んだ点は基準にしない）。
-- それに加えて、挑戦を始める5分前より前・いまより5分先の時刻の点は捨てる（古い記録の使い回し防止）。
create or replace function public.boss_run_track_distance(p_points jsonb, p_from timestamptz, p_to timestamptz)
returns double precision
language plpgsql immutable set search_path = '' as $$
declare
  total double precision := 0; e jsonb;
  lat double precision; lng double precision; t double precision; acc double precision;
  plat double precision; plng double precision; pt double precision; has_prev boolean := false;
  d double precision; dt double precision;
  t_min double precision := extract(epoch from p_from) * 1000 - 300000;
  t_max double precision := extract(epoch from p_to) * 1000 + 300000;
begin
  if p_points is null or jsonb_typeof(p_points) <> 'array' then return 0; end if;
  if jsonb_array_length(p_points) > 50000 then raise exception 'too_many_points'; end if;
  for e in select value from jsonb_array_elements(p_points) loop
    if jsonb_typeof(e) <> 'array' or jsonb_array_length(e) < 3 then continue; end if;
    lat := (e ->> 0)::double precision;
    lng := (e ->> 1)::double precision;
    t := (e ->> 2)::double precision;
    acc := (e ->> 3)::double precision;      -- なければ null
    if lat is null or lng is null or t is null then continue; end if;
    if lat not between -90 and 90 or lng not between -180 and 180 then continue; end if;
    if t < t_min or t > t_max then continue; end if;
    if acc is not null and acc > 50 then continue; end if;
    if has_prev then
      d := public.boss_run_haversine_m(plat, plng, lat, lng);
      dt := (t - pt) / 1000;
      if dt > 0 and d / dt <= 11 then
        total := total + d;
      elsif dt > 0 then
        continue;   -- 飛んだ点は基準にしない
      end if;
    end if;
    plat := lat; plng := lng; pt := t; has_prev := true;
  end loop;
  return total;
end $$;

-- ========== 挑戦を始める ==========
-- p_resume：アプリを閉じて開き直したとき、続きの挑戦のID。まだ続いていればそれを返す
create or replace function public.start_boss_run(p_boss text default 'mizuham', p_test boolean default false,
  p_resume uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  b public.boss_run_bosses; r public.boss_runs; today date := public.jst_today(); used integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into b from public.boss_run_bosses where id = p_boss;
  if b.id is null then raise exception 'boss_not_found'; end if;
  if p_test and not public.is_app_admin() then raise exception 'not_admin'; end if;
  perform pg_advisory_xact_lock(hashtext('boss_run:' || uid::text));

  if p_resume is not null then
    select * into r from public.boss_runs
     where id = p_resume and user_id = uid and status = 'active' and boss_id = b.id
       and is_test = p_test and started_at > now() - interval '12 hours';
    if r.id is not null then
      return jsonb_build_object('id', r.id, 'test', r.is_test, 'started_at', r.started_at,
        'boss', jsonb_build_object('id', b.id, 'name', b.name, 'stars', b.stars, 'hp', r.hp));
    end if;
  end if;

  -- 前の続きにならなかった挑戦は終わったことにする
  update public.boss_runs set status = 'abandoned', finished_at = now()
   where user_id = uid and status = 'active';

  if not p_test then
    used := (select count(*) from public.boss_runs
              where user_id = uid and boss_id = b.id and local_date = today and status = 'defeated' and not is_test);
    if used >= public.boss_daily_limit(uid) then raise exception 'daily_limit'; end if;
  end if;

  insert into public.boss_runs (user_id, boss_id, is_test, hp, local_date)
  values (uid, b.id, p_test, b.hp, today) returning * into r;
  return jsonb_build_object('id', r.id, 'test', r.is_test, 'started_at', r.started_at,
    'boss', jsonb_build_object('id', b.id, 'name', b.name, 'stars', b.stars, 'hp', r.hp));
end $$;
revoke all on function public.start_boss_run(text, boolean, uuid) from public, anon;
grant execute on function public.start_boss_run(text, boolean, uuid) to authenticated;

-- ========== 走り終わり：結果を決めて保存し、倒していれば報酬を渡す ==========
-- p_points：位置の点列。p_duration_s：一時停止を除いた走った秒数。
-- p_test_distance_m：管理者の確認用の走りだけ、アプリが数えた距離をそのまま使う
-- 同じ挑戦をもう一度送られたら、保存済みの結果を返す（報酬は二重に出ない）
create or replace function public.finish_boss_run(p_id uuid, p_points jsonb default null,
  p_duration_s integer default null, p_test_distance_m double precision default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.boss_runs; b public.boss_run_bosses;
  dist double precision; dmg double precision; defeated boolean; dur integer; n_points integer;
  rew jsonb := null; items jsonb := '[]'::jsonb; legend boolean := false; granted boolean := false; k text; q integer;
  prof public.profiles; exp_info jsonb := null; used integer; status_to text;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  perform pg_advisory_xact_lock(hashtext('boss_run:' || uid::text));
  select * into r from public.boss_runs where id = p_id and user_id = uid for update;
  if r.id is null then raise exception 'run_not_found'; end if;
  select * into b from public.boss_run_bosses where id = r.boss_id;

  if r.status in ('defeated', 'ended') then
    return jsonb_build_object('id', r.id, 'status', r.status, 'test', r.is_test, 'hp', r.hp, 'damage', r.damage,
      'distance_m', r.distance_m, 'duration_s', r.duration_s, 'reward', r.reward);
  end if;
  if r.status <> 'active' then raise exception 'run_not_active'; end if;

  n_points := case when jsonb_typeof(p_points) = 'array' then jsonb_array_length(p_points) else 0 end;
  if r.is_test then
    dist := least(greatest(coalesce(p_test_distance_m, 0), 0), 200000);
  else
    dist := public.boss_run_track_distance(p_points, r.started_at, now());
  end if;
  dmg := public.boss_run_damage(dist);
  defeated := dmg >= r.hp;
  dur := least(greatest(coalesce(p_duration_s, 0), 0), (extract(epoch from now() - r.started_at) + 300)::integer);
  status_to := case when defeated then 'defeated' else 'ended' end;

  if defeated then
    -- 材料：決まった素材は必ず、真髄はごくまれに（どのボスも同じ低い確率）
    for k, q in select key, value::integer from jsonb_each_text(b.materials) loop
      items := items || jsonb_build_array(jsonb_build_object('key', k, 'n', q));
    end loop;
    legend := b.legend_item is not null and random() < b.legend_rate;
    if legend then items := items || jsonb_build_array(jsonb_build_object('key', b.legend_item, 'n', 1)); end if;

    if not r.is_test then
      -- 今日すでに上限まで倒していたら、記録だけ残して報酬は出さない（同時に2つ終えたとき用）
      used := (select count(*) from public.boss_runs
                where user_id = uid and boss_id = b.id and local_date = r.local_date
                  and status = 'defeated' and not is_test and id <> r.id);
      granted := used < public.boss_daily_limit(uid);
      if granted then
        perform public.grant_points(uid, b.coins, 'boss_run', r.id::text);
        perform public.grant_xp(uid, b.xp, 'boss_run', r.id::text, r.local_date);
        for k, q in select (e ->> 'key'), (e ->> 'n')::integer from jsonb_array_elements(items) e loop
          insert into public.user_materials (user_id, material, qty) values (uid, k, q)
          on conflict (user_id, material) do update set qty = public.user_materials.qty + excluded.qty, updated_at = now();
        end loop;
        select * into prof from public.profiles where id = uid;
        exp_info := jsonb_build_object('level', prof.level, 'xp', prof.xp, 'need', public.xp_needed(prof.level));
      end if;
    end if;
    rew := jsonb_build_object('coins', b.coins, 'xp', b.xp, 'items', items, 'legend', legend,
                              'granted', granted, 'exp', exp_info);
  end if;

  update public.boss_runs
     set status = status_to, finished_at = now(), distance_m = round(dist::numeric, 1), duration_s = dur,
         damage = round(dmg::numeric, 1), point_count = n_points, reward = rew
   where id = r.id;

  return jsonb_build_object('id', r.id, 'status', status_to, 'test', r.is_test, 'hp', r.hp,
    'damage', round(dmg::numeric, 1), 'distance_m', round(dist::numeric, 1), 'duration_s', dur, 'reward', rew);
end $$;
revoke all on function public.finish_boss_run(uuid, jsonb, integer, double precision) from public, anon;
grant execute on function public.finish_boss_run(uuid, jsonb, integer, double precision) to authenticated;

-- 内部の計算は、アプリから直接は呼ばせない
revoke all on function public.boss_run_damage(double precision) from public, anon, authenticated;
revoke all on function public.boss_run_haversine_m(double precision, double precision, double precision, double precision)
  from public, anon, authenticated;
revoke all on function public.boss_run_track_distance(jsonb, timestamptz, timestamptz) from public, anon, authenticated;
