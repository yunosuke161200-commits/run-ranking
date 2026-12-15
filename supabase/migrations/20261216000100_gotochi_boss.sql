-- ご当地ボス（都内10か所の試し公開版）
-- 企画書「ご当地ランスポット ボス戦 企画案」の数字をそのまま使う。画面側の見込み計算は src/features/boss/engine.ts（同じ式）。
--
-- 流れ：アプリで挑戦開始（start_boss_challenge：場所と回数を確認）
--   → 時計やスマホで走る（記録はいつもどおりヘルスケア等から取り込まれる）
--   → 取り込みのあとに resolve_my_boss_challenges() が、開始から6時間以内に始まった記録を挑戦に結びつけてダメージを計算する

-- ========== マスター ==========
create table public.bosses (
  id text primary key,
  spot_name text not null,
  name text not null,
  blurb text not null default '',
  course_kind text not null check (course_kind in ('loop','oneway')),
  lap_m integer not null check (lap_m > 0),               -- 周回は1周、片道は区間の長さ
  course extensions.geography(LineString,4326) not null,  -- 仮の線（周回は中心から1周の長さの円）。正式な線は地図で引き直す
  start_point extensions.geography(Point,4326) not null,
  end_point extensions.geography(Point,4326),             -- 片道だけ
  near_m integer not null default 2000,                   -- 周回コースから何m以内なら挑戦を始められるか
  oneway_limit_s integer,                                 -- 片道の制限時間
  season_from text check (season_from ~ '^\d\d-\d\d$'),   -- 'MM-DD'（日本時間）。この間はHP1.2倍
  season_to text check (season_to ~ '^\d\d-\d\d$'),
  intro boolean not null default false,
  sort smallint not null default 0,
  is_active boolean not null default true
);

create table public.boss_items (
  id text primary key,
  boss_id text not null references public.bosses(id) on delete cascade,
  name text not null,
  slot text not null check (slot in ('head','tops','hands','pants','shoes','pet')),
  rarity text not null check (rarity in ('rare','epic')),
  cond jsonb not null default '{"kind":"any"}'            -- 効く条件（boss_item_condition_met）
);

-- ========== 記録 ==========
create table public.boss_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  boss_id text not null references public.bosses(id),
  mode text not null check (mode in ('solo','team','remote')),
  strength text check (strength in ('yururi','futsuu','honki')),   -- ソロだけ
  league_id uuid references public.leagues(id) on delete set null, -- チーム・近所からの参加だけ
  local_date date not null,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '6 hours',
  status text not null default 'active'
    check (status in ('active','defeated','failed','done','expired','cancelled')),
  hp integer,                         -- ソロのHP（開始時点）
  activity_id uuid references public.activities(id) on delete set null,
  distance_m numeric(9,1),
  on_course_m numeric(9,1),
  damage numeric(8,1),
  breakdown jsonb,
  reward jsonb,                       -- {item_id, stars, shard, medal}
  resolved_at timestamptz,
  check ((mode = 'solo') = (strength is not null)),
  check ((mode = 'solo') = (league_id is null))
);
create unique index boss_challenges_one_active on public.boss_challenges (user_id) where status = 'active';
create index on public.boss_challenges (user_id, local_date);
create index on public.boss_challenges (league_id, boss_id, local_date) where league_id is not null;

-- チームのボス（月曜〜日曜の累計。週が変わると新しい行＝HPが戻る）
create table public.boss_raids (
  league_id uuid not null references public.leagues(id) on delete cascade,
  boss_id text not null references public.bosses(id),
  week_start date not null,
  damage numeric(9,1) not null default 0,
  defeated_at timestamptz,
  primary key (league_id, boss_id, week_start)
);

create table public.user_boss_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  boss_id text not null references public.bosses(id),
  defeats integer not null default 0,            -- ★の出やすさに使う（ソロでもチームでも数える）
  solo_honki_defeats integer not null default 0,
  first_solo_honki_at timestamptz,               -- ソロ討伐メダル
  primary key (user_id, boss_id)
);

create table public.user_boss_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null references public.boss_items(id),
  stars smallint not null check (stars between 1 and 5),
  shards smallint not null default 0 check (shards >= 0),  -- 同じアイテムがかぶった分。5つで★+1
  acquired_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- 地図のかけら（週ごとに、小ボス撃破で1・3日以上走って1）
create table public.map_pieces (
  user_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null,
  kind text not null check (kind in ('small_boss','run_days')),
  created_at timestamptz not null default now(),
  primary key (user_id, week_start, kind)
);
-- 5つ使って分かった弱点（次の1回の挑戦で使い切る）
create table public.map_piece_uses (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  boss_id text not null references public.bosses(id),
  used_at timestamptz not null default now(),
  consumed_by uuid references public.boss_challenges(id) on delete set null
);
create unique index map_piece_uses_one_pending on public.map_piece_uses (user_id) where consumed_by is null;

