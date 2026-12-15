-- レビュー（初心者・ファン・ガチ勢・トレイル）を受けた改善
--  1. 記録のルール：距離ごとのペース上限と本人の外れ値は「保留」、乗り物の部分だけ除く、標高の上限を1時間あたりに
--  2. 管理者は自分の記録を審査できない
--  3. ランキング：走り始めて4週間は「新人」（順位を付けない）。前の期間の自分の値も返す
--  4. ミッションの目標：直近4週の中央値から（大会の週に引っぱられない・走り始めの人にも届く）
--  5. チームを探す：公開設定、初心者歓迎、ペースの目安、主催のひとこと、参加申請、アプリ全体のチーム順位
--  6. 区間の順位表（今月・今年・通算）
--  7. 練習会に「初心者OK」とペースの目安

-- ========== 1. 列の追加 ==========
alter table public.activities add column if not exists title text check (char_length(title) <= 60);
alter table public.activities add column if not exists vehicle_removed_m numeric(9,1) not null default 0;
alter table public.activities add column if not exists vehicle_removed_s integer not null default 0;
-- 順位には入っているが、一部を数えなかったときの知らせ（vehicle_part / elevation_cap）
alter table public.activities add column if not exists notes text[] not null default '{}';

alter table public.profiles add column if not exists run_experience text check (run_experience in ('new','under1','one_to_three','over3'));
alter table public.profiles add column if not exists usual_pace_s integer check (usual_pace_s between 150 and 1200);
alter table public.profiles add column if not exists home_area text check (char_length(home_area) <= 30);

alter table public.leagues add column if not exists is_public boolean not null default false;
alter table public.leagues add column if not exists join_mode text not null default 'approval' check (join_mode in ('open','approval'));
alter table public.leagues add column if not exists beginner_welcome boolean not null default false;
alter table public.leagues add column if not exists pace_fast_s integer check (pace_fast_s between 150 and 1200);
alter table public.leagues add column if not exists pace_slow_s integer check (pace_slow_s between 150 and 1200);
alter table public.leagues add column if not exists owner_message text check (char_length(owner_message) <= 200);
grant update (is_public, join_mode, beginner_welcome, pace_fast_s, pace_slow_s, owner_message) on public.leagues to authenticated;

alter table public.league_events add column if not exists beginner_ok boolean not null default false;
alter table public.league_events add column if not exists pace_s integer check (pace_s between 150 and 1200);
alter table public.league_events add column if not exists distance_km numeric(5,1) check (distance_km > 0 and distance_km <= 200);

