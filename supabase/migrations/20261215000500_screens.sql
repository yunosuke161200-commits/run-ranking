-- 画面用の関数：ミッション（S-30）、チーム（S-41）、マイページ（S-50/51）、フィード（S-20）、期間の締め

alter table public.user_missions add column if not exists claimed_at timestamptz;

-- ========== ミッション ==========
-- 直近4週の1週あたりの距離(km)と標高(m)
create or replace function public.recent_weekly_avg(uid uuid, out km numeric, out elev numeric)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(distance_m), 0) / 1000 / 4, coalesce(sum(elevation_m), 0) / 4
    from public.daily_totals
   where user_id = uid and local_date between public.jst_today() - 28 and public.jst_today() - 1
$$;

-- 今の期間のミッションを割り当てる（まだなければ）
create or replace function public.ensure_missions(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d date := public.jst_today();
  avg_km numeric; avg_elev numeric;
  m public.missions; tgt numeric; ps date; n integer;
begin
  select km, elev into avg_km, avg_elev from public.recent_weekly_avg(uid);
  for m in select * from public.missions order by code loop
    ps := public.period_start(case m.cadence when 'daily' then 'day' when 'weekly' then 'week' else 'month' end, d);
    -- 日替わりは4つの候補から日ごとに3つ
    if m.cadence = 'daily' then
      select count(*) into n from public.missions x where x.cadence = 'daily' and x.code < m.code;
      continue when n = (extract(doy from d)::integer % 4);
    end if;
    tgt := case m.rule->>'type'
      when 'runs' then (m.rule->>'target')::numeric
      when 'start_before' then 1
      when 'cheers' then (m.rule->>'target')::numeric
      when 'duration_min' then (m.rule->>'target')::numeric
      when 'distance_vs_avg' then
        case m.cadence when 'weekly' then greatest(5, round(avg_km * (m.rule->>'ratio')::numeric))
                       else greatest(20, round(avg_km * 4.3 * (m.rule->>'ratio')::numeric / 10) * 10) end
      when 'elevation' then (m.rule->>'target')::numeric
      when 'elevation_vs_avg' then greatest(200, round(avg_elev * 4.3 / 100) * 100)
      when 'segments' then (m.rule->>'target')::numeric
      when 'run_days' then (m.rule->>'target')::numeric
      when 'goal_contribution' then greatest(10, round(avg_km * 4.3 * 0.3 / 10) * 10)
      else 1 end;
    insert into public.user_missions (user_id, mission_id, period_start, target)
    values (uid, m.id, ps, tgt) on conflict do nothing;
  end loop;
end $$;

-- ミッションの進み具合をその場で計算する
create or replace function public.mission_progress(uid uuid, m public.missions, ps date) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare pe date := public.period_end(case m.cadence when 'daily' then 'day' when 'weekly' then 'week' else 'month' end, ps);
begin
  return case m.rule->>'type'
    when 'runs' then (select count(*) from public.activities a where a.user_id = uid and a.status = 'accepted'
                       and a.local_date between ps and pe and a.distance_m >= 1000 and a.duration_s >= 600)
    when 'start_before' then (select count(*) from public.activities a where a.user_id = uid and a.status = 'accepted'
                       and a.local_date between ps and pe
                       and extract(hour from a.started_at at time zone 'Asia/Tokyo') < (m.rule->>'hour')::integer)
    when 'cheers' then (select count(*) from public.cheers c where c.user_id = uid
                       and (c.created_at at time zone 'Asia/Tokyo')::date between ps and pe)
    when 'duration_min' then coalesce((select max(a.duration_s) / 60 from public.activities a where a.user_id = uid
                       and a.status = 'accepted' and a.local_date between ps and pe), 0)
    when 'distance_vs_avg' then coalesce((select round(sum(t.distance_m) / 1000, 1) from public.daily_totals t
                       where t.user_id = uid and t.local_date between ps and pe), 0)
    when 'goal_contribution' then coalesce((select round(sum(t.distance_m) / 1000, 1) from public.daily_totals t
                       where t.user_id = uid and t.local_date between ps and pe), 0)
    when 'elevation' then coalesce((select round(sum(t.elevation_m)) from public.daily_totals t
                       where t.user_id = uid and t.local_date between ps and pe), 0)
    when 'elevation_vs_avg' then coalesce((select round(sum(t.elevation_m)) from public.daily_totals t
                       where t.user_id = uid and t.local_date between ps and pe), 0)
    when 'segments' then (select count(distinct e.segment_id) from public.segment_efforts e
                       where e.user_id = uid and (e.started_at at time zone 'Asia/Tokyo')::date between ps and pe)
    when 'run_days' then (select count(*) from public.daily_totals t where t.user_id = uid
                       and t.local_date between ps and pe and t.run_count > 0)
    else 0 end;
end $$;

create or replace function public.my_missions()
returns table (id bigint, cadence text, code text, title text, xp integer, points integer,
               target numeric, progress numeric, claimed boolean, period_start date)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); d date := public.jst_today();
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  perform public.ensure_missions(uid);
  return query
  select um.id, m.cadence, m.code, m.title, m.xp, m.points, um.target,
         least(public.mission_progress(uid, m, um.period_start), um.target * 10),
         um.claimed_at is not null, um.period_start
    from public.user_missions um join public.missions m on m.id = um.mission_id
   where um.user_id = uid
     and um.period_start = public.period_start(case m.cadence when 'daily' then 'day' when 'weekly' then 'week' else 'month' end, d)
   order by case m.cadence when 'daily' then 0 when 'weekly' then 1 else 2 end, m.code;