-- ========== 権限 ==========
do $$
declare t text;
begin
  foreach t in array array['bosses','boss_items','boss_challenges','boss_raids','user_boss_progress',
    'user_boss_items','map_pieces','map_piece_uses']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
-- 書き込みはすべて下の関数から。読むのは本人の分と、マスター、自分のチームのボス
create policy bosses_select on public.bosses for select to authenticated using (true);
create policy boss_items_select on public.boss_items for select to authenticated using (true);
create policy boss_challenges_select on public.boss_challenges for select to authenticated using (user_id = auth.uid());
create policy boss_raids_select on public.boss_raids for select to authenticated using (public.is_league_member(league_id));
create policy user_boss_progress_select on public.user_boss_progress for select to authenticated using (user_id = auth.uid());
create policy user_boss_items_select on public.user_boss_items for select to authenticated using (user_id = auth.uid());
create policy map_pieces_select on public.map_pieces for select to authenticated using (user_id = auth.uid());
create policy map_piece_uses_select on public.map_piece_uses for select to authenticated using (user_id = auth.uid());
grant select on public.bosses, public.boss_items, public.boss_challenges, public.boss_raids, public.user_boss_progress,
  public.user_boss_items, public.map_pieces, public.map_piece_uses to authenticated;

-- ========== 計算（engine.ts と同じ式） ==========
create or replace function public.boss_in_season(b public.bosses, d date) returns boolean
language sql immutable set search_path = '' as $$
  select b.season_from is not null and case
    when b.season_from <= b.season_to then to_char(d, 'MM-DD') between b.season_from and b.season_to
    else to_char(d, 'MM-DD') >= b.season_from or to_char(d, 'MM-DD') <= b.season_to end
$$;

create or replace function public.boss_solo_hp(strength text) returns integer
language sql immutable set search_path = '' as $$
  select case strength when 'yururi' then 30 when 'futsuu' then 80 when 'honki' then 150 end
$$;

-- ソロ本気の2倍（3人以下）〜3倍（10人以上）
create or replace function public.boss_team_hp(participants integer) returns integer
language sql immutable set search_path = '' as $$
  select round(150 * case when participants <= 3 then 2 when participants >= 10 then 3
                          else 2 + (participants - 3) / 7.0 end)::integer
$$;

create or replace function public.boss_star_bonus(rarity text, stars integer) returns numeric
language sql immutable set search_path = '' as $$
  select (case rarity when 'epic' then array[0.04,0.045,0.05,0.06,0.07] else array[0.03,0.035,0.04,0.05,0.06] end)
         [greatest(1, least(5, stars))]
$$;

