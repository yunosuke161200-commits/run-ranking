-- ボスは「どこでも」ねらえるようにする。
-- ひとりで挑むとき、場所を送らなければ（どこでも）場所の確認をしない。コースの上を走った分の+10%は、記録の道すじで今までどおり判定する。
-- 場所を送ったとき（現地で）は、今までどおりコースの近くか確かめる。チームで挑むときは今までどおり現地だけ。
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

  if p_mode = 'team' or (p_mode = 'solo' and (p_lat is not null or p_lng is not null)) then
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