-- ========== 2. 日ごとの合計：獲得標高の上限を「1時間あたり2,000m」に ==========
-- 1kmあたりの上限だと、VK（3.5kmで1,000m）や富士登山競走のような片道の登りが削られてしまう
create or replace function public.recompute_daily_total(uid uuid, d date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.daily_totals where user_id = uid and local_date = d;
  insert into public.daily_totals (user_id, local_date, distance_m, elevation_m, run_count, has_simple, last_end_at)
  select uid, d,
         sum(distance_m),
         sum(least(elevation_gain_m, greatest(duration_s, 60) / 3600.0 * 2000)),
         least(3, count(*) filter (where distance_m >= 1000 and duration_s >= 600)),
         bool_or(check_kind = 'simple'),
         max(ended_at)
    from public.activities
   where user_id = uid and local_date = d and status = 'accepted'
  having count(*) > 0;
end $$;

-- ========== 3. 記録の取り込み ==========
-- 距離ごとの「世界記録より少し遅いくらい」のペース（秒/km）。これより速ければ保留にする
create or replace function public.pace_floor(distance_m numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when distance_m < 3000 then 140
    when distance_m < 7500 then 150
    when distance_m < 15000 then 156
    when distance_m < 30000 then 162
    when distance_m < 50000 then 170
    when distance_m < 80000 then 185
    else 200 end
$$;

drop function if exists public.ingest_activity(text, text, timestamptz, timestamptz, numeric, numeric, smallint, smallint, integer, boolean, integer, jsonb);

-- p_vehicle_m / p_vehicle_s：アプリがルートから見つけた「乗り物に乗っていた部分」（時速25km超が60秒以上続いた部分）。
-- その分は距離と時間から除いて、残りを順位に入れる（記録ごと消さない）
create or replace function public.ingest_activity(
  p_source text, p_source_id text, p_started_at timestamptz, p_ended_at timestamptz,
  p_distance_m numeric, p_elevation_gain_m numeric default 0,
  p_avg_cadence smallint default null, p_avg_hr smallint default null, p_steps integer default null,
  p_is_manual boolean default false, p_max_speed_run_s integer default 0, p_route jsonb default null,
  p_vehicle_m numeric default 0, p_vehicle_s integer default 0, p_title text default null)
returns public.activities
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  act public.activities;
  dur integer := greatest(0, extract(epoch from p_ended_at - p_started_at)::integer - coalesce(p_vehicle_s, 0));
  pace numeric;                 -- 秒/km（乗り物の部分を除いた値）
  st text := 'accepted'; why text; kind text := 'full'; nts text[] := '{}';
  rhr smallint; dup public.activities; best numeric; n integer;
  route extensions.geometry; flat extensions.geometry; mask_m integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_source not in ('healthkit','health_connect','coros') then raise exception 'bad_source'; end if;

  select * into act from public.activities where source = p_source and source_id = p_source_id;
  if act.id is not null then return act; end if;

  pace := case when p_distance_m > 0 then dur / (p_distance_m / 1000) else null end;
  if p_avg_cadence is null and p_avg_hr is null and p_steps is null then kind := 'simple'; end if;
  select resting_hr, home_mask_m into rhr, mask_m from public.profiles where id = uid;
  -- 本人の最近のいちばん速いペース（同じくらい以上の距離・90日・5本以上あるとき）
  select min(a.duration_s / (a.distance_m / 1000)), count(*) into best, n
    from public.activities a
   where a.user_id = uid and a.status = 'accepted' and a.distance_m >= greatest(1000, p_distance_m * 0.5)
     and a.started_at > now() - interval '90 days';

  if p_is_manual then st := 'excluded'; why := 'manual';
  elsif pace is not null and p_distance_m >= 200 and pace < 120 then
    st := 'excluded'; why := 'pace';                       -- 人には出せない速さ
  elsif pace is not null and p_distance_m >= 1000 and pace < public.pace_floor(p_distance_m) then
    st := 'pending'; why := 'pace';                        -- 世界記録級：管理者が確認する
  elsif coalesce(p_max_speed_run_s, 0) >= 60 and coalesce(p_vehicle_s, 0) = 0 then
    st := 'pending'; why := 'pace';                        -- 古いアプリから：乗り物の部分を除けていない
  elsif pace is not null and n >= 5 and p_distance_m >= 3000 and pace < best * 0.85 then
    st := 'pending'; why := 'outlier';                     -- ふだんより大きく速い
  elsif kind = 'full' and pace is not null and pace < 420 and p_avg_cadence is not null and p_avg_cadence < 120 then
    st := 'excluded'; why := 'cadence';
  elsif kind = 'full' and pace is not null and pace < 300 and p_avg_hr is not null
        and p_avg_hr < coalesce(rhr + 20, 100) then
    st := 'pending'; why := 'heart_rate';
  end if;

  if coalesce(p_vehicle_m, 0) > 0 then nts := array_append(nts, 'vehicle_part'); end if;
  if coalesce(p_elevation_gain_m, 0) > greatest(dur, 60) / 3600.0 * 2000 then nts := array_append(nts, 'elevation_cap'); end if;

  select * into dup from public.activities x
   where x.user_id = uid and x.status <> 'excluded'
     and least(x.ended_at, p_ended_at) - greatest(x.started_at, p_started_at)
         >= least(x.ended_at - x.started_at, p_ended_at - p_started_at) / 2
   limit 1;
  if dup.id is not null and st <> 'excluded' then
    if dup.check_kind = 'simple' and kind = 'full' then
      update public.activities set status = 'excluded', status_reason = 'duplicate' where id = dup.id;
    else
      st := 'excluded'; why := 'duplicate';
    end if;
  end if;

  insert into public.activities (user_id, source, source_id, started_at, ended_at, local_date, duration_s,
    distance_m, elevation_gain_m, avg_cadence, avg_hr, steps, is_manual, check_kind, status, status_reason,
    title, vehicle_removed_m, vehicle_removed_s, notes)
  values (uid, p_source, p_source_id, p_started_at, p_ended_at, (p_started_at at time zone 'Asia/Tokyo')::date,
    dur, p_distance_m, coalesce(p_elevation_gain_m, 0), p_avg_cadence, p_avg_hr, p_steps, p_is_manual, kind, st, why,
    nullif(left(p_title, 60), ''), coalesce(p_vehicle_m, 0), coalesce(p_vehicle_s, 0), nts)
  returning * into act;

  if p_route is not null then
    route := extensions.st_setsrid(extensions.st_geomfromgeojson(p_route::text), 4326);
    flat := extensions.st_force2d(route);
    insert into public.activity_routes (activity_id, user_id, raw_route, public_route)
    values (act.id, uid, flat::extensions.geography, public.mask_route(flat, mask_m));
  end if;

  if st = 'accepted' then
    perform public.award_run(act);
    if route is not null then perform public.match_route(act, route); end if;
  else
    insert into public.notifications (user_id, kind, title, link)
    values (uid, 'activity_status',
            case st when 'pending' then '記録を確認中です' else '記録が順位に入りませんでした' end,
            '/activity/' || act.id);
  end if;
  select * into act from public.activities where id = act.id;
  return act;
end $$;
revoke execute on function public.ingest_activity(text, text, timestamptz, timestamptz, numeric, numeric, smallint, smallint, integer, boolean, integer, jsonb, numeric, integer, text) from public, anon;
grant execute on function public.ingest_activity(text, text, timestamptz, timestamptz, numeric, numeric, smallint, smallint, integer, boolean, integer, jsonb, numeric, integer, text) to authenticated;

-- 記録の詳細に、知らせ（notes）と記録名を足す
create or replace function public.activity_detail_extra(act uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('notes', a.notes, 'title', a.title, 'vehicle_removed_m', a.vehicle_removed_m)
    from public.activities a
   where a.id = act and (a.user_id = auth.uid() or (a.status = 'accepted' and public.can_view_activities(a.user_id)))
$$;
revoke execute on function public.activity_detail_extra(uuid) from public, anon;
grant execute on function public.activity_detail_extra(uuid) to authenticated;

-- ========== 4. 審査：管理者は自分の記録を審査できない ==========
create or replace function public.review_activity(act uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.activities; r extensions.geometry;
begin
  select * into a from public.activities where id = act;
  if a.user_id = auth.uid() then raise exception 'own_activity'; end if;
  if not exists (select 1 from public.league_members m join public.league_members me
                   on me.league_id = m.league_id and me.user_id = auth.uid() and me.role in ('owner','admin')
                 where m.user_id = a.user_id) then
    raise exception 'not_admin';
  end if;
  update public.activities set status = case when approve then 'accepted' else 'excluded' end,
         status_reason = case when approve then null else 'admin' end
   where id = act returning * into a;
  if approve then
    perform public.award_run(a);
    select raw_route::extensions.geometry into r from public.activity_routes where activity_id = act;
    if r is not null then perform public.match_route(a, r); end if;
  end if;
  update public.reports set status = 'resolved' where target_type = 'activity' and target_id = act and status = 'open';
end $$;

-- 通報の一覧：自分の記録への通報は出さない（ほかの管理者か作成者が見る）。
-- 自動チェックで保留になった記録も、通報がなくてもここに出す
create or replace function public.league_reports(lg uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_league_admin(lg) then coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select r.id, r.target_type, r.target_id, r.reason, r.created_at,
           (select count(*) from public.reports r2 where r2.target_id = r.target_id and r2.status = 'open') as count,
           a.distance_m, a.duration_s, a.started_at, a.status as activity_status,
           p.nickname as owner_name, p.avatar_color as owner_color
      from public.reports r
      left join public.activities a on r.target_type = 'activity' and a.id = r.target_id
      left join public.profiles p on p.id = a.user_id
     where r.league_id = lg and r.status = 'open'
       and coalesce(a.user_id, '00000000-0000-0000-0000-000000000000'::uuid) <> auth.uid()
       and r.id = (select r3.id from public.reports r3 where r3.target_id = r.target_id and r3.status = 'open' order by r3.created_at limit 1)
    union all
    select a.id, 'activity', a.id, 'auto_' || a.status_reason, a.created_at, 0,
           a.distance_m, a.duration_s, a.started_at, a.status, p.nickname, p.avatar_color
      from public.activities a
      join public.league_members m on m.user_id = a.user_id and m.league_id = lg
      join public.profiles p on p.id = a.user_id
     where a.status = 'pending' and a.user_id <> auth.uid() and a.created_at > now() - interval '30 days'
       and not exists (select 1 from public.reports r4 where r4.target_id = a.id and r4.status = 'open')
  ) x), '[]'::jsonb) else '[]'::jsonb end
$$;

-- 「問題なし」：保留中の記録なら順位に入れる。自動チェック分（通報なし）も扱う
create or replace function public.dismiss_report(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reports; a public.activities;
begin
  select * into r from public.reports where id = rid;
  if r.id is null then
    -- 自動チェックで保留になった記録（rid は記録のid）
    select * into a from public.activities where id = rid and status = 'pending';
    if a.id is null then raise exception 'not_found'; end if;
    perform public.review_activity(a.id, true);
    return;
  end if;
  if not public.is_league_admin(r.league_id) then raise exception 'not_admin'; end if;
  select * into a from public.activities where id = r.target_id;
  if a.id is not null and a.status = 'pending' then perform public.review_activity(a.id, true); end if;
  update public.reports set status = 'dismissed' where target_id = r.target_id and status = 'open';
end $$;

-- ========== 5. ランキング：新人と、前の期間の自分 ==========
-- 新人：このアプリでの最初の記録から4週間以内（または記録がまだない）かつ、登録から4週間以内
create or replace function public.is_rookie(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select created_at from public.profiles where id = uid) > now() - interval '28 days'
     and coalesce((select min(local_date) from public.activities where user_id = uid), public.jst_today()) > public.jst_today() - 28
$$;

drop function if exists public.get_ranking(text, uuid, text, text, date);
create or replace function public.get_ranking(
  scope text, lg uuid default null, period text default 'week', metric text default 'distance', at_date date default null)
returns table (
  user_id uuid, nickname text, avatar_url text, avatar_color smallint, level integer,
  title text, frame text, name_color text,
  value numeric, rank integer, has_simple boolean, is_me boolean, is_rookie boolean, prev_value numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  d date := coalesce(at_date, public.jst_today());
  s date := public.period_start(period, d);
  e date := public.period_end(period, d);
  ps date := public.period_start(period, s - 1);
  pe date := s - 1;
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if metric not in ('distance','elevation','count') then raise exception 'bad_metric'; end if;
  if scope = 'league' and not public.is_league_member(lg) then raise exception 'not_member'; end if;

  return query
  with people as (
    select m.user_id as uid from public.league_members m
     where scope = 'league' and m.league_id = lg and m.in_ranking
    union
    select me where scope = 'following'
    union
    select f.followee_id from public.follows f
     where scope = 'following' and f.follower_id = me and f.status = 'accepted'
       and not public.is_blocked_between(me, f.followee_id)
  ),
  totals as (
    select p.uid,
           coalesce(case metric
             when 'distance' then sum(t.distance_m)
             when 'elevation' then sum(t.elevation_m)
             else sum(t.run_count) end, 0) as v,
           bool_or(t.has_simple) as simple,
           max(t.last_end_at) as last_end,
           public.is_rookie(p.uid) as rookie
      from people p
      left join public.daily_totals t on t.user_id = p.uid and t.local_date between s and least(e, d)
     group by p.uid
  )
  select pr.id, pr.nickname, pr.avatar_url, pr.avatar_color, pr.level,
         ct.name, cf.code, cc.style->>'color',
         t.v,
         case when t.v > 0 and not t.rookie then (rank() over (partition by (t.v > 0 and not t.rookie) order by t.v desc, t.last_end asc nulls last))::integer end,
         coalesce(t.simple, false),
         pr.id = me,
         t.rookie,
         case when pr.id = me then (select coalesce(case metric when 'distance' then sum(x.distance_m) when 'elevation' then sum(x.elevation_m) else sum(x.run_count) end, 0)
                                      from public.daily_totals x where x.user_id = me and x.local_date between ps and pe) end
    from totals t
    join public.profiles pr on pr.id = t.uid
    left join public.cosmetics ct on ct.id = pr.equipped_title
    left join public.cosmetics cf on cf.id = pr.equipped_frame
    left join public.cosmetics cc on cc.id = pr.equipped_color
   order by (t.v > 0 and not t.rookie) desc, t.v desc, t.last_end asc nulls last, pr.nickname;
end $$;
revoke execute on function public.get_ranking(text, uuid, text, text, date) from public, anon;
grant execute on function public.get_ranking(text, uuid, text, text, date) to authenticated;

-- ========== 6. ミッションの目標：直近4週の中央値から ==========
create or replace function public.recent_weekly_median(uid uuid, out km numeric, out elev numeric, out runs numeric, out days numeric)
language sql stable security definer set search_path = '' as $$
  with w as (
    select g.i,
           coalesce(sum(t.distance_m), 0) / 1000 as km, coalesce(sum(t.elevation_m), 0) as elev,
           coalesce(sum(t.run_count), 0) as runs, count(t.local_date) filter (where t.run_count > 0) as days
      from generate_series(1, 4) g(i)
      left join public.daily_totals t on t.user_id = uid
        and t.local_date between public.period_start('week', public.jst_today()) - 7 * g.i
                             and public.period_start('week', public.jst_today()) - 7 * g.i + 6
     group by g.i
  )
  select percentile_disc(0.5) within group (order by km), percentile_disc(0.5) within group (order by elev),
         percentile_disc(0.5) within group (order by runs), percentile_disc(0.5) within group (order by days)
    from w
$$;

create or replace function public.ensure_missions(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d date := public.jst_today();
  med record; dim integer;
  m public.missions; tgt numeric; ps date; n integer;
begin
  select * into med from public.recent_weekly_median(uid);
  dim := extract(day from public.period_end('month', d))::integer;
  for m in select * from public.missions order by code loop
    ps := public.period_start(case m.cadence when 'daily' then 'day' when 'weekly' then 'week' else 'month' end, d);
    if m.cadence = 'daily' then
      select count(*) into n from public.missions x where x.cadence = 'daily' and x.code < m.code;
      continue when n = (extract(doy from d)::integer % 4);
    end if;
    tgt := case
      when m.code = 'w_runs3' then least(7, greatest(2, med.runs))
      when m.code = 'm_days20' then least(dim, greatest(4, round(med.days * dim / 7.0)))
      when m.code = 'w_elev300' then greatest(50, round(med.elev * 1.05 / 50) * 50)
      else case m.rule->>'type'
        when 'runs' then (m.rule->>'target')::numeric
        when 'start_before' then 1
        when 'cheers' then (m.rule->>'target')::numeric
        when 'duration_min' then (m.rule->>'target')::numeric
        when 'distance_vs_avg' then
          case m.cadence when 'weekly' then greatest(5, round(med.km * (m.rule->>'ratio')::numeric / 5) * 5)
                         else greatest(20, round(med.km * dim / 7.0 * (m.rule->>'ratio')::numeric / 10) * 10) end
        when 'elevation' then (m.rule->>'target')::numeric
        when 'elevation_vs_avg' then greatest(200, round(med.elev * dim / 7.0 / 100) * 100)
        when 'segments' then (m.rule->>'target')::numeric
        when 'run_days' then (m.rule->>'target')::numeric
        when 'goal_contribution' then greatest(10, round(med.km * dim / 7.0 * 0.3 / 10) * 10)
        else 1 end
      end;
    insert into public.user_missions (user_id, mission_id, period_start, target)
    values (uid, m.id, ps, tgt) on conflict do nothing;
  end loop;
end $$;

-- 題名に固定の数字が入っていたミッションを、目標に合わせた言い方に
update public.missions set title = '今週走る回数' where code = 'w_runs3';
update public.missions set title = '今月走る日数' where code = 'm_days20';
update public.missions set title = '今週の獲得標高' where code = 'w_elev300';
update public.missions set title = 'チームの区間を1つ走る' where code = 'w_segment';

-- ========== 7. チームを探す・参加申請・全体のチーム順位 ==========
create table if not exists public.league_join_requests (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text check (char_length(message) <= 100),
  status text not null default 'pending' check (status in ('pending','approved','declined','cancelled')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  answered_by uuid references public.profiles(id) on delete set null
);
create unique index if not exists league_join_requests_open on public.league_join_requests (league_id, user_id) where status = 'pending';
alter table public.league_join_requests enable row level security;
revoke all on public.league_join_requests from anon, authenticated;
-- 読み書きは下の関数だけ（本人と管理者）

-- 今週・今月の1人あたり平均距離（3人以上の公開チーム）
create or replace function public.team_ranking(per text default 'week')
returns table (id uuid, name text, area text, member_count integer, avg_km numeric, total_km numeric, rank integer, mine boolean, beginner_welcome boolean)
language plpgsql stable security definer set search_path = '' as $$
declare s date; e date := public.jst_today();
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if per not in ('week','month') then raise exception 'bad_period'; end if;
  s := public.period_start(per, e);
  return query
  with mem as (
    select l.id, l.name, l.area, l.beginner_welcome, count(m.user_id)::integer as n,
           coalesce(sum((select sum(t.distance_m) from public.daily_totals t
                          where t.user_id = m.user_id and t.local_date between s and e)), 0) / 1000 as km
      from public.leagues l join public.league_members m on m.league_id = l.id and m.in_ranking
     where l.is_public
     group by l.id
    having count(m.user_id) >= 3
  )
  select x.id, x.name, x.area, x.n, round(x.km / x.n, 1), round(x.km, 1),
         (rank() over (order by x.km / x.n desc))::integer,
         exists (select 1 from public.league_members mm where mm.league_id = x.id and mm.user_id = auth.uid()),
         x.beginner_welcome
    from mem x
   order by 7, x.name
   limit 200;
end $$;

-- チームの紹介（公開チーム、または自分が入っている・申請中のチーム）
create or replace function public.team_card(lg uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with l as (select * from public.leagues where id = lg),
       own as (select p.id, p.nickname, p.avatar_color, p.avatar_url from l
                 join public.profiles p on p.id = coalesce(l.created_by,
                   (select m.user_id from public.league_members m where m.league_id = lg and m.role = 'owner' limit 1))),
       rk as (select r.rank, r.avg_km from public.team_ranking('week') r where r.id = lg),
       ev as (select e.* from public.league_events e where e.league_id = lg and e.starts_at > now() order by e.starts_at limit 1)
  select jsonb_build_object(
    'id', l.id, 'name', l.name, 'area', l.area, 'description', l.description,
    'member_count', (select count(*) from public.league_members m where m.league_id = lg),
    'max_members', l.max_members, 'join_mode', l.join_mode, 'beginner_welcome', l.beginner_welcome,
    'pace_fast_s', l.pace_fast_s, 'pace_slow_s', l.pace_slow_s, 'owner_message', l.owner_message,
    'owner', (select jsonb_build_object('id', o.id, 'name', o.nickname, 'avatar_color', o.avatar_color, 'avatar_url', o.avatar_url) from own o),
    'week_avg_km', coalesce((select avg_km from rk), round(coalesce((select sum(t.distance_m) from public.daily_totals t
                       join public.league_members m on m.user_id = t.user_id and m.league_id = lg
                      where t.local_date between public.period_start('week', public.jst_today()) and public.jst_today()), 0)
                    / 1000 / greatest(1, (select count(*) from public.league_members m where m.league_id = lg)), 1)),
    'rank', (select rank from rk),
    'next_event', (select jsonb_build_object('title', e.title, 'starts_at', e.starts_at, 'place', e.place,
                     'beginner_ok', e.beginner_ok, 'distance_km', e.distance_km) from ev e),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.nickname, 'avatar_color', p.avatar_color, 'avatar_url', p.avatar_url)
                                order by (m.role = 'owner') desc, m.joined_at)
                          from (select * from public.league_members m where m.league_id = lg order by (m.role = 'owner') desc, m.joined_at limit 12) m
                          join public.profiles p on p.id = m.user_id), '[]'::jsonb),
    'my_status', case when public.is_league_member(lg) then 'member'
                      when exists (select 1 from public.league_join_requests q where q.league_id = lg and q.user_id = auth.uid() and q.status = 'pending') then 'pending' end
  )
  from l
  where l.is_public or public.is_league_member(lg)
     or exists (select 1 from public.league_join_requests q where q.league_id = lg and q.user_id = auth.uid() and q.status = 'pending')
$$;

create or replace function public.team_page(lg uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  return public.team_card(lg);
end $$;

-- 名前・場所・主催の名前で探す
create or replace function public.search_teams(q text default '', beginner boolean default false, open_only boolean default false)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pat text := '%' || replace(replace(coalesce(trim(q), ''), '%', ''), '_', '') || '%';
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  return coalesce((select jsonb_agg(public.team_card(l.id) order by (select count(*) from public.league_members m where m.league_id = l.id) desc)
    from (select l.id from public.leagues l
           left join public.profiles o on o.id = l.created_by
          where l.is_public
            and not public.is_league_member(l.id)
            and (not beginner or l.beginner_welcome)
            and (not open_only or l.join_mode = 'open')
            and (pat = '%%' or l.name ilike pat or l.area ilike pat or o.nickname ilike pat or l.description ilike pat)
          limit 50) l), '[]'::jsonb);
end $$;

-- 初回の設定で答えた走歴とペースから、合いそうなチーム
create or replace function public.recommend_teams(max_rows integer default 3) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles; beginner boolean;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then raise exception 'not_signed_in'; end if;
  beginner := me.run_experience in ('new','under1');
  return coalesce((select jsonb_agg(public.team_card(x.id)) from (
    select l.id from public.leagues l
     where l.is_public and not public.is_league_member(l.id)
       and (select count(*) from public.league_members m where m.league_id = l.id) < l.max_members
     order by
       (beginner and l.beginner_welcome) desc,
       (me.home_area is not null and l.area ilike '%' || me.home_area || '%') desc,
       (me.usual_pace_s is null or l.pace_slow_s is null or l.pace_slow_s + 30 >= me.usual_pace_s) desc,
       (select count(*) from public.league_members m where m.league_id = l.id) desc
     limit least(max_rows, 10)) x), '[]'::jsonb);
end $$;

-- 参加する（すぐ参加できるチーム）か、参加を申請する
create or replace function public.request_join(lg uuid, msg text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.leagues; nick text; rid uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into l from public.leagues where id = lg;
  if l.id is null or not l.is_public then raise exception 'not_found'; end if;
  if public.is_league_member(lg) then return 'member'; end if;
  if (select count(*) from public.league_members where league_id = lg) >= l.max_members then raise exception 'league_full'; end if;
  if l.join_mode = 'open' then
    insert into public.league_members (league_id, user_id) values (lg, auth.uid()) on conflict do nothing;
    return 'member';
  end if;
  insert into public.league_join_requests (league_id, user_id, message) values (lg, auth.uid(), nullif(left(msg, 100), ''))
  on conflict do nothing returning id into rid;
  if rid is not null then
    select nickname into nick from public.profiles where id = auth.uid();
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    select m.user_id, 'join_request', format('%sさんが%sへの参加を申請しました', nick, l.name), nullif(left(msg, 100), ''),
           '/admin?league=' || lg, auth.uid()
      from public.league_members m where m.league_id = lg and m.role in ('owner','admin');
  end if;
  return 'pending';
end $$;

create or replace function public.cancel_join_request(lg uuid) returns void
language sql security definer set search_path = '' as $$
  update public.league_join_requests set status = 'cancelled', answered_at = now()
   where league_id = lg and user_id = auth.uid() and status = 'pending'
$$;

create or replace function public.league_join_requests(lg uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_league_admin(lg) then coalesce((select jsonb_agg(jsonb_build_object(
      'id', q.id, 'user_id', q.user_id, 'name', p.nickname, 'avatar_color', p.avatar_color, 'avatar_url', p.avatar_url,
      'message', q.message, 'experience', p.run_experience, 'created_at', q.created_at) order by q.created_at)
    from public.league_join_requests q join public.profiles p on p.id = q.user_id
   where q.league_id = lg and q.status = 'pending'), '[]'::jsonb) else '[]'::jsonb end
$$;

create or replace function public.answer_join_request(req uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.league_join_requests; l public.leagues;
begin
  select * into q from public.league_join_requests where id = req and status = 'pending' for update;
  if q.id is null then raise exception 'not_found'; end if;
  if not public.is_league_admin(q.league_id) then raise exception 'not_admin'; end if;
  select * into l from public.leagues where id = q.league_id;
  if approve and (select count(*) from public.league_members where league_id = q.league_id) >= l.max_members then
    raise exception 'league_full';
  end if;
  update public.league_join_requests set status = case when approve then 'approved' else 'declined' end,
         answered_at = now(), answered_by = auth.uid() where id = q.id;
  if approve then
    insert into public.league_members (league_id, user_id) values (q.league_id, q.user_id) on conflict do nothing;
    insert into public.notifications (user_id, kind, title, body, link)
    values (q.user_id, 'join_approved', format('%sに参加しました', l.name), 'ランキングとチームのタブにチームが出ます', '/team');
  end if;
end $$;

-- ========== 8. 区間の順位表 ==========
create or replace function public.segment_board(seg uuid, per text default 'all') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare sg public.segments; s date; me uuid := auth.uid();
begin
  select * into sg from public.segments where id = seg;
  if sg.id is null or not public.is_league_member(sg.league_id) then raise exception 'not_found'; end if;
  s := case per when 'month' then public.period_start('month', public.jst_today())
                when 'year' then public.period_start('year', public.jst_today()) else date '2000-01-01' end;
  return (with best as (
      select distinct on (e.user_id) e.user_id, e.elapsed_s, e.started_at
        from public.segment_efforts e
        join public.activities a on a.id = e.activity_id and a.status = 'accepted'
       where e.segment_id = seg and (e.started_at at time zone 'Asia/Tokyo')::date >= s
         and not public.is_blocked_between(me, e.user_id)
       order by e.user_id, e.elapsed_s, e.started_at),
    ranked as (
      select b.*, (rank() over (order by b.elapsed_s, b.started_at))::integer as rk from best b)
    select jsonb_build_object(
      'id', sg.id, 'name', sg.name, 'distance_m', sg.distance_m, 'elevation_gain_m', null,
      'league_name', (select name from public.leagues where id = sg.league_id),
      'route', extensions.st_asgeojson(sg.path)::jsonb,
      'rows', coalesce((select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'name', p.nickname, 'avatar_color', p.avatar_color,
                 'avatar_url', p.avatar_url, 'time', r.elapsed_s, 'rank', r.rk, 'is_me', r.user_id = me, 'at', r.started_at) order by r.rk)
               from ranked r join public.profiles p on p.id = r.user_id), '[]'::jsonb),
      'my_best', (select jsonb_build_object('time', r.elapsed_s, 'rank', r.rk) from ranked r where r.user_id = me)));
end $$;

-- 練習会の一覧に「初心者OK」とペースを足す（元の関数の結果に足す）
create or replace function public.league_events_extra(lg uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_league_member(lg) then coalesce((select jsonb_object_agg(e.id, jsonb_build_object(
      'beginner_ok', e.beginner_ok, 'pace_s', e.pace_s, 'distance_km', e.distance_km))
    from public.league_events e where e.league_id = lg and e.starts_at > now() - interval '1 day'), '{}'::jsonb) else '{}'::jsonb end
$$;

-- ========== 権限 ==========
do $$
declare f text;
begin
  foreach f in array array[
    'public.team_ranking(text)', 'public.team_card(uuid)', 'public.team_page(uuid)', 'public.search_teams(text, boolean, boolean)',
    'public.recommend_teams(integer)', 'public.request_join(uuid, text)', 'public.cancel_join_request(uuid)',
    'public.league_join_requests(uuid)', 'public.answer_join_request(uuid, boolean)', 'public.segment_board(uuid, text)',
    'public.league_events_extra(uuid)', 'public.review_activity(uuid, boolean)', 'public.league_reports(uuid)', 'public.dismiss_report(uuid)']
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array['public.is_rookie(uuid)', 'public.recent_weekly_median(uuid)', 'public.pace_floor(numeric)']
  loop
    execute format('revoke execute on function %s from public, anon', f);
  end loop;
end $$;