end $$;

-- 達成したミッションの報酬を受け取る
create or replace function public.claim_mission(um_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare um public.user_missions; m public.missions;
begin
  select * into um from public.user_missions where id = um_id and user_id = auth.uid() for update;
  if um.id is null then raise exception 'not_found'; end if;
  if um.claimed_at is not null then raise exception 'already_claimed'; end if;
  select * into m from public.missions where id = um.mission_id;
  if public.mission_progress(um.user_id, m, um.period_start) < um.target then raise exception 'not_done'; end if;
  update public.user_missions set claimed_at = now(), completed_at = coalesce(completed_at, now()) where id = um.id;
  perform public.grant_xp(um.user_id, m.xp, 'mission', m.code, public.jst_today());
  perform public.grant_points(um.user_id, m.points, 'mission', m.code);
end $$;

-- 連続して走った日数（今日まだなら昨日まで）
create or replace function public.my_streak() returns integer
language plpgsql stable security definer set search_path = '' as $$
declare d date := public.jst_today(); n integer := 0;
begin
  if not exists (select 1 from public.daily_totals where user_id = auth.uid() and local_date = d and run_count > 0) then
    d := d - 1;
  end if;
  while exists (select 1 from public.daily_totals where user_id = auth.uid() and local_date = d and run_count > 0) loop
    n := n + 1; d := d - 1;
  end loop;
  return n;
end $$;

-- ========== チーム（S-41） ==========
create or replace function public.league_overview(lg uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); d date := public.jst_today(); r jsonb;
begin
  if not public.is_league_member(lg) then raise exception 'not_member'; end if;
  select jsonb_build_object(
    'league', (select jsonb_build_object('id', l.id, 'name', l.name, 'area', l.area, 'description', l.description,
                 'icon_url', l.icon_url, 'invite_code', l.invite_code,
                 'member_count', (select count(*) from public.league_members m where m.league_id = l.id),
                 'my_role', (select m.role from public.league_members m where m.league_id = l.id and m.user_id = me))
               from public.leagues l where l.id = lg),
    'goal', (select jsonb_build_object('title', g.title, 'metric', g.metric, 'target', g.target, 'ends_on', g.ends_on,
                 'reward_points', g.reward_points,
                 'contributions', coalesce((select jsonb_agg(c order by c.value desc) from (
                    select p.nickname as name, p.id = me as is_me, p.avatar_color,
                           case g.metric when 'distance' then sum(t.distance_m) / 1000 when 'elevation' then sum(t.elevation_m)
                                else sum(t.run_count) end as value
                      from public.league_members m join public.profiles p on p.id = m.user_id
                      join public.daily_totals t on t.user_id = m.user_id and t.local_date between g.starts_on and g.ends_on
                     where m.league_id = lg group by p.id) c), '[]'::jsonb))
               from public.league_goals g where g.league_id = lg and d between g.starts_on and g.ends_on
               order by g.ends_on limit 1),
    'battle', (select jsonb_build_object('name', b.name, 'metric', b.metric, 'ends_on', b.ends_on, 'win_points', b.win_points,
                 'teams', (select jsonb_agg(x order by x.name) from (
                    select bt.name, bt.color,
                           exists (select 1 from public.battle_members bm where bm.team_id = bt.id and bm.user_id = me) as mine,
                           (select count(*) from public.battle_members bm where bm.team_id = bt.id) as members,
                           coalesce((select sum(t.distance_m) / 1000 from public.battle_members bm
                                      join public.daily_totals t on t.user_id = bm.user_id and t.local_date between b.starts_on and b.ends_on
                                     where bm.team_id = bt.id), 0) as total_km
                      from public.battle_teams bt where bt.battle_id = b.id) x))
               from public.team_battles b where b.league_id = lg and d between b.starts_on and b.ends_on
               order by b.ends_on limit 1),
    'segments', coalesce((select jsonb_agg(s order by s.name) from (
         select sg.id, sg.name, sg.distance_m,
                (select jsonb_build_object('name', p.nickname, 'time', e.elapsed_s) from public.segment_efforts e
                   join public.profiles p on p.id = e.user_id where e.segment_id = sg.id
                  order by e.elapsed_s, e.started_at limit 1) as king,
                (select jsonb_build_object('time', b.best, 'rank', 1 + (select count(distinct e2.user_id) from public.segment_efforts e2
                          where e2.segment_id = sg.id and e2.elapsed_s < b.best))
                   from (select min(e.elapsed_s) as best from public.segment_efforts e where e.segment_id = sg.id and e.user_id = me) b
                  where b.best is not null) as mine
           from public.segments sg where sg.league_id = lg) s), '[]'::jsonb),
    'checkpoint', (select jsonb_build_object('name', c.name, 'bonus_points', c.bonus_points,
                     'visitors', (select count(*) from public.checkpoint_visits v where v.checkpoint_id = c.id),
                     'visited', exists (select 1 from public.checkpoint_visits v where v.checkpoint_id = c.id and v.user_id = me))
                   from public.checkpoints c where c.league_id = lg and d between c.starts_on and c.ends_on
                   order by c.ends_on limit 1),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.nickname, 'avatar_color', p.avatar_color,
                     'avatar_url', p.avatar_url) order by m.joined_at)
                   from public.league_members m join public.profiles p on p.id = m.user_id where m.league_id = lg), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- ========== マイページ・相手のページ（S-50/51） ==========
