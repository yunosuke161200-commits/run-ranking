-- 面白さを高める新機能：応援スタンプ・新メンバーの歓迎・練習会・月曜の結果発表

-- ========== 応援スタンプ ==========
-- いいね（ハート）は comment も stamp も空。スタンプは1つの記録に1種類1回まで
alter table public.cheers add column if not exists stamp text check (stamp in ('nice','otsukare','sugoi','fight'));
create unique index if not exists cheers_one_stamp on public.cheers (activity_id, user_id, stamp) where stamp is not null;
drop index if exists public.cheers_one_like;
create unique index cheers_one_like on public.cheers (activity_id, user_id) where stamp is null and comment is null;

create or replace function public.after_cheer_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.activities; nick text; label text;
begin
  select * into a from public.activities where id = new.activity_id;
  if a.user_id = new.user_id then return new; end if;
  select nickname into nick from public.profiles where id = new.user_id;
  if new.comment is not null then
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    values (a.user_id, 'comment', format('%sさんがひとことを送りました', nick), format('「%s」', new.comment), '/activity/' || a.id, new.user_id);
  elsif new.stamp is not null then
    label := case new.stamp when 'nice' then 'ナイスラン' when 'otsukare' then 'おつかれ' when 'sugoi' then 'すごい' else 'ファイト' end;
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    values (a.user_id, 'stamp', format('%sさんから「%s」', nick, label),
            format('%s %skm', to_char(a.started_at at time zone 'Asia/Tokyo', 'FMMM/FMDD'), round(a.distance_m / 1000, 1)),
            '/activity/' || a.id, new.user_id);
  else
    delete from public.notifications where user_id = a.user_id and kind = 'cheer' and link = '/activity/' || a.id and read_at is null;
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    select a.user_id, 'cheer',
           case when cnt > 1 then format('%sさんほか%s人が応援しました', nick, cnt - 1) else format('%sさんが応援しました', nick) end,
           format('%s %skm', to_char(a.started_at at time zone 'Asia/Tokyo', 'FMMM/FMDD'), round(a.distance_m / 1000, 1)),
           '/activity/' || a.id, new.user_id
      from (select count(*) as cnt from public.cheers c where c.activity_id = a.id and c.comment is null and c.stamp is null) x;
  end if;
  return new;
end $$;

-- フィードの「いいね」はハートだけ数える
-- フィードのカードに小さな地図を出すため、自宅周辺を切り取ったルートを間引いて返す
drop function if exists public.feed(timestamptz, integer);
create function public.feed(before timestamptz default null, max_rows integer default 30)
returns table (id uuid, user_id uuid, nickname text, avatar_color smallint, avatar_url text,
               started_at timestamptz, distance_m numeric, duration_s integer, elevation_gain_m numeric,
               check_kind text, likes bigint, comments bigint, liked boolean, route jsonb)
language sql stable security definer set search_path = '' as $$
  select a.id, a.user_id, p.nickname, p.avatar_color, p.avatar_url, a.started_at, a.distance_m, a.duration_s,
         a.elevation_gain_m, a.check_kind,
         (select count(*) from public.cheers c where c.activity_id = a.id and c.comment is null and c.stamp is null),
         (select count(*) from public.cheers c where c.activity_id = a.id and c.comment is not null),
         exists (select 1 from public.cheers c where c.activity_id = a.id and c.user_id = auth.uid() and c.comment is null and c.stamp is null),
         (select extensions.st_asgeojson(extensions.st_simplify(r.public_route::extensions.geometry, 0.00005), 5)::jsonb
            from public.activity_routes r where r.activity_id = a.id and not extensions.st_isempty(r.public_route::extensions.geometry))
    from public.activities a join public.profiles p on p.id = a.user_id
   where a.status = 'accepted' and a.started_at < coalesce(before, now() + interval '1 day')
     and a.started_at > now() - interval '60 days'
     and public.can_view_activities(a.user_id)
   order by a.started_at desc
   limit least(max_rows, 50)
$$;
revoke all on function public.feed(timestamptz, integer) from public, anon;
grant execute on function public.feed(timestamptz, integer) to authenticated;

-- ========== 練習会の告知と参加表明 ==========
create table if not exists public.league_events (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 30),
  starts_at timestamptz not null,
  place text not null check (char_length(place) between 1 and 40),
  note text check (char_length(note) <= 200),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists league_events_when on public.league_events (league_id, starts_at);
