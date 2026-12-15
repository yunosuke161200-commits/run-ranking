-- 区間タイム・チェックポイント・共通目標とチーム戦の報酬・招待ポイント・通知
-- （画面はあったが、サーバー側の計算がなかった部分）

-- ========== 記録の取り込み：ルートの時刻を受け取る ==========
-- route は GeoJSON の LineString。各点は [経度, 緯度] か [経度, 緯度, 開始からの秒数]
-- 秒数があるときだけ区間タイムを計算する。保存するのは2次元の線だけ
create or replace function public.ingest_activity(
  p_source text, p_source_id text, p_started_at timestamptz, p_ended_at timestamptz,
  p_distance_m numeric, p_elevation_gain_m numeric default 0,
  p_avg_cadence smallint default null, p_avg_hr smallint default null, p_steps integer default null,
  p_is_manual boolean default false, p_max_speed_run_s integer default 0, p_route jsonb default null)
returns public.activities
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  act public.activities;
  dur integer := extract(epoch from p_ended_at - p_started_at)::integer;
  pace numeric;                 -- 秒/km
  st text := 'accepted'; why text; kind text := 'full';
  rhr smallint; dup public.activities;
  route extensions.geometry; flat extensions.geometry; mask_m integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_source not in ('healthkit','health_connect','coros') then raise exception 'bad_source'; end if;

  select * into act from public.activities where source = p_source and source_id = p_source_id;
  if act.id is not null then return act; end if;

  pace := case when p_distance_m > 0 then dur / (p_distance_m / 1000) else null end;
  if p_avg_cadence is null and p_avg_hr is null and p_steps is null then kind := 'simple'; end if;
  select resting_hr, home_mask_m into rhr, mask_m from public.profiles where id = uid;

  if p_is_manual then st := 'excluded'; why := 'manual';
  elsif pace is not null and p_distance_m >= 200 and (pace < 150 or coalesce(p_max_speed_run_s,0) >= 60) then
    st := 'excluded'; why := 'pace';
  elsif kind = 'full' and pace is not null and pace < 420 and p_avg_cadence is not null and p_avg_cadence < 120 then
    st := 'excluded'; why := 'cadence';
  elsif kind = 'full' and pace is not null and pace < 300 and p_avg_hr is not null
        and p_avg_hr < coalesce(rhr + 20, 100) then
    st := 'pending'; why := 'heart_rate';
  end if;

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
    distance_m, elevation_gain_m, avg_cadence, avg_hr, steps, is_manual, check_kind, status, status_reason)
  values (uid, p_source, p_source_id, p_started_at, p_ended_at, (p_started_at at time zone 'Asia/Tokyo')::date,
    dur, p_distance_m, coalesce(p_elevation_gain_m, 0), p_avg_cadence, p_avg_hr, p_steps, p_is_manual, kind, st, why)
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

-- ========== 区間タイムとチェックポイントの判定 ==========
create or replace function public.match_route(act public.activities, route extensions.geometry) returns void
language plpgsql security definer set search_path = '' as $$
declare
  pts extensions.geometry[]; cum float8[]; n integer; i integer; j integer;
  sg record; cp record; best integer; t integer; d float8;
  ds float8[]; de float8[]; prev_best integer; prev_king record;
  timed boolean := extensions.st_ndims(route) >= 3;
  g extensions.geography := extensions.st_force2d(route)::extensions.geography;