create or replace function public.profile_page(uid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); can boolean; p public.profiles; y date := date_trunc('year', public.jst_today())::date;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.blocks where blocker_id = uid and blocked_id = me) then raise exception 'not_found'; end if;
  select * into p from public.profiles where id = uid;
  if p.id is null then raise exception 'not_found'; end if;
  can := public.can_view_activities(uid);
  return jsonb_build_object(
    'id', p.id, 'name', p.nickname, 'avatar_url', p.avatar_url, 'avatar_color', p.avatar_color,
    'is_private', p.is_private, 'level', p.level, 'is_me', uid = me,
    'title', (select c.name from public.cosmetics c where c.id = p.equipped_title),
    'frame', (select c.code from public.cosmetics c where c.id = p.equipped_frame),
    'name_color', (select c.style->>'color' from public.cosmetics c where c.id = p.equipped_color),
    'followers', (select count(*) from public.follows f where f.followee_id = uid and f.status = 'accepted'),
    'following', (select count(*) from public.follows f where f.follower_id = uid and f.status = 'accepted'),
    'leagues', (select count(*) from public.league_members m where m.user_id = uid),
    'follow_status', (select f.status from public.follows f where f.follower_id = me and f.followee_id = uid),
    'can_view', can,
    'year', case when can then (select jsonb_build_object('km', coalesce(sum(distance_m), 0) / 1000,
                      'count', coalesce(sum(run_count), 0), 'elev', coalesce(sum(elevation_m), 0))
                   from public.daily_totals where user_id = uid and local_date >= y) end,
    'hall', case when can then coalesce((select jsonb_agg(h order by h.period_start desc) from (
                   select r.rank, r.period, r.period_start, r.metric, r.scope,
                          coalesce(l.name, 'フォロー中') as place
                     from public.period_results r left join public.leagues l on l.id = r.league_id
                    where r.user_id = uid and r.rank <= 3 and r.period <> 'day'
                      and (r.scope = 'league' or r.owner_id = uid)
                    order by r.period_start desc limit 10) h), '[]'::jsonb) end,
    'recent', case when can then coalesce((select jsonb_agg(a order by a.started_at desc) from (
                   select x.id, x.started_at, x.distance_m, x.duration_s, x.status from public.activities x
                    where x.user_id = uid and (x.status = 'accepted' or uid = me)
                    order by x.started_at desc limit 5) a), '[]'::jsonb) end,
    'points', case when uid = me then p.points end,
    'xp', case when uid = me then p.xp end,
    'home_mask_m', case when uid = me then p.home_mask_m end,
    'equipped_frame', case when uid = me then p.equipped_frame end
  );