-- 直近4週間（昨日まで）のステータス
create or replace function public.boss_stats(uid uuid, out lv integer, out run_days integer, out km numeric,
  out fast_days integer, out avg_pace numeric, out konjou numeric, out stamina numeric, out kire numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  select p.level into lv from public.profiles p where p.id = uid;
  select count(*) filter (where d.run_count > 0), coalesce(sum(d.distance_m), 0) / 1000
    into run_days, km
    from public.daily_totals d
   where d.user_id = uid and d.local_date between public.jst_today() - 28 and public.jst_today() - 1;
  select sum(a.duration_s) / nullif(sum(a.distance_m) / 1000, 0) into avg_pace
    from public.activities a
   where a.user_id = uid and a.status = 'accepted' and a.distance_m >= 1000
     and a.local_date between public.jst_today() - 28 and public.jst_today() - 1;
  select count(distinct a.local_date) into fast_days
    from public.activities a
   where a.user_id = uid and a.status = 'accepted' and a.distance_m >= 1000 and avg_pace is not null
     and a.local_date between public.jst_today() - 28 and public.jst_today() - 1
     and a.duration_s / (a.distance_m / 1000) < avg_pace;
  konjou := least(run_days / 16.0, 1);
  stamina := least(km / 100.0, 1);
  kire := least(fast_days / 8.0, 1);
end $$;

create or replace function public.boss_damage(km numeric, on_course_km numeric, fast boolean, lv integer,
  konjou numeric, stamina numeric, kire numeric, gear numeric, mode text, weakness boolean, rookie boolean)
returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  oc numeric := case when mode = 'remote' then 0 else least(greatest(on_course_km, 0), greatest(km, 0)) end;
  base numeric := greatest(km, 0) * 10;
  lvst numeric; g numeric; occ numeric; mult numeric := 1; total numeric;
begin
  lvst := least(
    least(greatest(lv, 0), 30) * 0.002 + konjou * 0.08
      + case when km > 0 then greatest(km - 5, 0) / km * stamina * 0.08 else 0 end
      + case when fast then kire * 0.08 else 0 end,
    0.30);
  g := least(greatest(gear, 0), 0.30);
  occ := oc * 10 * 0.10;
  if weakness then mult := mult * 1.1; end if;
  if rookie and mode <> 'solo' then mult := mult * 1.5; end if;
  if mode = 'remote' then mult := mult / 3; end if;
  total := round((base * (1 + lvst) * (1 + g) + occ) * mult, 1);
  return jsonb_build_object('base', base, 'level_and_stats', round(lvst, 4), 'gear', round(g, 4),
    'on_course', round(occ, 1), 'multiplier', round(mult, 4), 'total', total);
end $$;

-- 装備の条件
create or replace function public.boss_item_condition_met(cond jsonb, a public.activities, on_course_m numeric, lap_m integer)
returns boolean
language sql immutable set search_path = '' as $$
  select case cond->>'kind'
    when 'any' then true
    when 'laps' then coalesce(on_course_m, 0) >= lap_m * (cond->>'laps')::numeric
    when 'min_km' then a.distance_m >= (cond->>'km')::numeric * 1000
    when 'months' then extract(month from a.started_at at time zone 'Asia/Tokyo')::integer
                       in (select jsonb_array_elements_text(cond->'months')::integer)
    when 'start_after' then extract(hour from a.started_at at time zone 'Asia/Tokyo') >= (cond->>'hour')::integer
    when 'start_before' then extract(hour from a.started_at at time zone 'Asia/Tokyo') < (cond->>'hour')::integer
    else false end
$$;

-- 装備の合計：部位ごとに一番効くもの（その土地のアイテムは+3%）を足し、0.3まで
create or replace function public.boss_gear_bonus(uid uuid, a public.activities, b public.bosses, on_course_m numeric)
returns numeric
language sql stable security definer set search_path = '' as $$
  select least(coalesce(sum(best), 0), 0.30) from (
    select max(public.boss_star_bonus(i.rarity, ui.stars) + case when i.boss_id = b.id then 0.03 else 0 end) as best
      from public.user_boss_items ui join public.boss_items i on i.id = ui.item_id
     where ui.user_id = uid and public.boss_item_condition_met(i.cond, a, on_course_m, b.lap_m)
     group by i.slot) s
$$;

-- ★の抽選：倒した回数 0〜4回は [40,30,18,9,3]%、20回以上は [15,25,30,20,10]%、その間は直線
create or replace function public.boss_roll_stars(prev_defeats integer, twice boolean) returns integer
language plpgsql volatile set search_path = '' as $$
declare
  s numeric[] := array[0.4,0.3,0.18,0.09,0.03];
  e numeric[] := array[0.15,0.25,0.3,0.2,0.1];
  t numeric := greatest(0, least(1, (prev_defeats - 4) / 16.0));
  best integer := 0; r numeric; k integer; n integer;
begin
  for n in 1 .. case when twice then 2 else 1 end loop
    r := random();
    k := 1;
    while k < 5 and r >= s[k] + (e[k] - s[k]) * t loop
      r := r - (s[k] + (e[k] - s[k]) * t);
      k := k + 1;
    end loop;
    best := greatest(best, k);
  end loop;
  return best;
end $$;

-- ボスのアイテムを渡す（持っていない／★が上なら入れ替え、同じか下ならかけら）
create or replace function public.boss_give_item(uid uuid, bid text, twice boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  it public.boss_items; prev integer; rolled integer; owned public.user_boss_items; shard boolean := false;
begin
  select * into it from public.boss_items where boss_id = bid limit 1;
  if it.id is null then return null; end if;
  select coalesce(defeats, 0) into prev from public.user_boss_progress where user_id = uid and boss_id = bid;
  rolled := public.boss_roll_stars(coalesce(prev, 0), twice);
  select * into owned from public.user_boss_items where user_id = uid and item_id = it.id for update;
  if owned.item_id is null then
    insert into public.user_boss_items (user_id, item_id, stars) values (uid, it.id, rolled);
  elsif rolled > owned.stars then
    update public.user_boss_items set stars = rolled, updated_at = now() where user_id = uid and item_id = it.id;
  else
    update public.user_boss_items set shards = shards + 1, updated_at = now() where user_id = uid and item_id = it.id;
    shard := true;
  end if;
  insert into public.user_boss_progress (user_id, boss_id, defeats) values (uid, bid, 1)
  on conflict (user_id, boss_id) do update set defeats = public.user_boss_progress.defeats + 1;
  return jsonb_build_object('item_id', it.id, 'stars', rolled, 'shard', shard,
                            'owned_stars', greatest(rolled, coalesce(owned.stars, 0)));
end $$;

-- チームの仲間に知らせる
create or replace function public.boss_notify_league(lg uuid, actor uuid, kind text, title text, link text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, link, actor_id)
  select m.user_id, kind, title, link, actor from public.league_members m
   where m.league_id = lg and m.user_id <> actor
$$;

-- ========== 挑戦を始める ==========
-- 無料は1日1回（どのボスでも）。パス・サブスクは未実装（boss_daily_limit で増やす）
create or replace function public.boss_daily_limit(uid uuid) returns integer
language sql stable set search_path = '' as $$ select 1 $$;

create or replace function public.start_boss_challenge(p_boss text, p_mode text, p_strength text default null,
  p_lat double precision default null, p_lng double precision default null, p_league uuid default null)
returns public.boss_challenges
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  b public.bosses; c public.boss_challenges; here extensions.geography; used integer; prof public.profiles;
  today date := public.jst_today(); ws date := public.period_start('week', public.jst_today());
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into b from public.bosses where id = p_boss and is_active;
  if b.id is null then raise exception 'boss_not_found'; end if;
  if p_mode not in ('solo','team','remote') then raise exception 'bad_mode'; end if;
  if p_mode = 'solo' and coalesce(p_strength, '') not in ('yururi','futsuu','honki') then raise exception 'bad_strength'; end if;

  -- 時間切れの挑戦を片づける（記録が来ていない分は使ったことにする）
  perform public.resolve_my_boss_challenges();
  if exists (select 1 from public.boss_challenges where user_id = uid and status = 'active') then
    raise exception 'already_active';
  end if;

  used := (select count(*) from public.boss_challenges
            where user_id = uid and local_date = today and status <> 'cancelled');
  if used >= public.boss_daily_limit(uid) then raise exception 'daily_limit'; end if;

  if p_mode <> 'solo' then
    if p_league is null or not public.is_league_member(p_league) then raise exception 'not_league_member'; end if;
  end if;
  if p_mode = 'remote' and not exists (
      select 1 from public.boss_challenges x
       where x.league_id = p_league and x.boss_id = b.id and x.mode = 'team'
         and x.local_date between ws and ws + 6 and x.status <> 'cancelled') then
    raise exception 'no_team_challenge';   -- 近所からの参加は、仲間が現地で挑戦している週だけ
  end if;

  if p_mode <> 'remote' then
    if p_lat is null or p_lng is null then raise exception 'location_required'; end if;
    here := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
    if b.course_kind = 'loop' and not extensions.st_dwithin(here, b.course, b.near_m) then
      raise exception 'too_far';
    end if;
    if b.course_kind = 'oneway' and not extensions.st_dwithin(here, b.start_point, 300) then
      raise exception 'too_far_from_start';
    end if;
  end if;

  insert into public.boss_challenges (user_id, boss_id, mode, strength, league_id, local_date, hp)
  values (uid, b.id, p_mode, case when p_mode = 'solo' then p_strength end,
          case when p_mode <> 'solo' then p_league end, today,
          case when p_mode = 'solo' then
            round(public.boss_solo_hp(p_strength) * case when public.boss_in_season(b, today) then 1.2 else 1 end)::integer end)
  returning * into c;

  if p_mode = 'team' then
    select * into prof from public.profiles where id = uid;
    perform public.boss_notify_league(p_league, uid, 'boss_started',
      format('%sさんが%sで「%s」に挑戦を始めました。近所から参加できます', prof.nickname, b.spot_name, b.name),
      '/boss/' || b.id);
  end if;
  return c;
end $$;

-- 走らずにやめる（回数は使わなかったことにする）
create or replace function public.cancel_boss_challenge(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.boss_challenges set status = 'cancelled', resolved_at = now()
   where id = p_id and user_id = auth.uid() and status = 'active'
$$;

-- ========== 記録を挑戦に結びつける ==========
create or replace function public.resolve_my_boss_challenges() returns setof public.boss_challenges
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c public.boss_challenges; b public.bosses; a public.activities; prof public.profiles; st record;
  route extensions.geometry; oc numeric := 0; weak public.map_piece_uses; dmg jsonb; total numeric;
  gear numeric; ws date; raid public.boss_raids; participants integer; thp integer; v_reward jsonb;
  v_status text; p uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  -- 時間切れの挑戦も1日は待つ（時計の記録が遅れて届くことがあるため）。その間に新しい挑戦は始められる
  for c in select * from public.boss_challenges
            where user_id = uid and (boss_challenges.status = 'active'
                  or (boss_challenges.status = 'expired' and boss_challenges.activity_id is null
                      and boss_challenges.expires_at > now() - interval '1 day'))
            order by started_at for update loop
    select * into a from public.activities x
     where x.user_id = uid and x.status = 'accepted'
       and x.started_at between c.started_at - interval '15 minutes' and c.expires_at
       and not exists (select 1 from public.boss_challenges y where y.activity_id = x.id)
     order by x.started_at limit 1;

    if a.id is null then
      if c.status = 'active' and now() > c.expires_at then
        update public.boss_challenges set status = 'expired', resolved_at = now() where id = c.id;
      end if;
      continue;
    end if;
    -- 500m未満でやめた記録は、回数を使わなかったことにする
    if a.distance_m < 500 then
      update public.boss_challenges set status = 'cancelled', activity_id = a.id, resolved_at = now() where id = c.id;
      continue;
    end if;

    select * into b from public.bosses where id = c.boss_id;
    select * into prof from public.profiles where id = uid;
    select * into st from public.boss_stats(uid);

    -- コースの上を走った距離（ルートがある記録だけ。線から40m以内）
    oc := 0;
    if c.mode <> 'remote' then
      select r.raw_route::extensions.geometry into route from public.activity_routes r where r.activity_id = a.id;
      if route is not null then
        oc := coalesce(extensions.st_length(extensions.st_intersection(route,
                extensions.st_buffer(b.course, 40)::extensions.geometry)::extensions.geography), 0);
        -- 片道は、終点まで着いて制限時間内のときだけコースの分を数える
        if b.course_kind = 'oneway' and (
             not extensions.st_dwithin(extensions.st_endpoint(route)::extensions.geography, b.end_point, 300)
             or a.duration_s > coalesce(b.oneway_limit_s, 3 * 3600)) then
          oc := 0;
        end if;
      end if;
    end if;

    select * into weak from public.map_piece_uses where user_id = uid and consumed_by is null and boss_id = b.id;
    gear := public.boss_gear_bonus(uid, a, b, oc);
    dmg := public.boss_damage(a.distance_m / 1000, oc / 1000,
             st.avg_pace is not null and a.duration_s / (a.distance_m / 1000) < st.avg_pace,
             st.lv, st.konjou, st.stamina, st.kire, gear, c.mode, weak.id is not null,
             prof.created_at > now() - interval '30 days');
    total := (dmg->>'total')::numeric;
    if weak.id is not null then update public.map_piece_uses set consumed_by = c.id where id = weak.id; end if;

    v_reward := null;
    if c.mode = 'solo' then
      if total >= c.hp then
        v_status := 'defeated';
        v_reward := public.boss_give_item(uid, b.id, c.strength = 'honki');
        if c.strength = 'honki' then
          update public.user_boss_progress
             set solo_honki_defeats = solo_honki_defeats + 1,
                 first_solo_honki_at = coalesce(first_solo_honki_at, now())
           where user_id = uid and boss_id = b.id;
          v_reward := v_reward || jsonb_build_object('medal', true);
        end if;
        for p in select league_id from public.league_members where user_id = uid loop
          perform public.boss_notify_league(p, uid, 'boss_defeated',
            format('%sさんが「%s」をひとりで倒しました', prof.nickname, b.name), '/boss/' || b.id);
        end loop;
      else
        v_status := 'failed';
      end if;
    else
      v_status := 'done';
      ws := public.period_start('week', c.local_date);
      insert into public.boss_raids (league_id, boss_id, week_start, damage) values (c.league_id, b.id, ws, total)
      on conflict (league_id, boss_id, week_start) do update set damage = public.boss_raids.damage + excluded.damage
      returning * into raid;
      if raid.defeated_at is null then
        participants := (select count(distinct x.user_id) from public.boss_challenges x
                          where x.league_id = c.league_id and x.boss_id = b.id and x.mode in ('team','remote')
                            and x.local_date between ws and ws + 6 and (x.status in ('done','defeated') or x.id = c.id));
        thp := round(public.boss_team_hp(participants)
                     * case when public.boss_in_season(b, c.local_date) then 1.2 else 1 end)::integer;
        if raid.damage >= thp then
          v_status := 'defeated';
          update public.boss_raids set defeated_at = now()
           where league_id = c.league_id and boss_id = b.id and week_start = ws;
          -- 参加した全員に宝箱（アイテム1つ）
          for p in select distinct x.user_id from public.boss_challenges x
                    where x.league_id = c.league_id and x.boss_id = b.id and x.mode in ('team','remote')
                      and x.local_date between ws and ws + 6 and (x.status in ('done','defeated') or x.id = c.id) loop
            if p = uid then v_reward := public.boss_give_item(p, b.id, false);
            else perform public.boss_give_item(p, b.id, false); end if;
          end loop;
          perform public.boss_notify_league(c.league_id, uid, 'boss_defeated',
            format('チームで「%s」を倒しました！宝箱が届いています', b.name), '/boss/' || b.id);
        end if;
      end if;
    end if;

    update public.boss_challenges
       set status = v_status, activity_id = a.id, distance_m = a.distance_m, on_course_m = round(oc, 1),
           damage = total, breakdown = dmg || jsonb_build_object('gear_raw', gear), reward = v_reward, resolved_at = now()
     where id = c.id
     returning * into c;
    return next c;
  end loop;
end $$;

-- ========== かけら ==========
create or replace function public.upgrade_boss_item(p_item text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.user_boss_items set shards = shards - 5, stars = stars + 1, updated_at = now()
   where user_id = auth.uid() and item_id = p_item and shards >= 5 and stars < 5;
  if not found then raise exception 'not_enough_shards'; end if;
end $$;

create or replace function public.map_pieces_available(uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.map_pieces where user_id = uid)::integer
       - 5 * (select count(*) from public.map_piece_uses where user_id = uid)::integer
$$;

create or replace function public.use_map_pieces(p_boss text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if public.map_pieces_available(uid) < 5 then raise exception 'not_enough_pieces'; end if;
  if exists (select 1 from public.map_piece_uses where user_id = uid and consumed_by is null) then
    raise exception 'weakness_pending';
  end if;
  insert into public.map_piece_uses (user_id, boss_id) values (uid, p_boss);
end $$;

-- ========== 画面用 ==========
-- ホーム：レベル・ステータス・今週の小ボス・地図のかけら（かけらはここで配る）
create or replace function public.boss_home() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); st record; prof public.profiles;
  ws date := public.period_start('week', public.jst_today()); w date;
  avg_km numeric; target numeric; done_km numeric; days integer; first_week boolean;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into prof from public.profiles where id = uid;
  select * into st from public.boss_stats(uid);
  first_week := (prof.created_at at time zone 'Asia/Tokyo')::date >= ws;

  -- 今週と先週のかけらを配る（何度呼んでも同じ）
  foreach w in array array[ws - 7, ws] loop
    select coalesce(sum(distance_m), 0) / 1000 / 4 into avg_km from public.daily_totals
     where user_id = uid and local_date between w - 28 and w - 1;
    target := case when (prof.created_at at time zone 'Asia/Tokyo')::date >= w then 3
                   else greatest(5, least(30, round(avg_km / 2, 1))) end;
    select coalesce(sum(distance_m), 0) / 1000, count(*) filter (where run_count > 0) into done_km, days
      from public.daily_totals where user_id = uid and local_date between w and w + 6;
    if done_km >= target then
      insert into public.map_pieces (user_id, week_start, kind) values (uid, w, 'small_boss') on conflict do nothing;
    end if;
    if days >= 3 then
      insert into public.map_pieces (user_id, week_start, kind) values (uid, w, 'run_days') on conflict do nothing;
    end if;
  end loop;

  return jsonb_build_object(
    'level', st.lv, 'xp', prof.xp, 'points', prof.points,
    'stats', jsonb_build_object('konjou', st.konjou, 'stamina', st.stamina, 'kire', st.kire,
                                'run_days', st.run_days, 'km', round(st.km, 1), 'fast_days', st.fast_days),
    'small_boss', jsonb_build_object('target_km', target, 'done_km', round(done_km, 2), 'run_days', days,
                                     'first_week', first_week),
    'map_pieces', public.map_pieces_available(uid),
    'weakness_boss', (select boss_id from public.map_piece_uses where user_id = uid and consumed_by is null),
    'challenges_today', (select count(*) from public.boss_challenges
                          where user_id = uid and local_date = public.jst_today() and status <> 'cancelled'),
    'daily_limit', public.boss_daily_limit(uid),
    'active', (select to_jsonb(c) from public.boss_challenges c where user_id = uid and status = 'active'),
    'leagues', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name) order by m.joined_at)
                           from public.league_members m join public.leagues l on l.id = m.league_id
                          where m.user_id = uid), '[]'::jsonb)
  );