begin
  -- チェックポイント：期間中にスポットの半径内を通ったら1回だけボーナス
  for cp in
    select c.* from public.checkpoints c
      join public.league_members m on m.league_id = c.league_id and m.user_id = act.user_id
     where act.local_date between c.starts_on and c.ends_on
       and extensions.st_dwithin(g, c.location, c.radius_m)
       and not exists (select 1 from public.checkpoint_visits v where v.checkpoint_id = c.id and v.user_id = act.user_id)
  loop
    insert into public.checkpoint_visits (checkpoint_id, user_id, activity_id, visited_at)
    values (cp.id, act.user_id, act.id, act.started_at) on conflict do nothing;
    perform public.grant_points(act.user_id, cp.bonus_points, 'checkpoint', cp.id::text);
    insert into public.notifications (user_id, kind, title, body, link)
    values (act.user_id, 'checkpoint', format('%s を通りました', cp.name), format('ボーナス %spt', cp.bonus_points), '/activity/' || act.id);
  end loop;

  if not timed then return; end if;

  -- 区間タイム：始点の30m以内から終点の30m以内まで、区間の距離の0.8〜1.3倍の道のりで走ったもの
  select array_agg(dp.geom order by dp.path) into pts from extensions.st_dumppoints(route) dp;
  n := coalesce(array_length(pts, 1), 0);
  if n < 2 then return; end if;
  cum := array[0::float8];
  for i in 2..n loop
    cum := cum || (cum[i - 1] + extensions.st_distance(
      extensions.st_force2d(pts[i - 1])::extensions.geography, extensions.st_force2d(pts[i])::extensions.geography));
  end loop;

  for sg in
    select s.* from public.segments s
      join public.league_members m on m.league_id = s.league_id and m.user_id = act.user_id
  loop
    best := null;
    ds := array[]::float8[]; de := array[]::float8[];
    for i in 1..n loop
      ds := ds || extensions.st_distance(extensions.st_force2d(pts[i])::extensions.geography, sg.start_point);
      de := de || extensions.st_distance(extensions.st_force2d(pts[i])::extensions.geography, sg.end_point);
    end loop;
    for i in 1..n loop
      -- 始点に一番近づいた点から数える
      continue when ds[i] > 30 or (i > 1 and ds[i - 1] < ds[i]) or (i < n and ds[i + 1] < ds[i]);
      for j in i + 1..n loop
        d := cum[j] - cum[i];
        exit when d > sg.distance_m * 1.3;
        if d >= sg.distance_m * 0.8 and de[j] <= 30 then
          -- 終点に一番近づいた点まで進める
          while j < n and de[j + 1] < de[j] loop j := j + 1; end loop;
          t := round(extensions.st_z(pts[j]) - extensions.st_z(pts[i]));
          if t > 0 and (best is null or t < best) then best := t; end if;
          exit;
        end if;
      end loop;
    end loop;
    continue when best is null;

    select min(e.elapsed_s) into prev_best from public.segment_efforts e where e.segment_id = sg.id and e.user_id = act.user_id;
    select e.user_id, e.elapsed_s into prev_king from public.segment_efforts e where e.segment_id = sg.id
      order by e.elapsed_s, e.started_at limit 1;

    insert into public.segment_efforts (segment_id, activity_id, user_id, elapsed_s, started_at)
    values (sg.id, act.id, act.user_id, best, act.started_at) on conflict do nothing;

    if prev_king.user_id is not null and prev_king.user_id <> act.user_id and best < prev_king.elapsed_s then
      insert into public.notifications (user_id, kind, title, body, link, actor_id)
      values (prev_king.user_id, 'segment_king_lost',
              format('%s の区間王を奪われました', sg.name),
              format('%sさんが %s:%s で走りました', (select nickname from public.profiles where id = act.user_id),
                     best / 60, lpad((best % 60)::text, 2, '0')),
              '/activity/' || act.id, act.user_id);
      insert into public.notifications (user_id, kind, title, body, link)
      values (act.user_id, 'segment_king', format('%s の区間王になりました', sg.name),
              format('%s:%s', best / 60, lpad((best % 60)::text, 2, '0')), '/activity/' || act.id);
    elsif prev_best is not null and best < prev_best then
      insert into public.notifications (user_id, kind, title, body, link)
      values (act.user_id, 'segment_pb', format('%s で自己ベスト', sg.name),
              format('%s:%s（%s秒更新）', best / 60, lpad((best % 60)::text, 2, '0'), prev_best - best), '/activity/' || act.id);
    end if;
  end loop;
end $$;