end $$;

-- ========== フィード（S-20） ==========
create or replace function public.feed(before timestamptz default null, max_rows integer default 30)
returns table (id uuid, user_id uuid, nickname text, avatar_color smallint, avatar_url text,
               started_at timestamptz, distance_m numeric, duration_s integer, elevation_gain_m numeric,
               check_kind text, likes bigint, comments bigint, liked boolean)
language sql stable security definer set search_path = '' as $$
  select a.id, a.user_id, p.nickname, p.avatar_color, p.avatar_url, a.started_at, a.distance_m, a.duration_s,
         a.elevation_gain_m, a.check_kind,
         (select count(*) from public.cheers c where c.activity_id = a.id and c.comment is null),
         (select count(*) from public.cheers c where c.activity_id = a.id and c.comment is not null),
         exists (select 1 from public.cheers c where c.activity_id = a.id and c.user_id = auth.uid() and c.comment is null)
    from public.activities a join public.profiles p on p.id = a.user_id
   where a.status = 'accepted' and a.started_at < coalesce(before, now() + interval '1 day')
     and a.started_at > now() - interval '60 days'
     and public.can_view_activities(a.user_id)
   order by a.started_at desc
   limit least(max_rows, 50)
$$;

-- ========== 期間の締め（毎日0:15。確定後3日間は直す） ==========
create or replace function public.finalize_periods(for_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d date := coalesce(for_date, public.jst_today() - 1);
  per text; met text; s date; e date; lg uuid; u uuid; k integer;
begin
  for k in 0..3 loop  -- 前日から4日前まで（遅れて届いた記録を反映）
    foreach per in array array['day','week','month','year'] loop
      e := public.period_end(per, d - k);
      continue when e <> d - k;     -- その日に終わった期間だけ
      s := public.period_start(per, d - k);
      foreach met in array array['distance','elevation','count'] loop
        -- リーグ
        for lg in select id from public.leagues loop
          delete from public.period_results where scope = 'league' and league_id = lg and period = per and period_start = s and metric = met;
          insert into public.period_results (scope, league_id, period, period_start, metric, user_id, rank, value)
          select 'league', lg, per, s, met, x.uid, x.rk, x.v from (
            select m.user_id as uid,
                   case met when 'distance' then sum(t.distance_m) when 'elevation' then sum(t.elevation_m) else sum(t.run_count) end as v,
                   rank() over (order by case met when 'distance' then sum(t.distance_m) when 'elevation' then sum(t.elevation_m) else sum(t.run_count) end desc,
                                max(t.last_end_at) asc) as rk
              from public.league_members m
              join public.daily_totals t on t.user_id = m.user_id and t.local_date between s and e
             where m.league_id = lg and m.in_ranking
             group by m.user_id) x where x.v > 0;
        end loop;
        -- フォロー中（自分の順位だけ残す）
        if per <> 'day' then
          for u in select distinct user_id from public.daily_totals where local_date between s and e loop
            delete from public.period_results where scope = 'following' and owner_id = u and period = per and period_start = s and metric = met;
            insert into public.period_results (scope, owner_id, period, period_start, metric, user_id, rank, value)
            select 'following', u, per, s, met, u, x.rk, x.v from (
              select y.uid, y.v, rank() over (order by y.v desc, y.last_end asc) as rk from (
                select t.user_id as uid,
                       case met when 'distance' then sum(t.distance_m) when 'elevation' then sum(t.elevation_m) else sum(t.run_count) end as v,
                       max(t.last_end_at) as last_end
                  from public.daily_totals t
                 where t.local_date between s and e
                   and (t.user_id = u or t.user_id in (select f.followee_id from public.follows f where f.follower_id = u and f.status = 'accepted'))
                 group by t.user_id) y) x
             where x.uid = u and x.v > 0;
          end loop;
        end if;
      end loop;
    end loop;
  end loop;
  -- 90日を過ぎたルートを消す
  delete from public.activity_routes where expires_at < now();
  -- 7日放置された保留は反映する
  update public.activities set status = 'accepted', status_reason = 'auto_after_7days'
   where status = 'pending' and created_at < now() - interval '7 days';
end $$;

revoke execute on function public.ensure_missions(uuid), public.mission_progress(uuid, public.missions, date),
  public.recent_weekly_avg(uuid), public.finalize_periods(date) from public, anon, authenticated;
grant execute on function public.my_missions(), public.claim_mission(bigint), public.my_streak(),
  public.league_overview(uuid), public.profile_page(uuid), public.feed(timestamptz, integer) to authenticated;