end $$;

-- ボスの一覧（自分の撃破回数、アイテムの★、最初のチームの今週の状況）
create or replace function public.boss_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  lg as (select m.league_id from public.league_members m, me where m.user_id = me.uid order by m.joined_at limit 1)
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'spot_name', b.spot_name, 'name', b.name, 'course_kind', b.course_kind, 'lap_m', b.lap_m,
      'lat', extensions.st_y(b.start_point::extensions.geometry), 'lng', extensions.st_x(b.start_point::extensions.geometry),
      'intro', b.intro, 'in_season', public.boss_in_season(b, public.jst_today()),
      'defeats', coalesce(p.defeats, 0), 'solo_medal', p.first_solo_honki_at is not null,
      'item_stars', ui.stars,
      'team_defeated', r.defeated_at is not null, 'team_damage', coalesce(r.damage, 0)
    ) order by b.sort), '[]'::jsonb)
  from public.bosses b cross join me
  left join public.user_boss_progress p on p.user_id = me.uid and p.boss_id = b.id
  left join public.boss_items i on i.boss_id = b.id
  left join public.user_boss_items ui on ui.user_id = me.uid and ui.item_id = i.id
  left join public.boss_raids r on r.boss_id = b.id and r.league_id = (select league_id from lg)
       and r.week_start = public.period_start('week', public.jst_today())
  where b.is_active
