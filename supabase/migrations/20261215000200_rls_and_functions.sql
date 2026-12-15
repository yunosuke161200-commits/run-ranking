-- 権限（RLS）と、集計・取り込みの関数
-- 「誰がどの記録を見られるか」はここで決める（基本設計書 3-2、詳細設計書 5章）

-- ========== 共通の判定 ==========
create or replace function public.jst_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Tokyo')::date $$;

create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
                 where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

create or replace function public.is_league_member(lg uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.league_members where league_id = lg and user_id = auth.uid())
$$;

create or replace function public.is_league_admin(lg uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.league_members
                 where league_id = lg and user_id = auth.uid() and role in ('owner','admin'))
$$;

-- ownerの記録を今の利用者が見られるか
create or replace function public.can_view_activities(owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select owner = auth.uid()
    or (
      not public.is_blocked_between(owner, auth.uid())
      and (
        exists (select 1 from public.follows
                where follower_id = auth.uid() and followee_id = owner and status = 'accepted')
        or exists (select 1 from public.league_members o
                   join public.league_members me on me.league_id = o.league_id and me.user_id = auth.uid()
                   where o.user_id = owner and o.in_ranking)
      )
    )
$$;

-- ========== 全テーブルでRLSを有効に ==========
do $$
declare t text;
begin
  foreach t in array array['profiles','push_tokens','data_sources','follows','blocks','leagues','league_members',
    'activities','activity_routes','daily_totals','period_results','segments','segment_efforts','team_battles',
    'battle_teams','battle_members','league_goals','checkpoints','checkpoint_visits','cheers','reports',
    'missions','user_missions','xp_events','point_events','cosmetics','user_cosmetics','notifications']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ========== 利用者 ==========
create policy profiles_select on public.profiles for select to authenticated
  using (not exists (select 1 from public.blocks b where b.blocker_id = profiles.id and b.blocked_id = auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- レベル・経験値・ポイントは本人でも書き換えられない
revoke insert, update, delete on public.profiles from authenticated;
grant update (nickname, avatar_url, avatar_color, is_private, home_mask_m, resting_hr,
              equipped_frame, equipped_color, equipped_title, onboarded) on public.profiles to authenticated;

create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy data_sources_own on public.data_sources for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- COROSのトークンは端末に返さない
revoke select, update on public.data_sources from authenticated;
grant select (id, user_id, kind, last_synced_at, created_at) on public.data_sources to authenticated;
grant update (last_synced_at) on public.data_sources to authenticated;

-- ========== つながり ==========
create policy follows_select on public.follows for select to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());
create policy follows_insert on public.follows for insert to authenticated
  with check (follower_id = auth.uid());
create policy follows_approve on public.follows for update to authenticated
  using (followee_id = auth.uid()) with check (followee_id = auth.uid() and status = 'accepted');
create policy follows_delete on public.follows for delete to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());
revoke update on public.follows from authenticated;
grant update (status) on public.follows to authenticated;

create policy blocks_own on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

create policy leagues_select on public.leagues for select to authenticated using (public.is_league_member(id));
create policy leagues_insert on public.leagues for insert to authenticated with check (created_by = auth.uid());
create policy leagues_update on public.leagues for update to authenticated
  using (public.is_league_admin(id)) with check (public.is_league_admin(id));
create policy leagues_delete on public.leagues for delete to authenticated
  using (exists (select 1 from public.league_members m where m.league_id = id and m.user_id = auth.uid() and m.role = 'owner'));
revoke update on public.leagues from authenticated;
grant update (name, area, description, icon_url, max_members) on public.leagues to authenticated;

create policy lm_select on public.league_members for select to authenticated using (public.is_league_member(league_id));
create policy lm_update on public.league_members for update to authenticated
  using (user_id = auth.uid() or public.is_league_admin(league_id));
create policy lm_delete on public.league_members for delete to authenticated
  using (user_id = auth.uid() or public.is_league_admin(league_id));
revoke insert on public.league_members from authenticated;   -- 参加は join_league() から
revoke update on public.league_members from authenticated;
grant update (in_ranking, role) on public.league_members to authenticated;

-- 役割を変えられるのは管理者だけ。作成者の役割は変えられない
create or replace function public.check_member_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role then
    if auth.uid() is not null and not public.is_league_admin(new.league_id) then raise exception 'not_admin'; end if;
    if old.role = 'owner' or new.role = 'owner' then raise exception 'owner_fixed'; end if;
  end if;
  if new.in_ranking is distinct from old.in_ranking and auth.uid() is not null and new.user_id <> auth.uid() then
    raise exception 'only_self';
  end if;
  return new;
end $$;
create trigger league_members_role before update on public.league_members
  for each row execute function public.check_member_role();

-- ========== 記録 ==========
create policy activities_select on public.activities for select to authenticated
  using (user_id = auth.uid() or (status = 'accepted' and public.can_view_activities(user_id)));
create policy activities_delete on public.activities for delete to authenticated using (user_id = auth.uid());
revoke insert, update on public.activities from authenticated;  -- 取り込みは ingest_activity() から

create policy routes_select on public.activity_routes for select to authenticated
  using (public.can_view_activities(user_id));
revoke all on public.activity_routes from authenticated;
-- 元のルートは列ごと隠す（本人も my_raw_route() からだけ読む）
grant select (activity_id, user_id, public_route, expires_at) on public.activity_routes to authenticated;

create policy daily_totals_select on public.daily_totals for select to authenticated
  using (public.can_view_activities(user_id));
revoke insert, update, delete on public.daily_totals from authenticated;

create policy period_results_select on public.period_results for select to authenticated
  using (user_id = auth.uid() or owner_id = auth.uid() or (league_id is not null and public.is_league_member(league_id)));
revoke insert, update, delete on public.period_results from authenticated;

-- ========== リーグの中のもの（メンバーが見て、管理者が書く） ==========
create policy segments_select on public.segments for select to authenticated using (public.is_league_member(league_id));
create policy segments_write on public.segments for all to authenticated
  using (public.is_league_admin(league_id)) with check (public.is_league_admin(league_id));
create policy efforts_select on public.segment_efforts for select to authenticated
  using (exists (select 1 from public.segments s where s.id = segment_id and public.is_league_member(s.league_id)));
revoke insert, update, delete on public.segment_efforts from authenticated;

create policy battles_select on public.team_battles for select to authenticated using (public.is_league_member(league_id));
create policy battles_write on public.team_battles for all to authenticated
  using (public.is_league_admin(league_id)) with check (public.is_league_admin(league_id));
create policy bteams_select on public.battle_teams for select to authenticated
  using (exists (select 1 from public.team_battles b where b.id = battle_id and public.is_league_member(b.league_id)));
create policy bteams_write on public.battle_teams for all to authenticated
  using (exists (select 1 from public.team_battles b where b.id = battle_id and public.is_league_admin(b.league_id)))
  with check (exists (select 1 from public.team_battles b where b.id = battle_id and public.is_league_admin(b.league_id)));
create policy bmembers_select on public.battle_members for select to authenticated
  using (exists (select 1 from public.team_battles b where b.id = battle_id and public.is_league_member(b.league_id)));
create policy bmembers_write on public.battle_members for all to authenticated
  using (exists (select 1 from public.team_battles b where b.id = battle_id and public.is_league_admin(b.league_id)))
  with check (exists (select 1 from public.team_battles b where b.id = battle_id and public.is_league_admin(b.league_id)));

create policy goals_select on public.league_goals for select to authenticated using (public.is_league_member(league_id));
create policy goals_write on public.league_goals for all to authenticated
  using (public.is_league_admin(league_id)) with check (public.is_league_admin(league_id));

create policy cps_select on public.checkpoints for select to authenticated using (public.is_league_member(league_id));
create policy cps_write on public.checkpoints for all to authenticated
  using (public.is_league_admin(league_id)) with check (public.is_league_admin(league_id));
create policy cpv_select on public.checkpoint_visits for select to authenticated
  using (exists (select 1 from public.checkpoints c where c.id = checkpoint_id and public.is_league_member(c.league_id)));
revoke insert, update, delete on public.checkpoint_visits from authenticated;

-- ========== 交流 ==========
create policy cheers_select on public.cheers for select to authenticated
  using (exists (select 1 from public.activities a where a.id = activity_id and public.can_view_activities(a.user_id))
         and not public.is_blocked_between(user_id, auth.uid()));
create policy cheers_insert on public.cheers for insert to authenticated
  with check (user_id = auth.uid()
    and exists (select 1 from public.activities a where a.id = activity_id and a.status = 'accepted'
                and public.can_view_activities(a.user_id) and not public.is_blocked_between(a.user_id, auth.uid())));
create policy cheers_delete on public.cheers for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.activities a where a.id = activity_id and a.user_id = auth.uid()));

