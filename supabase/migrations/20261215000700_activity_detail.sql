-- 記録の詳細（S-21）。見られない記録は not_found
create or replace function public.activity_detail(act uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); a public.activities; p public.profiles;
begin
  select * into a from public.activities where id = act;
  if a.id is null or not (a.user_id = me or (a.status = 'accepted' and public.can_view_activities(a.user_id))) then
    raise exception 'not_found';
  end if;
  select * into p from public.profiles where id = a.user_id;
  return jsonb_build_object(
    'id', a.id, 'user_id', a.user_id, 'is_me', a.user_id = me, 'source', a.source,
    'started_at', a.started_at, 'duration_s', a.duration_s, 'distance_m', a.distance_m,
    'elevation_gain_m', a.elevation_gain_m, 'avg_hr', a.avg_hr, 'avg_cadence', a.avg_cadence,
    'check_kind', a.check_kind, 'status', a.status,
    'status_reason', case when a.user_id = me then a.status_reason end,
    'xp', case when a.user_id = me then a.xp_awarded end,
    'name', p.nickname, 'avatar_color', p.avatar_color, 'avatar_url', p.avatar_url,
    'title', (select c.name from public.cosmetics c where c.id = p.equipped_title),
    'home_mask_m', case when a.user_id = me then p.home_mask_m end,
    -- 自分には元のルート（隠す円を画面で描く）、他の人には切り取ったルート
    'route', (select extensions.st_asgeojson(case when a.user_id = me then r.raw_route else r.public_route end)::jsonb
                from public.activity_routes r where r.activity_id = a.id),
    'segments', coalesce((select jsonb_agg(jsonb_build_object(
          'name', s.name, 'time', e.elapsed_s,
          'rank', 1 + (select count(distinct e2.user_id) from public.segment_efforts e2
                        where e2.segment_id = s.id and e2.elapsed_s < e.elapsed_s),
          'runners', (select count(distinct e3.user_id) from public.segment_efforts e3 where e3.segment_id = s.id),
          'king', (select p2.nickname from public.segment_efforts e4 join public.profiles p2 on p2.id = e4.user_id
                    where e4.segment_id = s.id order by e4.elapsed_s, e4.started_at limit 1),
          'pb', not exists (select 1 from public.segment_efforts e5 where e5.segment_id = s.id and e5.user_id = a.user_id
                             and e5.elapsed_s < e.elapsed_s)))
        from public.segment_efforts e join public.segments s on s.id = e.segment_id where e.activity_id = a.id), '[]'::jsonb),
    'checkpoints', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'bonus', c.bonus_points))
        from public.checkpoint_visits v join public.checkpoints c on c.id = v.checkpoint_id where v.activity_id = a.id), '[]'::jsonb),
    'likes', (select count(*) from public.cheers c where c.activity_id = a.id and c.comment is null),
    'liked', exists (select 1 from public.cheers c where c.activity_id = a.id and c.user_id = me and c.comment is null),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', p3.nickname, 'avatar_color', p3.avatar_color,
                  'text', c.comment, 'mine', c.user_id = me) order by c.created_at)
        from public.cheers c join public.profiles p3 on p3.id = c.user_id
       where c.activity_id = a.id and c.comment is not null and not public.is_blocked_between(c.user_id, me)), '[]'::jsonb)
  );
end $$;
revoke execute on function public.activity_detail(uuid) from public, anon;
grant execute on function public.activity_detail(uuid) to authenticated;