create table if not exists public.event_attendees (
  event_id uuid not null references public.league_events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.league_events enable row level security;
alter table public.event_attendees enable row level security;
revoke all on public.league_events, public.event_attendees from anon;

-- メンバーなら誰でも告知できる。消せるのは告知した人と管理者
create policy events_select on public.league_events for select to authenticated using (public.is_league_member(league_id));
create policy events_insert on public.league_events for insert to authenticated
  with check (created_by = auth.uid() and public.is_league_member(league_id));
create policy events_update on public.league_events for update to authenticated
  using (created_by = auth.uid() or public.is_league_admin(league_id));
create policy events_delete on public.league_events for delete to authenticated
  using (created_by = auth.uid() or public.is_league_admin(league_id));
create policy attendees_select on public.event_attendees for select to authenticated
  using (exists (select 1 from public.league_events e where e.id = event_id and public.is_league_member(e.league_id)));
create policy attendees_own on public.event_attendees for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.league_events e where e.id = event_id and public.is_league_member(e.league_id)));
create policy attendees_delete on public.event_attendees for delete to authenticated using (user_id = auth.uid());

-- 告知したら、告知した人は参加者に入り、メンバーに知らせる
create or replace function public.after_event_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nick text;
begin
  select nickname into nick from public.profiles where id = new.created_by;
  insert into public.event_attendees (event_id, user_id) values (new.id, new.created_by) on conflict do nothing;
  insert into public.notifications (user_id, kind, title, body, link, actor_id)
  select m.user_id, 'event', format('%sさんが練習会を告知しました', nick),
         format('%s %s・%s', to_char(new.starts_at at time zone 'Asia/Tokyo', 'FMMM/FMDD HH24:MI'), new.title, new.place), '/team', new.created_by
    from public.league_members m where m.league_id = new.league_id and m.user_id <> new.created_by;
  return new;
end $$;
drop trigger if exists league_events_after_insert on public.league_events;
create trigger league_events_after_insert after insert on public.league_events
  for each row execute function public.after_event_insert();

create or replace function public.league_events_list(lg uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_league_member(lg) then coalesce((select jsonb_agg(x order by x.starts_at) from (
    select e.id, e.title, e.starts_at, e.place, e.note,
           e.created_by = auth.uid() or public.is_league_admin(lg) as can_edit,
           (select p.nickname from public.profiles p where p.id = e.created_by) as host,
           exists (select 1 from public.event_attendees a where a.event_id = e.id and a.user_id = auth.uid()) as going,
           (select count(*) from public.event_attendees a where a.event_id = e.id) as going_count,
           coalesce((select jsonb_agg(jsonb_build_object('name', p.nickname, 'avatar_color', p.avatar_color, 'avatar_url', p.avatar_url) order by a.created_at)
              from public.event_attendees a join public.profiles p on p.id = a.user_id where a.event_id = e.id), '[]'::jsonb) as attendees
      from public.league_events e
     where e.league_id = lg and e.starts_at > now() - interval '3 hours'
     order by e.starts_at limit 10) x), '[]'::jsonb) else '[]'::jsonb end
$$;

-- ========== 新メンバーの歓迎 ==========
create table if not exists public.welcomes (
  league_id uuid not null references public.leagues(id) on delete cascade,
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (league_id, from_id, to_id)
);
alter table public.welcomes enable row level security;
revoke all on public.welcomes from anon, authenticated;

-- 最近2週間に参加した仲間（自分以外）
create or replace function public.recent_joins() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.joined_at desc), '[]'::jsonb) from (
    select n.user_id as id, p.nickname as name, p.avatar_color, p.avatar_url, n.league_id, l.name as league, n.joined_at,
           exists (select 1 from public.welcomes w where w.league_id = n.league_id and w.from_id = auth.uid() and w.to_id = n.user_id) as welcomed,
           (select count(*) from public.welcomes w where w.league_id = n.league_id and w.to_id = n.user_id) as welcomes
      from public.league_members me
      join public.league_members n on n.league_id = me.league_id and n.user_id <> auth.uid()
      join public.profiles p on p.id = n.user_id
      join public.leagues l on l.id = n.league_id
     where me.user_id = auth.uid() and n.joined_at > now() - interval '14 days' and n.role <> 'owner'
       and not public.is_blocked_between(n.user_id, auth.uid())
     limit 10) x
$$;