$$;

-- ボス詳細
create or replace function public.boss_detail(p_boss text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); b public.bosses; it public.boss_items; st record; mult numeric;
  ws date := public.period_start('week', public.jst_today()); raids jsonb;
begin
  select * into b from public.bosses where id = p_boss;
  if b.id is null then raise exception 'boss_not_found'; end if;
  select * into it from public.boss_items where boss_id = b.id limit 1;
  select * into st from public.boss_stats(uid);
  mult := case when public.boss_in_season(b, public.jst_today()) then 1.2 else 1 end;
  select coalesce(jsonb_agg(jsonb_build_object(
           'league_id', l.id, 'league_name', l.name,
           'damage', coalesce(r.damage, 0), 'defeated', r.defeated_at is not null,
           'participants', pc.n,
           'hp', round(public.boss_team_hp(greatest(pc.n, 1)) * mult),
           'team_started', pc.team_n > 0)), '[]'::jsonb)
    into raids
    from public.league_members m join public.leagues l on l.id = m.league_id
    left join public.boss_raids r on r.league_id = l.id and r.boss_id = b.id and r.week_start = ws
    cross join lateral (select count(distinct x.user_id)::integer as n,
                               count(*) filter (where x.mode = 'team')::integer as team_n
                          from public.boss_challenges x
                         where x.league_id = l.id and x.boss_id = b.id and x.local_date between ws and ws + 6
                           and x.status <> 'cancelled') pc
   where m.user_id = uid;
  return jsonb_build_object(
    'id', b.id, 'spot_name', b.spot_name, 'name', b.name, 'blurb', b.blurb,
    'course_kind', b.course_kind, 'lap_m', b.lap_m, 'intro', b.intro,
    'in_season', mult > 1,
    'solo_hp', jsonb_build_object('yururi', round(30 * mult), 'futsuu', round(80 * mult), 'honki', round(150 * mult)),
    'level', st.lv, 'stats', jsonb_build_object('konjou', st.konjou, 'stamina', st.stamina, 'kire', st.kire),
    'item', jsonb_build_object('id', it.id, 'name', it.name, 'slot', it.slot, 'rarity', it.rarity, 'cond', it.cond),
    'my_item', (select jsonb_build_object('stars', stars, 'shards', shards) from public.user_boss_items
                 where user_id = uid and item_id = it.id),
    'defeats', coalesce((select defeats from public.user_boss_progress where user_id = uid and boss_id = b.id), 0),
    'solo_medal', exists (select 1 from public.user_boss_progress where user_id = uid and boss_id = b.id
                          and first_solo_honki_at is not null),
    'solo_medal_holders', (select count(*) from public.user_boss_progress where boss_id = b.id
                           and first_solo_honki_at is not null),
    'weakness', exists (select 1 from public.map_piece_uses where user_id = uid and boss_id = b.id and consumed_by is null),
    'challenges_today', (select count(*) from public.boss_challenges
                          where user_id = uid and local_date = public.jst_today() and status <> 'cancelled'),
    'daily_limit', public.boss_daily_limit(uid),
    'raids', raids
  );