-- 管理者が承認した保留の記録にも、区間とスポットを当てる
create or replace function public.review_activity(act uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.activities; r extensions.geometry;
begin
  select * into a from public.activities where id = act;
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

-- ========== 区間の登録（管理者が自分のルートから切り出す） ==========
create or replace function public.create_segment(lg uuid, seg_name text, act uuid, from_m numeric, to_m numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r extensions.geometry; len float8; part extensions.geometry; sid uuid;
begin
  if not public.is_league_admin(lg) then raise exception 'not_admin'; end if;
  select raw_route::extensions.geometry into r from public.activity_routes where activity_id = act and user_id = auth.uid();
  if r is null then raise exception 'no_route'; end if;
  len := extensions.st_length(r::extensions.geography);
  if to_m - from_m < 200 then raise exception 'too_short'; end if;
  part := extensions.st_linesubstring(r, greatest(0, from_m / len), least(1, to_m / len));
  insert into public.segments (league_id, name, start_point, end_point, path, distance_m, created_by)
  values (lg, left(seg_name, 30), extensions.st_startpoint(part)::extensions.geography, extensions.st_endpoint(part)::extensions.geography,
          part::extensions.geography, round(extensions.st_length(part::extensions.geography)::numeric, 1), auth.uid())
  returning id into sid;
  return sid;
end $$;

-- ========== チーム戦（チームとメンバーをまとめて作る） ==========
-- teams: [{"name":"チーム堤防","color":"#1F7FC4","members":["uuid",...]}, ...]
create or replace function public.create_battle(lg uuid, b_name text, b_metric text, b_starts date, b_ends date, b_points integer, teams jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare bid uuid; tid uuid; t jsonb; u text;
begin
  if not public.is_league_admin(lg) then raise exception 'not_admin'; end if;
  if jsonb_array_length(teams) < 2 then raise exception 'need_two_teams'; end if;
  insert into public.team_battles (league_id, name, metric, starts_on, ends_on, win_points)
  values (lg, left(b_name, 30), b_metric, b_starts, b_ends, least(greatest(b_points, 0), 1000)) returning id into bid;
  for t in select * from jsonb_array_elements(teams) loop
    insert into public.battle_teams (battle_id, name, color) values (bid, left(t->>'name', 20), coalesce(t->>'color', '#0B7F73'))
    returning id into tid;
    for u in select * from jsonb_array_elements_text(t->'members') loop
      if exists (select 1 from public.league_members m where m.league_id = lg and m.user_id = u::uuid) then
        insert into public.battle_members (team_id, battle_id, user_id) values (tid, bid, u::uuid) on conflict do nothing;
      end if;
    end loop;
  end loop;
  insert into public.notifications (user_id, kind, title, body, link)
  select bm.user_id, 'battle_start', format('%s が始まります', b_name),
         format('あなたは%s。%s〜%s', bt.name, to_char(b_starts, 'FMMM/FMDD'), to_char(b_ends, 'FMMM/FMDD')), '/team'
    from public.battle_members bm join public.battle_teams bt on bt.id = bm.team_id where bm.battle_id = bid;
  return bid;
end $$;

-- ========== 通報は、通報した人と相手が両方いるリーグの管理者に届ける ==========
create or replace function public.before_report_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  if new.league_id is null then
    owner := case new.target_type
      when 'activity' then (select user_id from public.activities where id = new.target_id)
      when 'cheer' then (select user_id from public.cheers where id = new.target_id)
      else new.target_id end;
    select a.league_id into new.league_id from public.league_members a
      join public.league_members b on b.league_id = a.league_id and b.user_id = new.reporter_id
     where a.user_id = owner limit 1;
  end if;
  return new;
end $$;
drop trigger if exists reports_before_insert on public.reports;
create trigger reports_before_insert before insert on public.reports
  for each row execute function public.before_report_insert();

-- 管理者向け：開いている通報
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
       and r.id = (select r3.id from public.reports r3 where r3.target_id = r.target_id and r3.status = 'open' order by r3.created_at limit 1)
  ) x), '[]'::jsonb) else '[]'::jsonb end
$$;