create or replace function public.send_welcome(lg uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare nick text; lname text;
begin
  if not public.is_league_member(lg) or not exists (select 1 from public.league_members where league_id = lg and user_id = target) then
    raise exception 'not_member';
  end if;
  if target = auth.uid() then return; end if;
  insert into public.welcomes (league_id, from_id, to_id) values (lg, auth.uid(), target) on conflict do nothing;
  if not found then return; end if;
  select nickname into nick from public.profiles where id = auth.uid();
  select name into lname from public.leagues where id = lg;
  insert into public.notifications (user_id, kind, title, body, link, actor_id)
  values (target, 'welcome', format('%sさんから「ようこそ！」', nick), format('%sへようこそ。一緒に走りましょう', lname), '/user/' || auth.uid(), auth.uid());
end $$;

-- ========== 記録の詳細：スタンプと練習会の印を足す ==========
alter function public.activity_detail(uuid) rename to activity_detail_base;
revoke execute on function public.activity_detail_base(uuid) from public, anon, authenticated;

create or replace function public.activity_detail(act uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); base jsonb; a public.activities;
begin
  base := public.activity_detail_base(act);
  select * into a from public.activities where id = act;
  return base || jsonb_build_object(
    'likes', (select count(*) from public.cheers c where c.activity_id = act and c.comment is null and c.stamp is null),
    'liked', exists (select 1 from public.cheers c where c.activity_id = act and c.user_id = me and c.comment is null and c.stamp is null),
    'stamps', coalesce((select jsonb_agg(jsonb_build_object('stamp', s.stamp, 'count', s.cnt, 'mine', s.mine))
        from (select c.stamp, count(*) as cnt, bool_or(c.user_id = me) as mine from public.cheers c
               where c.activity_id = act and c.stamp is not null and not public.is_blocked_between(c.user_id, me)
               group by c.stamp) s), '[]'::jsonb),
    -- 練習会に参加表明していて、開始の30分前から3時間以内に走り始めた記録
    'event', (select jsonb_build_object('title', e.title, 'place', e.place,
                'runners', (select count(*) from public.event_attendees x where x.event_id = e.id))
                from public.league_events e join public.event_attendees at on at.event_id = e.id and at.user_id = a.user_id
               where a.started_at between e.starts_at - interval '30 minutes' and e.starts_at + interval '3 hours'
               order by e.starts_at limit 1)
  );
end $$;

-- ========== 月曜の結果発表（先週のまとめ） ==========
create or replace function public.weekly_recap() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); ws date := public.period_start('week', public.jst_today()) - 7; we date := ws + 6;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  return jsonb_build_object(
    'week_start', ws,
    'km', coalesce((select sum(distance_m) / 1000 from public.daily_totals where user_id = me and local_date between ws and we), 0),
    'runs', coalesce((select sum(run_count) from public.daily_totals where user_id = me and local_date between ws and we), 0),
    'days', (select count(*) from public.daily_totals where user_id = me and local_date between ws and we and run_count > 0),
    'prev_km', coalesce((select sum(distance_m) / 1000 from public.daily_totals where user_id = me and local_date between ws - 7 and ws - 1), 0),
    'xp', coalesce((select sum(amount) from public.xp_events where user_id = me and local_date between ws and we), 0),
    'level', (select level from public.profiles where id = me),
    'level_ups', (select count(*) from public.notifications where user_id = me and kind = 'level_up'
                    and (created_at at time zone 'Asia/Tokyo')::date between ws and we),
    'missions', (select count(*) from public.user_missions where user_id = me and claimed_at is not null
                   and (claimed_at at time zone 'Asia/Tokyo')::date between ws and we),
    'points', coalesce((select sum(amount) from public.point_events where user_id = me and amount > 0
                   and (created_at at time zone 'Asia/Tokyo')::date between ws and we), 0),
    'cheers', (select count(*) from public.cheers c join public.activities x on x.id = c.activity_id
                where x.user_id = me and x.local_date between ws and we and c.user_id <> me),
    'pbs', (select count(*) from public.notifications where user_id = me and kind in ('segment_pb','segment_king')
              and (created_at at time zone 'Asia/Tokyo')::date between ws and we + 1),
    'places', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'rank', r.rank, 'value', r.value,
                  'runners', (select count(*) from public.period_results x where x.scope = 'league' and x.league_id = r.league_id
                                and x.period = 'week' and x.metric = 'distance' and x.period_start = ws),
                  'prev_rank', (select r2.rank from public.period_results r2 where r2.scope = 'league' and r2.league_id = r.league_id
                                and r2.user_id = me and r2.period = 'week' and r2.metric = 'distance' and r2.period_start = ws - 7))
                  order by r.rank)
        from public.period_results r join public.leagues l on l.id = r.league_id
       where r.scope = 'league' and r.user_id = me and r.period = 'week' and r.metric = 'distance' and r.period_start = ws
         and public.is_league_member(r.league_id)), '[]'::jsonb)
  );
end $$;

revoke execute on function public.after_event_insert() from public, anon, authenticated;
grant execute on function public.league_events_list(uuid), public.recent_joins(), public.send_welcome(uuid, uuid),
  public.activity_detail(uuid), public.weekly_recap() to authenticated;