end $$;

-- 挑戦1回分（挑戦中・結果の画面）
create or replace function public.boss_challenge(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) || jsonb_build_object(
           'boss_name', b.name, 'spot_name', b.spot_name, 'lap_m', b.lap_m, 'course_kind', b.course_kind,
           'item_name', i.name, 'item_rarity', i.rarity,
           'raid', (select to_jsonb(r) from public.boss_raids r where r.league_id = c.league_id and r.boss_id = c.boss_id
                     and r.week_start = public.period_start('week', c.local_date)))
    from public.boss_challenges c join public.bosses b on b.id = c.boss_id
    left join public.boss_items i on i.boss_id = b.id
   where c.id = p_id and c.user_id = auth.uid()
$$;

-- 内部用の関数は外から呼べないようにし、画面から呼ぶものだけ許す
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.start_boss_challenge(text, text, text, double precision, double precision, uuid),
  public.cancel_boss_challenge(uuid), public.resolve_my_boss_challenges(),
  public.upgrade_boss_item(text), public.use_map_pieces(text),
  public.boss_home(), public.boss_list(), public.boss_detail(text), public.boss_challenge(uuid)
  to authenticated;
revoke execute on function
  public.boss_give_item(uuid, text, boolean), public.boss_notify_league(uuid, uuid, text, text, text),
  public.boss_gear_bonus(uuid, public.activities, public.bosses, numeric), public.boss_stats(uuid),
  public.map_pieces_available(uuid), public.boss_roll_stars(integer, boolean)
  from authenticated;

