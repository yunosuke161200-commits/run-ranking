-- フィードの「おすすめのランナー」「おすすめのコース」

-- おすすめのランナー：まだフォローしていない人を、理由つきで返す
--   1. フォロー中の人がフォローしている人（「◯◯さんがフォロー中」）
--   2. 同じチームの仲間（「チームの仲間」）
--   3. 最近30日の平均ペースが近い人（「ペースが近い・5'10"/km」）
create or replace function public.suggested_runners(max_rows integer default 10)
returns table (id uuid, nickname text, avatar_color smallint, avatar_url text, reason text)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  my_pace as (
    select sum(a.duration_s)::numeric / nullif(sum(a.distance_m) / 1000, 0) as spk
      from public.activities a, me
     where a.user_id = me.uid and a.status = 'accepted' and a.started_at > now() - interval '30 days'
  ),
  excluded as (
    select me.uid as id from me
    union select f.followee_id from public.follows f, me where f.follower_id = me.uid
    union select b.blocked_id from public.blocks b, me where b.blocker_id = me.uid
    union select b.blocker_id from public.blocks b, me where b.blocked_id = me.uid
  ),
  by_friend as (
    select f2.followee_id as id, min(p.nickname) || 'さんがフォロー中' as reason, 1 as prio, count(*) as score
      from public.follows f1
      join public.follows f2 on f2.follower_id = f1.followee_id and f2.status = 'accepted'
      join public.profiles p on p.id = f1.followee_id, me
     where f1.follower_id = me.uid and f1.status = 'accepted'
     group by f2.followee_id
  ),
  by_team as (
    select o.user_id as id, 'チームの仲間' as reason, 2 as prio, 1 as score
      from public.league_members mine
      join public.league_members o on o.league_id = mine.league_id and o.user_id <> mine.user_id, me
     where mine.user_id = me.uid
  ),
  by_pace as (
    select a.user_id as id,
           'ペースが近い・' || floor(avg_spk / 60)::int || '''' || lpad((round(avg_spk)::int % 60)::text, 2, '0') || '"/km' as reason,
           3 as prio, 1 as score
      from (
        select a.user_id, sum(a.duration_s)::numeric / nullif(sum(a.distance_m) / 1000, 0) as avg_spk
          from public.activities a
         where a.status = 'accepted' and a.started_at > now() - interval '30 days'
         group by a.user_id
        having count(*) >= 2
      ) a, my_pace
     where my_pace.spk is not null and abs(a.avg_spk - my_pace.spk) <= 15
  ),
  cand as (
    select distinct on (c.id) c.id, c.reason, c.prio, c.score
      from (select * from by_friend union all select * from by_team union all select * from by_pace) c
     where c.id not in (select id from excluded)
     order by c.id, c.prio, c.score desc
  )
  select p.id, p.nickname, p.avatar_color, p.avatar_url, cand.reason
    from cand join public.profiles p on p.id = cand.id
   where not p.is_private or cand.prio = 2
   order by cand.prio, cand.score desc, p.nickname
   limit least(max_rows, 20)
$$;

-- おすすめのコース：自分のチームの区間を、最近30日に走った人が多い順に
create or replace function public.popular_courses(max_rows integer default 10)
returns table (id uuid, name text, distance_m numeric, runners bigint, route jsonb, league_name text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.distance_m,
         (select count(distinct e.user_id) from public.segment_efforts e
           where e.segment_id = s.id and e.started_at > now() - interval '30 days') as runners,
         extensions.st_asgeojson(extensions.st_simplify(s.path::extensions.geometry, 0.00003), 5)::jsonb,
         l.name
    from public.segments s
    join public.leagues l on l.id = s.league_id
   where s.league_id in (select league_id from public.league_members where user_id = auth.uid())
   order by 4 desc, s.created_at desc
   limit least(max_rows, 20)
$$;

revoke all on function public.suggested_runners(integer), public.popular_courses(integer) from public, anon;
grant execute on function public.suggested_runners(integer), public.popular_courses(integer) to authenticated;
