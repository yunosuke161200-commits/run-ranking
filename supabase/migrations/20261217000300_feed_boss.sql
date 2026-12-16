-- フィードの記録に、その記録で戦ったボスの結果を付ける（討伐カードの飾りに使う）
drop function if exists public.feed(timestamptz, integer);
create function public.feed(before timestamptz default null, max_rows integer default 30)
returns table (id uuid, user_id uuid, nickname text, avatar_color smallint, avatar_url text,
               started_at timestamptz, distance_m numeric, duration_s integer, elevation_gain_m numeric,
               check_kind text, likes bigint, comments bigint, liked boolean, route jsonb,
               team_id uuid, team text, boss jsonb)
language sql stable security definer set search_path = '' as $$
  select a.id, a.user_id, p.nickname, p.avatar_color, p.avatar_url, a.started_at, a.distance_m, a.duration_s,
         a.elevation_gain_m, a.check_kind,
         (select count(*) from public.cheers c where c.activity_id = a.id and c.comment is null and c.stamp is null),
         (select count(*) from public.cheers c where c.activity_id = a.id and c.comment is not null),
         exists (select 1 from public.cheers c where c.activity_id = a.id and c.user_id = auth.uid() and c.comment is null and c.stamp is null),
         (select extensions.st_asgeojson(extensions.st_simplify(r.public_route::extensions.geometry, 0.00005), 5)::jsonb
            from public.activity_routes r where r.activity_id = a.id and not extensions.st_isempty(r.public_route::extensions.geometry)),
         t.id, t.name,
         (select jsonb_build_object('boss_id', c.boss_id, 'name', b.name, 'status', c.status, 'mode', c.mode,
                                    'damage', c.damage, 'item', i.name, 'stars', (c.reward->>'stars')::integer,
                                    'raid_defeated', case when c.mode <> 'solo' then
                                      exists (select 1 from public.boss_raids r
                                               where r.league_id = c.league_id and r.boss_id = c.boss_id
                                                 and r.week_start = public.period_start('week', c.local_date)
                                                 and r.defeated_at is not null) end)
            from public.boss_challenges c
            join public.bosses b on b.id = c.boss_id
            left join public.boss_items i on i.id = c.reward->>'item_id'
           where c.activity_id = a.id and c.status in ('defeated','done','failed')
           limit 1)
    from public.activities a
    join public.profiles p on p.id = a.user_id
    left join lateral (
      select l.id, l.name from public.league_members m
        join public.league_members mine on mine.league_id = m.league_id and mine.user_id = auth.uid()
        join public.leagues l on l.id = m.league_id
       where m.user_id = a.user_id order by mine.joined_at limit 1) t on true
   where a.status = 'accepted' and a.started_at < coalesce(before, now() + interval '1 day')
     and a.started_at > now() - interval '60 days'
     and public.can_view_activities(a.user_id)
   order by a.started_at desc
   limit least(max_rows, 50)
$$;
revoke all on function public.feed(timestamptz, integer) from public, anon;
grant execute on function public.feed(timestamptz, integer) to authenticated;