-- ========== 都内10か所 ==========
-- 周回コースは仮の円：中心から 半径 = 1周の長さ ÷ 2π
with spots(id, spot_name, name, blurb, lat, lng, lap_m, intro, sf, st, sort) as (values
  ('kokyo', '皇居', '皇居の大鯉', 'お濠の底に何百年もいる大きな鯉。', 35.6852, 139.7528, 5000, false, null, null, 1),
  ('komazawa', '駒沢オリンピック公園', '駒沢の塔番', '広場に立つ塔が目をさました姿。周回を数えるのが得意。', 35.6255, 139.6615, 2145, false, null, null, 2),
  ('yoyogi', '代々木公園', '代々木の大もみ', '都会の森の大木。はじめての人にもやさしい入門ボス。', 35.6717, 139.6949, 1200, true, null, null, 3),
  ('gaien', '明治神宮外苑', '外苑のいちょう狐', 'いちょう並木に住む狐。秋の並木が金色になると力が増す。', 35.6762, 139.7178, 1325, false, '11-20', '12-10', 4),
  ('odaiba', 'お台場海浜公園', 'お台場の砲台ガニ', '海浜公園の砂浜から現れる大ガニ。', 35.6297, 139.7753, 5000, false, null, null, 6),
  ('kiba', '木場公園', '木場の丸太天狗', '材木の町に伝わる丸太乗りの名人。', 35.6739, 139.8071, 3500, false, null, null, 7),
  ('hikarigaoka', '光が丘公園', '光が丘の大もぐら', '原っぱの下にトンネルを掘りめぐらせている。', 35.7633, 139.6286, 2800, false, null, null, 8),
  ('kinuta', '砧公園', '砧の足あと巨人', '世田谷に足あとの伝説が残る大男。', 35.6322, 139.6232, 1750, false, null, null, 9),
  ('mizumoto', '水元公園', '水元のしょうぶ蛙', '花しょうぶの池のぬし。6月は満開になって強くなる。', 35.7867, 139.8667, 7800, false, '06-01', '06-30', 10)
)
insert into public.bosses (id, spot_name, name, blurb, course_kind, lap_m, course, start_point, intro, season_from, season_to, sort)
select id, spot_name, name, blurb, 'loop', lap_m,
       extensions.st_exteriorring(extensions.st_buffer(
         extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography,
         lap_m / (2 * pi()))::extensions.geometry)::extensions.geography,
       extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography,
       intro, sf, st, sort
  from spots;

