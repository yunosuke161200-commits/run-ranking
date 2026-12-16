-- チームへの貢献ポイント（週ごと・月曜リセット）。アプリの src/features/team/contribution.ts と同じ式。
-- 距離：1kmで10pt（1日200ptまで）／時間：10分で8pt（1日120ptまで）
-- ペース：直近4週の自分のペースの中央値より速い分。10%速いと1回15pt、週50ptまで
-- ボス：このチームで挑んだボスへのダメージ 1につき1pt。その週にチームで倒したら+30pt
-- ボーナス：週3日以上走ると+30pt。練習会に参加表明して、始まる前後1時間に走り始めたら1回40pt
-- 数えるのは取り込んだ記録（status = 'accepted' で手入力でないもの）だけ。

-- upto：この日までの分だけ数える（先週の「今ごろ」と比べるため）
create or replace function public.contribution_points(uid uuid, lg uuid, ws date, upto date default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  usual numeric; km integer := 0; tm integer := 0; pace integer := 0; boss integer := 0; days integer := 0;
  ev integer := 0; defeated boolean := false; dmg numeric := 0; bonus integer;
  we date := least(ws + 6, coalesce(upto, ws + 6));
begin
  select percentile_cont(0.5) within group (order by a.duration_s / (a.distance_m / 1000.0))
    into usual
    from public.activities a
   where a.user_id = uid and a.status = 'accepted' and not a.is_manual and a.distance_m >= 1000 and a.duration_s > 0
     and a.local_date between ws - 28 and ws - 1
  having count(*) >= 3;

  select coalesce(sum(least(200, round(d.m / 1000.0 * 10))), 0), coalesce(sum(least(120, round(d.s / 600.0 * 8))), 0), count(*)
    into km, tm, days
    from (select a.local_date, sum(a.distance_m) as m, sum(a.duration_s) as s
            from public.activities a
           where a.user_id = uid and a.status = 'accepted' and not a.is_manual and a.local_date between ws and we
           group by a.local_date) d;

  if usual is not null then
    select least(50, coalesce(sum(greatest(0, least(15, round((usual - a.duration_s / (a.distance_m / 1000.0)) / usual * 150)))), 0))
      into pace
      from public.activities a
     where a.user_id = uid and a.status = 'accepted' and not a.is_manual and a.distance_m >= 1000 and a.duration_s > 0
       and a.local_date between ws and we;
  end if;

  select coalesce(sum(c.damage), 0) into dmg
    from public.boss_challenges c
   where c.user_id = uid and c.league_id = lg and c.local_date between ws and we and c.damage is not null;
  select exists (
    select 1 from public.boss_challenges c join public.boss_raids r
        on r.league_id = c.league_id and r.boss_id = c.boss_id and r.week_start = ws
     where c.user_id = uid and c.league_id = lg and c.local_date between ws and we
       and c.damage is not null and r.defeated_at is not null) into defeated;
  boss := round(dmg) + case when defeated then 30 else 0 end;

  select count(*) into ev
    from public.league_events e join public.event_attendees t on t.event_id = e.id and t.user_id = uid
   where e.league_id = lg and (e.starts_at at time zone 'Asia/Tokyo')::date between ws and we
     and exists (select 1 from public.activities a
                  where a.user_id = uid and a.status = 'accepted' and not a.is_manual
                    and a.started_at between e.starts_at - interval '1 hour' and e.starts_at + interval '1 hour');

  bonus := case when days >= 3 then 30 else 0 end + ev * 40;
  return jsonb_build_object('km', km, 'time', tm, 'pace', pace, 'boss', boss, 'bonus', bonus,
                            'total', km + tm + pace + boss + bonus, 'days', days);
end $$;
revoke all on function public.contribution_points(uuid, uuid, date, date) from public, anon, authenticated;

-- チームのメンバーの今週の貢献（先週の同じ曜日までの自分の合計つき）
create or replace function public.league_contribution(lg uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  ws date := public.period_start('week', public.jst_today());
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.is_league_member(lg) then raise exception 'not_member'; end if;
  return jsonb_build_object(
    'week_start', ws,
    'members', coalesce((
      select jsonb_agg(x order by (x->'points'->>'total')::integer desc, x->>'nickname')
        from (select jsonb_build_object(
                       'user_id', p.id, 'nickname', p.nickname, 'avatar_color', p.avatar_color, 'avatar_url', p.avatar_url,
                       'is_me', p.id = me, 'role', m.role,
                       'points', public.contribution_points(p.id, lg, ws),
                       'last_week', (public.contribution_points(p.id, lg, ws - 7, public.jst_today() - 7)->>'total')::integer) as x
                from public.league_members m join public.profiles p on p.id = m.user_id
               where m.league_id = lg and m.in_ranking) s), '[]'::jsonb));
end $$;
revoke all on function public.league_contribution(uuid) from public, anon;
grant execute on function public.league_contribution(uuid) to authenticated;

-- 全国のチームランキング（今週・1人あたりの貢献pt）。上位30と自分のチーム
create or replace function public.national_team_ranking(lg uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ws date := public.period_start('week', public.jst_today());
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  return (
    with per as (
      select l.id, l.name, l.area, count(*)::integer as members,
             round(avg((public.contribution_points(m.user_id, l.id, ws)->>'total')::integer))::integer as avg_pt
        from public.leagues l join public.league_members m on m.league_id = l.id and m.in_ranking
       group by l.id
      having count(*) >= 2),
    ranked as (select per.*, rank() over (order by avg_pt desc) as rank from per)
    select jsonb_build_object(
      'teams', (select count(*) from ranked),
      'rows', coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'area', r.area, 'members', r.members,
                                                    'avg_pt', r.avg_pt, 'rank', r.rank, 'mine', r.id = lg) order by r.rank), '[]'::jsonb))
      from ranked r where r.rank <= 30 or r.id = lg);
end $$;
revoke all on function public.national_team_ranking(uuid) from public, anon;
grant execute on function public.national_team_ranking(uuid) to authenticated;