create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = auth.uid() or (league_id is not null and public.is_league_admin(league_id)));
create policy reports_update on public.reports for update to authenticated
  using (league_id is not null and public.is_league_admin(league_id));

-- ========== ゲーム ==========
create policy missions_select on public.missions for select to authenticated using (true);
create policy cosmetics_select on public.cosmetics for select to authenticated using (true);
revoke insert, update, delete on public.missions, public.cosmetics from authenticated;

create policy um_own on public.user_missions for select to authenticated using (user_id = auth.uid());
create policy xp_own on public.xp_events for select to authenticated using (user_id = auth.uid());
create policy pt_own on public.point_events for select to authenticated using (user_id = auth.uid());
create policy uc_select on public.user_cosmetics for select to authenticated using (true);
revoke insert, update, delete on public.user_missions, public.xp_events, public.point_events, public.user_cosmetics from authenticated;

create policy notif_own on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notif_read on public.notifications for update to authenticated using (user_id = auth.uid());
create policy notif_delete on public.notifications for delete to authenticated using (user_id = auth.uid());
revoke insert, update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ========== トリガー ==========
-- 新規登録でプロフィールを作る
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, coalesce(left(new.raw_user_meta_data->>'name', 20), 'ランナー'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- フォロー：鍵なしは即承認、鍵ありは申請中。ブロック中・上限超えは断る
create or replace function public.before_follow_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_blocked_between(new.follower_id, new.followee_id) then
    raise exception 'blocked';
  end if;
  if (select count(*) from public.follows where follower_id = new.follower_id) >= 1000 then
    raise exception 'follow_limit';
  end if;
  if (select count(*) from public.follows where follower_id = new.follower_id
        and created_at > now() - interval '1 day') >= 50 then
    raise exception 'follow_daily_limit';
  end if;
  new.status := case when (select is_private from public.profiles where id = new.followee_id)
                     then 'pending' else 'accepted' end;
  new.created_at := now();
  return new;
end $$;
create trigger follows_before_insert before insert on public.follows
  for each row execute function public.before_follow_insert();

-- 鍵ありから鍵なしにしたら、申請中を全部承認
create or replace function public.after_profile_privacy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.is_private and not new.is_private then
    update public.follows set status = 'accepted' where followee_id = new.id and status = 'pending';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_privacy before update on public.profiles
  for each row execute function public.after_profile_privacy();

-- 持っていない装飾は付けられない
create or replace function public.check_equipped() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.equipped_frame is not null and new.equipped_frame is distinct from old.equipped_frame
      and not exists (select 1 from public.user_cosmetics where user_id = new.id and cosmetic_id = new.equipped_frame))
  or (new.equipped_color is not null and new.equipped_color is distinct from old.equipped_color
      and not exists (select 1 from public.user_cosmetics where user_id = new.id and cosmetic_id = new.equipped_color))
  or (new.equipped_title is not null and new.equipped_title is distinct from old.equipped_title
      and not exists (select 1 from public.user_cosmetics where user_id = new.id and cosmetic_id = new.equipped_title)) then
    raise exception 'cosmetic_not_owned';
  end if;
  return new;