-- 隅田川テラス：浅草（吾妻橋あたり）→ 月島方面の片道（仮の線）
insert into public.bosses (id, spot_name, name, blurb, course_kind, lap_m, course, start_point, end_point, oneway_limit_s, sort)
values ('sumida', '隅田川テラス', '隅田川の大うなぎ', '川を上って下る長いうなぎ。片道コースのボス。', 'oneway', 9000,
  extensions.st_setsrid(extensions.st_geomfromtext(
    'LINESTRING(139.7966 35.7106, 139.7930 35.7000, 139.7895 35.6900, 139.7905 35.6800, 139.7840 35.6640)'), 4326)::extensions.geography,
  extensions.st_setsrid(extensions.st_makepoint(139.7966, 35.7106), 4326)::extensions.geography,
  extensions.st_setsrid(extensions.st_makepoint(139.7840, 35.6640), 4326)::extensions.geography,
  3 * 3600, 5);

insert into public.boss_items (id, boss_id, name, slot, rarity, cond) values
  ('kokyo_band', 'kokyo', '錦鯉のハチマキ', 'head', 'rare', '{"kind":"laps","laps":1}'),
  ('komazawa_wrist', 'komazawa', '記念塔のリストバンド', 'hands', 'rare', '{"kind":"laps","laps":2}'),
  ('yoyogi_cap', 'yoyogi', 'もみの葉キャップ', 'head', 'rare', '{"kind":"any"}'),
  ('gaien_wind', 'gaien', 'いちょうのウインドブレーカー', 'tops', 'epic', '{"kind":"months","months":[11,12]}'),
  ('sumida_tights', 'sumida', '川風のランタイツ', 'pants', 'rare', '{"kind":"min_km","km":5}'),
  ('odaiba_glove', 'odaiba', '砲台ガニのグローブ', 'hands', 'rare', '{"kind":"start_after","hour":20}'),
  ('kiba_shoes', 'kiba', '丸太シューズ', 'shoes', 'epic', '{"kind":"min_km","km":8}'),
  ('hikari_mole', 'hikarigaoka', 'ちびもぐら', 'pet', 'rare', '{"kind":"start_before","hour":7}'),
  ('kinuta_feet', 'kinuta', '足あと巨人の大足', 'shoes', 'epic', '{"kind":"min_km","km":10}'),
  ('mizumoto_frog', 'mizumoto', 'ちびがえる', 'pet', 'rare', '{"kind":"any"}');