create or replace function public.dismiss_report(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  select * into r from public.reports where id = rid;
  if r.id is null or not public.is_league_admin(r.league_id) then raise exception 'not_admin'; end if;
  update public.reports set status = 'dismissed' where target_id = r.target_id and status = 'open';
end $$;

-- ========== 招待：参加されたら招待した人に100pt。管理者と招待した人に知らせる ==========
create or replace function public.after_member_join() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lname text; nick text;
begin
  select name into lname from public.leagues where id = new.league_id;
  select nickname into nick from public.profiles where id = new.user_id;
  if new.invited_by is not null and new.invited_by <> new.user_id
     and exists (select 1 from public.league_members m where m.league_id = new.league_id and m.user_id = new.invited_by) then
    perform public.grant_points(new.invited_by, 100, 'invite', new.league_id::text || ':' || new.user_id::text);
  end if;
  insert into public.notifications (user_id, kind, title, body, link, actor_id)
  select m.user_id, 'joined', format('%sさんが%sに参加しました', nick, lname),
         case when m.user_id = new.invited_by then '招待した仲間が参加しました。100pt を受け取りました' else 'ひとこと「ようこそ」を送りましょう' end,
         '/user/' || new.user_id, new.user_id
    from public.league_members m
   where m.league_id = new.league_id and m.user_id <> new.user_id;
  return new;
end $$;
drop trigger if exists league_members_after_insert on public.league_members;
create trigger league_members_after_insert after insert on public.league_members
  for each row when (new.role <> 'owner') execute function public.after_member_join();

-- ========== 応援とフォローの通知 ==========
create or replace function public.after_cheer_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.activities; nick text;
begin
  select * into a from public.activities where id = new.activity_id;
  if a.user_id = new.user_id then return new; end if;
  select nickname into nick from public.profiles where id = new.user_id;
  if new.comment is not null then
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    values (a.user_id, 'comment', format('%sさんがひとことを送りました', nick), format('「%s」', new.comment), '/activity/' || a.id, new.user_id);
  else
    -- いいねは記録ごとに1件にまとめる（未読のものを上書き）
    delete from public.notifications where user_id = a.user_id and kind = 'cheer' and link = '/activity/' || a.id and read_at is null;
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    select a.user_id, 'cheer',
           case when cnt > 1 then format('%sさんほか%s人が応援しました', nick, cnt - 1) else format('%sさんが応援しました', nick) end,
           format('%s %skm', to_char(a.started_at at time zone 'Asia/Tokyo', 'FMMM/FMDD'), round(a.distance_m / 1000, 1)),
           '/activity/' || a.id, new.user_id
      from (select count(*) as cnt from public.cheers c where c.activity_id = a.id and c.comment is null) x;
  end if;
  return new;
end $$;
drop trigger if exists cheers_after_insert on public.cheers;
create trigger cheers_after_insert after insert on public.cheers
  for each row execute function public.after_cheer_insert();

create or replace function public.after_follow_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nick text;
begin
  if tg_op = 'INSERT' then
    select nickname into nick from public.profiles where id = new.follower_id;
    insert into public.notifications (user_id, kind, title, link, actor_id)
    values (new.followee_id, case new.status when 'pending' then 'follow_request' else 'follow' end,
            case new.status when 'pending' then format('%sさんからフォロー申請', nick) else format('%sさんにフォローされました', nick) end,
            '/user/' || new.follower_id, new.follower_id);
  elsif old.status = 'pending' and new.status = 'accepted' then
    select nickname into nick from public.profiles where id = new.followee_id;
    insert into public.notifications (user_id, kind, title, link, actor_id)
    values (new.follower_id, 'follow', format('%sさんがフォロー申請を承認しました', nick), '/user/' || new.followee_id, new.followee_id);
    delete from public.notifications where user_id = new.followee_id and kind = 'follow_request' and actor_id = new.follower_id;
  end if;
  return new;
end $$;
drop trigger if exists follows_after_change on public.follows;
create trigger follows_after_change after insert or update of status on public.follows
  for each row execute function public.after_follow_change();

-- ========== 抜いた・抜かれた（今週の距離、リーグごと） ==========
create or replace function public.notify_overtakes(uid uuid, added_m numeric, d date) returns void
language plpgsql security definer set search_path = '' as $$
declare ws date := public.period_start('week', public.jst_today()); lg record; mine numeric; before numeric; o record; nick text;
begin
  if d < ws or added_m <= 0 then return; end if;
  select nickname into nick from public.profiles where id = uid;
  mine := coalesce((select sum(distance_m) from public.daily_totals where user_id = uid and local_date >= ws), 0);
  before := mine - added_m;
  for lg in select m.league_id, l.name from public.league_members m join public.leagues l on l.id = m.league_id
             where m.user_id = uid and m.in_ranking loop
    for o in
      select m.user_id, sum(t.distance_m) as km from public.league_members m
        join public.daily_totals t on t.user_id = m.user_id and t.local_date >= ws
       where m.league_id = lg.league_id and m.in_ranking and m.user_id <> uid
       group by m.user_id having sum(t.distance_m) >= before and sum(t.distance_m) < mine
       order by sum(t.distance_m) desc
    loop
      -- 同じ相手への知らせは1日1回まで
      if not exists (select 1 from public.notifications n where n.user_id = o.user_id and n.kind = 'overtaken'
                     and n.actor_id = uid and n.created_at > now() - interval '1 day') then
        insert into public.notifications (user_id, kind, title, body, link, actor_id)
        values (o.user_id, 'overtaken', format('%sさんに抜かれました', nick),
                format('%sの今週の距離。差は%skm', lg.name, round((mine - o.km) / 1000, 1)), '/', uid);
      end if;
    end loop;
    -- 自分には一番上で抜いた人だけ
    select m.user_id, p.nickname, sum(t.distance_m) as km into o from public.league_members m
      join public.profiles p on p.id = m.user_id
      join public.daily_totals t on t.user_id = m.user_id and t.local_date >= ws
     where m.league_id = lg.league_id and m.in_ranking and m.user_id <> uid
     group by m.user_id, p.nickname having sum(t.distance_m) >= before and sum(t.distance_m) < mine
     order by sum(t.distance_m) desc limit 1;
    if o.user_id is not null then
      insert into public.notifications (user_id, kind, title, body, link, actor_id)
      values (uid, 'overtook', format('%sさんを抜きました', o.nickname), format('%sの今週の距離', lg.name), '/', o.user_id);
    end if;
  end loop;
end $$;

create or replace function public.after_activity_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE','DELETE') then perform public.recompute_daily_total(old.user_id, old.local_date); end if;
  if tg_op in ('INSERT','UPDATE') then perform public.recompute_daily_total(new.user_id, new.local_date); end if;
  if tg_op <> 'DELETE' and new.status = 'accepted' and (tg_op = 'INSERT' or old.status <> 'accepted') then
    perform public.notify_overtakes(new.user_id, new.distance_m, new.local_date);
    perform public.check_goal_progress(new.user_id);
  end if;
  return null;
end $$;

-- ========== 共通目標：達成で全員にポイント、残り2割で追い込みの知らせ ==========
alter table public.league_goals add column if not exists near_notified_at timestamptz;

create or replace function public.goal_total(g public.league_goals) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(case g.metric when 'distance' then sum(t.distance_m) / 1000 when 'elevation' then sum(t.elevation_m)
                  else sum(t.run_count) end, 0)
    from public.league_members m join public.daily_totals t on t.user_id = m.user_id and t.local_date between g.starts_on and g.ends_on
   where m.league_id = g.league_id
$$;

create or replace function public.check_goal_progress(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.league_goals; total numeric; unit text; d date := public.jst_today();
begin
  for g in select x.* from public.league_goals x join public.league_members m on m.league_id = x.league_id and m.user_id = uid
            where d between x.starts_on and x.ends_on and x.achieved_at is null loop
    total := public.goal_total(g);
    unit := case g.metric when 'distance' then 'km' when 'elevation' then 'm' else '回' end;
    if total >= g.target then
      update public.league_goals set achieved_at = now() where id = g.id;
      perform public.grant_points(m.user_id, g.reward_points, 'goal', g.id::text)
         from public.league_members m where m.league_id = g.league_id;
      insert into public.notifications (user_id, kind, title, body, link)
      select m.user_id, 'goal_done', format('%sを達成しました', g.title), format('全員に %spt', g.reward_points), '/team'
        from public.league_members m where m.league_id = g.league_id;
    elsif total >= g.target * 0.8 and g.near_notified_at is null then
      update public.league_goals set near_notified_at = now() where id = g.id;
      insert into public.notifications (user_id, kind, title, body, link)
      select m.user_id, 'goal_near', format('%sまであと%s%s', g.title, round(g.target - total), unit),
             format('達成するとチーム全員に%spt。残り%s日', g.reward_points, g.ends_on - d + 1), '/team'
        from public.league_members m where m.league_id = g.league_id;
    end if;
  end loop;
end $$;

-- ========== 期間の締め：チーム戦の勝敗と、先週・先月・去年の結果の知らせ ==========
alter table public.team_battles add column if not exists settled_at timestamptz;

create or replace function public.settle_and_notify(for_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare d date := coalesce(for_date, public.jst_today() - 1); b public.team_battles; win uuid; per text; s date; r record; lbl text;
begin
  -- 前日に終わったチーム戦
  for b in select * from public.team_battles where ends_on <= d and settled_at is null loop
    select x.id into win from (
      select bt.id,
             coalesce(sum(t.distance_m), 0) / case when b.metric = 'avg' then greatest(count(distinct bm.user_id), 1) else 1 end as score
        from public.battle_teams bt
        left join public.battle_members bm on bm.team_id = bt.id
        left join public.daily_totals t on t.user_id = bm.user_id and t.local_date between b.starts_on and b.ends_on
       where bt.battle_id = b.id group by bt.id order by score desc limit 1) x;
    update public.team_battles set settled_at = now() where id = b.id;
    perform public.grant_points(bm.user_id, b.win_points, 'battle', b.id::text) from public.battle_members bm where bm.team_id = win;
    insert into public.notifications (user_id, kind, title, body, link)
    select bm.user_id, 'battle_end',
           case when bm.team_id = win then format('%s はあなたのチームの勝ち', b.name) else format('%s が終わりました', b.name) end,
           case when bm.team_id = win then format('チーム全員に %spt', b.win_points) else '次の対抗戦で取り返しましょう' end, '/team'
      from public.battle_members bm where bm.battle_id = b.id;
  end loop;

  -- 前日で終わった週・月・年の、リーグでの距離の順位を本人に知らせる
  foreach per in array array['week','month','year'] loop
    continue when public.period_end(per, d) <> d;
    s := public.period_start(per, d);
    lbl := case per when 'week' then '先週' when 'month' then format('%s月', extract(month from d)) else format('%s年', extract(year from d)) end;
    for r in select pr.user_id, pr.rank, pr.value, l.name,
                    (select count(*) from public.period_results x where x.league_id = pr.league_id and x.period = per
                       and x.period_start = s and x.metric = 'distance') as runners
               from public.period_results pr join public.leagues l on l.id = pr.league_id
              where pr.scope = 'league' and pr.period = per and pr.period_start = s and pr.metric = 'distance' loop
      insert into public.notifications (user_id, kind, title, body, link)
      values (r.user_id, 'period_result', format('%sは%sで%s位でした', lbl, r.name, r.rank),
              format('%s人中%s位・%skm', r.runners, r.rank, round(r.value / 1000, 1)), '/results');
    end loop;
  end loop;
end $$;

select cron.unschedule('finalize-periods');
select cron.schedule('finalize-periods', '15 15 * * *', $cron$select public.finalize_periods(); select public.settle_and_notify();$cron$);

-- ========== 過去の結果（S-31） ==========
create or replace function public.my_results(per text, met text default 'distance', max_rows integer default 12) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select r.scope, r.league_id, r.owner_id, r.period_start, r.rank, r.value
      from public.period_results r
     where r.user_id = auth.uid() and r.period = per and r.metric = met
       and ((r.scope = 'league' and public.is_league_member(r.league_id)) or (r.scope = 'following' and r.owner_id = auth.uid()))
  ), starts as (
    select distinct period_start from mine order by period_start desc limit least(max_rows, 52)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'period_start', s.period_start,
    'places', (select jsonb_agg(jsonb_build_object(
        'scope', m.scope, 'league_id', m.league_id, 'name', coalesce(l.name, 'フォロー中'),
        'rank', m.rank, 'value', m.value,
        'runners', case when m.scope = 'league' then (select count(*) from public.period_results x
                    where x.scope = 'league' and x.league_id = m.league_id and x.period = per and x.metric = met
                      and x.period_start = m.period_start) end,
        'top', case when m.scope = 'league' then (select jsonb_agg(jsonb_build_object('name', p.nickname, 'avatar_color', p.avatar_color,
                    'rank', x.rank, 'value', x.value, 'is_me', x.user_id = auth.uid()) order by x.rank)
                    from public.period_results x join public.profiles p on p.id = x.user_id
                   where x.scope = 'league' and x.league_id = m.league_id and x.period = per and x.metric = met
                     and x.period_start = m.period_start and x.rank <= 3) end
      ) order by m.scope, l.name)
      from mine m left join public.leagues l on l.id = m.league_id where m.period_start = s.period_start)
  ) order by s.period_start desc), '[]'::jsonb)
  from starts s
$$;

-- ========== 内部用は端末から呼べない。画面用だけ許可 ==========
revoke execute on function public.match_route(public.activities, extensions.geometry), public.notify_overtakes(uuid, numeric, date),
  public.check_goal_progress(uuid), public.goal_total(public.league_goals), public.settle_and_notify(date),
  public.after_member_join(), public.after_cheer_insert(), public.after_follow_change(), public.before_report_insert()
  from public, anon, authenticated;
grant execute on function public.create_segment(uuid, text, uuid, numeric, numeric),
  public.create_battle(uuid, text, text, date, date, integer, jsonb),
  public.league_reports(uuid), public.dismiss_report(uuid), public.my_results(text, text, integer)
  to authenticated;