end $$;
create trigger profiles_equipped before update on public.profiles
  for each row execute function public.check_equipped();

-- ブロックしたら、お互いのフォローと申請を消す
create or replace function public.after_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows
   where (follower_id = new.blocker_id and followee_id = new.blocked_id)
      or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end $$;
create trigger blocks_after_insert after insert on public.blocks
  for each row execute function public.after_block();

-- リーグを作った人を作成者として登録
create or replace function public.after_league_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.league_members (league_id, user_id, role) values (new.id, new.created_by, 'owner');
  return new;
end $$;
create trigger leagues_after_insert after insert on public.leagues
  for each row execute function public.after_league_insert();

-- ========== リーグへの参加 ==========
create or replace function public.preview_league(code text)
returns table (id uuid, name text, area text, icon_url text, member_count bigint)
language sql stable security definer set search_path = '' as $$
  select l.id, l.name, l.area, l.icon_url, (select count(*) from public.league_members m where m.league_id = l.id)
  from public.leagues l where l.invite_code = code
$$;

create or replace function public.join_league(code text, inviter uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare lg public.leagues;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into lg from public.leagues where invite_code = code;
  if lg.id is null then raise exception 'invalid_code'; end if;
  if (select count(*) from public.league_members where league_id = lg.id) >= lg.max_members then
    raise exception 'league_full';
  end if;
  insert into public.league_members (league_id, user_id, invited_by)
  values (lg.id, auth.uid(), inviter) on conflict do nothing;
  return lg.id;
end $$;

-- ========== 日ごとの合計（ランキングの集計元） ==========
create or replace function public.recompute_daily_total(uid uuid, d date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.daily_totals where user_id = uid and local_date = d;
  insert into public.daily_totals (user_id, local_date, distance_m, elevation_m, run_count, has_simple, last_end_at)
  select uid, d,
         sum(distance_m),
         -- 1回の記録で1kmあたり150mを超える分は数えない
         sum(least(elevation_gain_m, distance_m / 1000 * 150)),
         least(3, count(*) filter (where distance_m >= 1000 and duration_s >= 600)),
         bool_or(check_kind = 'simple'),
         max(ended_at)
    from public.activities
   where user_id = uid and local_date = d and status = 'accepted'
  having count(*) > 0;
end $$;

create or replace function public.after_activity_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE','DELETE') then perform public.recompute_daily_total(old.user_id, old.local_date); end if;
  if tg_op in ('INSERT','UPDATE') then perform public.recompute_daily_total(new.user_id, new.local_date); end if;
  return null;
end $$;
create trigger activities_totals after insert or update of status, distance_m, elevation_gain_m or delete
  on public.activities for each row execute function public.after_activity_change();

-- ========== 期間 ==========
create or replace function public.period_start(period text, d date) returns date
language sql immutable set search_path = '' as $$
  select case period
    when 'day' then d
    when 'week' then date_trunc('week', d)::date      -- 月曜始まり
    when 'month' then date_trunc('month', d)::date
    when 'year' then date_trunc('year', d)::date
  end
$$;

create or replace function public.period_end(period text, d date) returns date
language sql immutable set search_path = '' as $$
  select case period
    when 'day' then d
    when 'week' then (date_trunc('week', d) + interval '6 days')::date
    when 'month' then (date_trunc('month', d) + interval '1 month - 1 day')::date
    when 'year' then (date_trunc('year', d) + interval '1 year - 1 day')::date
  end
$$;

-- ========== ランキング ==========
-- scope: 'league'（lg必須）または 'following'
create or replace function public.get_ranking(
  scope text, lg uuid default null, period text default 'week', metric text default 'distance', at_date date default null)
returns table (
  user_id uuid, nickname text, avatar_url text, avatar_color smallint, level integer,
  title text, frame text, name_color text,
  value numeric, rank integer, has_simple boolean, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  d date := coalesce(at_date, public.jst_today());
  s date := public.period_start(period, d);
  e date := public.period_end(period, d);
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
           max(t.last_end_at) as last_end
      from people p
      left join public.daily_totals t on t.user_id = p.uid and t.local_date between s and e
     group by p.uid
  )
  select pr.id, pr.nickname, pr.avatar_url, pr.avatar_color, pr.level,
         ct.name, cf.code, cc.style->>'color',
         t.v,
         case when t.v > 0 then (rank() over (order by t.v desc, t.last_end asc nulls last))::integer end,
         coalesce(t.simple, false),
         pr.id = me
    from totals t
    join public.profiles pr on pr.id = t.uid
    left join public.cosmetics ct on ct.id = pr.equipped_title
    left join public.cosmetics cf on cf.id = pr.equipped_frame
    left join public.cosmetics cc on cc.id = pr.equipped_color
   order by (t.v > 0) desc, t.v desc, t.last_end asc nulls last, pr.nickname;
end $$;

-- ========== 経験値とポイント ==========
create or replace function public.xp_needed(lv integer) returns integer
language sql immutable set search_path = '' as $$ select 200 * (lv + 1) $$;

create or replace function public.grant_xp(uid uuid, amount integer, why text, ref text, d date) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  if amount = 0 then return; end if;
  insert into public.xp_events (user_id, amount, reason, ref_id, local_date) values (uid, amount, why, ref, d);
  update public.profiles set xp = xp + amount where id = uid returning * into p;
  -- レベルアップ（必要XP(L) = 200×(L+1)。xpは今のレベルの中での経験値）
  while p.xp >= public.xp_needed(p.level) loop
    p.xp := p.xp - public.xp_needed(p.level);
    p.level := p.level + 1;
    perform public.grant_points(uid, 50 + p.level * 5, 'level_up', p.level::text);
    insert into public.notifications (user_id, kind, title, link)
    values (uid, 'level_up', format('Lv.%s になりました', p.level), '/me');
  end loop;
  update public.profiles set xp = p.xp, level = p.level where id = uid;
end $$;

create or replace function public.grant_points(uid uuid, amount integer, why text, ref text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if amount = 0 then return; end if;
  insert into public.point_events (user_id, amount, reason, ref_id) values (uid, amount, why, ref);
  update public.profiles set points = points + amount where id = uid;
end $$;

-- 1回の記録で入る経験値とポイント（詳細設計書 3-1、3-2）
create or replace function public.award_run(a public.activities) returns void
language plpgsql security definer set search_path = '' as $$
declare
  base integer; streak integer := 0; today_xp integer; runs_today integer; dd date;
begin
  if a.distance_m < 1000 or a.duration_s < 600 or a.xp_awarded > 0 then return; end if;
  base := 30 + least(a.duration_s / 60, 90);
  -- 連続して走った日数（今日を含む）
  dd := a.local_date;
  while exists (select 1 from public.activities x where x.user_id = a.user_id and x.local_date = dd
                and x.status = 'accepted' and x.distance_m >= 1000 and x.duration_s >= 600) loop
    streak := streak + 1; dd := dd - 1;
    exit when streak >= 30;
  end loop;
  runs_today := (select count(*) from public.activities x where x.user_id = a.user_id and x.local_date = a.local_date
                 and x.status = 'accepted' and x.xp_awarded > 0);
  if runs_today = 0 then
    base := base + case when streak >= 30 then 30 when streak >= 7 then 20 when streak >= 3 then 10 else 0 end;
  end if;
  -- 走りと連続の分は1日300XPまで
  today_xp := coalesce((select sum(amount) from public.xp_events where user_id = a.user_id
                        and local_date = a.local_date and reason in ('run')), 0);
  base := greatest(0, least(base, 300 - today_xp));
  perform public.grant_xp(a.user_id, base, 'run', a.id::text, a.local_date);
  update public.activities set xp_awarded = greatest(base, 1) where id = a.id;
  if runs_today < 3 then perform public.grant_points(a.user_id, 5, 'run', a.id::text); end if;
end $$;

-- ========== 記録の取り込み（不正チェック込み：詳細設計書 2章） ==========
-- route は GeoJSON の LineString（[経度,緯度]の並び）。なければ null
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
  route extensions.geometry; mask_m integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_source not in ('healthkit','health_connect','coros') then raise exception 'bad_source'; end if;

  -- 同じ記録は二重に数えない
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

  -- 時間帯が半分以上重なる記録：歩数と心拍がある方を残す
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
    insert into public.activity_routes (activity_id, user_id, raw_route, public_route)
    values (act.id, uid, route::extensions.geography, public.mask_route(route, mask_m));
  end if;

  if st = 'accepted' then perform public.award_run(act); end if;
  if st <> 'accepted' then
    insert into public.notifications (user_id, kind, title, link)
    values (uid, 'activity_status',
            case st when 'pending' then '記録を確認中です' else '記録が順位に入りませんでした' end,
            '/activity/' || act.id);
  end if;
  select * into act from public.activities where id = act.id;
  return act;
end $$;

-- 始点と終点から設定距離の円の内側を削る
create or replace function public.mask_route(route extensions.geometry, mask_m integer)
returns extensions.geography
language sql immutable set search_path = '' as $$
  select extensions.st_difference(
           route,
           extensions.st_union(
             extensions.st_buffer(extensions.st_startpoint(route)::extensions.geography, mask_m)::extensions.geometry,
             extensions.st_buffer(extensions.st_endpoint(route)::extensions.geography, mask_m)::extensions.geometry)
         )::extensions.geography
$$;

-- 自宅周辺の距離を変えたら、過去の公開用ルートも作り直す
create or replace function public.after_mask_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.home_mask_m <> old.home_mask_m then
    update public.activity_routes
       set public_route = public.mask_route(raw_route::extensions.geometry, new.home_mask_m)
     where user_id = new.id and raw_route is not null;
  end if;
  return null;
end $$;
create trigger profiles_mask after update of home_mask_m on public.profiles
  for each row execute function public.after_mask_change();

-- 本人だけが元のルートを読む
create or replace function public.my_raw_route(act uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select extensions.st_asgeojson(raw_route)::jsonb from public.activity_routes
   where activity_id = act and user_id = auth.uid()
$$;

-- 管理者が保留の記録を認める／除外する
create or replace function public.review_activity(act uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.activities;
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
  if approve then perform public.award_run(a); end if;
end $$;

-- ポイントで装飾を交換
create or replace function public.buy_cosmetic(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cosmetics; bal integer;
begin
  select * into c from public.cosmetics where id = cid;
  if c.price_points is null then raise exception 'not_for_sale'; end if;
  if exists (select 1 from public.user_cosmetics where user_id = auth.uid() and cosmetic_id = cid) then
    raise exception 'already_owned';
  end if;
  select points into bal from public.profiles where id = auth.uid() for update;
  if bal < c.price_points then raise exception 'not_enough_points'; end if;
  perform public.grant_points(auth.uid(), -c.price_points, 'buy_cosmetic', cid::text);
  insert into public.user_cosmetics (user_id, cosmetic_id) values (auth.uid(), cid);
end $$;

-- 退会：全データを消す（Apple 5.1.1(v)）
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- 内部用の関数は端末から呼べないようにする
revoke execute on function public.recompute_daily_total(uuid, date), public.grant_xp(uuid, integer, text, text, date),
  public.grant_points(uuid, integer, text, text), public.award_run(public.activities),
  public.mask_route(extensions.geometry, integer), public.handle_new_user(), public.before_follow_insert(),
  public.after_profile_privacy(), public.check_equipped(), public.after_block(), public.after_league_insert(),
  public.after_activity_change(), public.after_mask_change(), public.check_member_role()
  from public, anon, authenticated;
revoke execute on all functions in schema public from anon;
