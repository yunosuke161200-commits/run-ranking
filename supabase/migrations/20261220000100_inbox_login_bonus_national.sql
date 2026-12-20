-- 準備中だった3つの裏の仕組み
--   1. 受け取りボックス（受信箱の「受け取り」）：報酬はいったんここに届き、本人が受け取るとコイン・XP・かけらが入る。30日で消える
--   2. ログインボーナス：その日はじめて開いたときに1回。曜日ごとの報酬（日曜は宝箱）。休んでもリセットしない。月曜リセット
--   3. 全国の個人ランキング：今週／今月の距離。上位と自分、全体の人数、上位◯%の境目
--
-- かけら：ログインボーナスで出る「かけら」は、どの装備にも使える汎用のかけら（profiles.spare_shards）。
--         装備の★上げ（upgrade_boss_item）で、その装備のかけらが足りない分を汎用のかけらで埋める。

-- ========== 1. 受け取りボックス ==========
alter table public.profiles add column if not exists spare_shards integer not null default 0 check (spare_shards >= 0);

create table public.inbox_items (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('login_bonus','mission','ranking','boss','event','other')),
  title text not null,
  detail text,
  points integer not null default 0 check (points >= 0),
  xp integer not null default 0 check (xp >= 0),
  shards integer not null default 0 check (shards >= 0),
  ref_id text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  claimed_at timestamptz
);
create index on public.inbox_items (user_id, created_at desc);
create unique index inbox_items_once on public.inbox_items (user_id, kind, ref_id) where ref_id is not null;

alter table public.inbox_items enable row level security;
revoke all on public.inbox_items from anon;
revoke insert, update, delete on public.inbox_items from authenticated;
grant select on public.inbox_items to authenticated;
create policy inbox_items_select on public.inbox_items for select to authenticated using (user_id = auth.uid());

-- 報酬を届ける（内部用）。同じ ref_id は1回だけ
create or replace function public.inbox_give(uid uuid, p_kind text, p_title text, p_detail text,
  p_points integer, p_xp integer, p_shards integer, p_ref text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare new_id bigint;
begin
  insert into public.inbox_items (user_id, kind, title, detail, points, xp, shards, ref_id)
  values (uid, p_kind, p_title, p_detail, coalesce(p_points, 0), coalesce(p_xp, 0), coalesce(p_shards, 0), p_ref)
  on conflict do nothing
  returning id into new_id;
  return new_id;
end $$;
revoke all on function public.inbox_give(uuid, text, text, text, integer, integer, integer, text) from public, anon, authenticated;

-- 受け取りボックスの中身。history=false は受け取れるもの（期限内・未受け取り）、true は受け取ったもの（新しい順に50件）
create or replace function public.my_inbox(history boolean default false)
returns table (id bigint, kind text, title text, detail text, points integer, xp integer, shards integer,
               created_at timestamptz, expires_at timestamptz, claimed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.kind, i.title, i.detail, i.points, i.xp, i.shards, i.created_at, i.expires_at, i.claimed_at
    from public.inbox_items i
   where i.user_id = auth.uid()
     and case when history then i.claimed_at is not null
              else i.claimed_at is null and i.expires_at > now() end
   order by case when history then i.claimed_at else i.created_at end desc
   limit case when history then 50 else 200 end
$$;
revoke all on function public.my_inbox(boolean) from public, anon;
grant execute on function public.my_inbox(boolean) to authenticated;

-- 受け取れる件数（ボタンの数字用）
create or replace function public.inbox_count() returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.inbox_items
   where user_id = auth.uid() and claimed_at is null and expires_at > now()
$$;
revoke all on function public.inbox_count() from public, anon;
grant execute on function public.inbox_count() to authenticated;

-- 受け取る。ids を省くとまとめて受け取る。受け取った合計を返す
create or replace function public.claim_inbox(ids bigint[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it public.inbox_items;
  n integer := 0; pts integer := 0; xps integer := 0; sh integer := 0;
  lv_before integer; lv_after integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select level into lv_before from public.profiles where id = uid for update;
  for it in
    update public.inbox_items set claimed_at = now()
     where user_id = uid and claimed_at is null and expires_at > now()
       and (ids is null or id = any(ids))
    returning *
  loop
    n := n + 1;
    pts := pts + it.points; xps := xps + it.xp; sh := sh + it.shards;
    perform public.grant_points(uid, it.points, 'inbox_' || it.kind, it.id::text);
    perform public.grant_xp(uid, it.xp, 'inbox_' || it.kind, it.id::text, public.jst_today());
  end loop;
  if sh > 0 then update public.profiles set spare_shards = spare_shards + sh where id = uid; end if;
  select level into lv_after from public.profiles where id = uid;
  return jsonb_build_object('count', n, 'points', pts, 'xp', xps, 'shards', sh,
                            'level_up', case when lv_after > lv_before then lv_after end);
end $$;
revoke all on function public.claim_inbox(bigint[]) from public, anon;
grant execute on function public.claim_inbox(bigint[]) to authenticated;

-- 装備の★上げ：その装備のかけらが5つに足りない分は、汎用のかけらで埋める
create or replace function public.upgrade_boss_item(p_item text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); own integer; spare integer; use_spare integer;
begin
  select shards into own from public.user_boss_items
   where user_id = uid and item_id = p_item and stars < 5 for update;
  if own is null then raise exception 'not_enough_shards'; end if;
  select spare_shards into spare from public.profiles where id = uid for update;
  use_spare := greatest(0, 5 - own);
  if use_spare > spare then raise exception 'not_enough_shards'; end if;
  update public.user_boss_items set shards = shards - (5 - use_spare), stars = stars + 1, updated_at = now()
   where user_id = uid and item_id = p_item;
  if use_spare > 0 then update public.profiles set spare_shards = spare_shards - use_spare where id = uid; end if;
end $$;

-- ========== 2. ログインボーナス ==========
create table public.login_bonus_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  local_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, local_date)
);
alter table public.login_bonus_days enable row level security;
revoke all on public.login_bonus_days from anon;
revoke insert, update, delete on public.login_bonus_days from authenticated;
grant select on public.login_bonus_days to authenticated;
create policy login_bonus_days_select on public.login_bonus_days for select to authenticated using (user_id = auth.uid());

-- 曜日ごとの報酬（1=月 … 7=日）。月5pt・火かけら1・水10pt・木5pt・金かけら1・土10pt・日 宝箱（かけら3・30pt）
create or replace function public.login_bonus_reward(wd integer) returns jsonb
language sql immutable set search_path = '' as $$
  select case wd
    when 1 then '{"points":5,"shards":0}'
    when 2 then '{"points":0,"shards":1}'
    when 3 then '{"points":10,"shards":0}'
    when 4 then '{"points":5,"shards":0}'
    when 5 then '{"points":0,"shards":1}'
    when 6 then '{"points":10,"shards":0}'
    else '{"points":30,"shards":3,"box":true}'
  end::jsonb
$$;

-- アプリを開いたときに呼ぶ。今日がまだなら記録して報酬を受け取りボックスへ届ける。
-- 返す値：is_new（今日はじめて）、weekday（1=月）、count（今週の日数）、days（今週来た曜日）、reward（今日の報酬）
create or replace function public.login_bonus() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d date := public.jst_today();
  ws date := public.period_start('week', d);
  wd integer := extract(isodow from d)::integer;
  r jsonb := public.login_bonus_reward(wd);
  inserted boolean;
  cnt integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.login_bonus_days (user_id, local_date) values (uid, d) on conflict do nothing;
  get diagnostics cnt = row_count;
  inserted := cnt > 0;
  select count(*)::integer into cnt from public.login_bonus_days where user_id = uid and local_date between ws and d;
  if inserted then
    perform public.inbox_give(uid, 'login_bonus', 'ログインボーナス',
      format('%s日目 ・ %s', cnt,
             concat_ws('・',
               case when (r->>'shards')::integer > 0 then format('かけら%s', r->>'shards') end,
               case when (r->>'points')::integer > 0 then format('+%spt', r->>'points') end)),
      (r->>'points')::integer, 0, (r->>'shards')::integer, d::text);
  end if;
  return jsonb_build_object(
    'is_new', inserted, 'weekday', wd, 'count', cnt, 'reward', r,
    'days', (select coalesce(jsonb_agg(extract(isodow from local_date)::integer order by local_date), '[]'::jsonb)
               from public.login_bonus_days where user_id = uid and local_date between ws and d));
end $$;
revoke all on function public.login_bonus() from public, anon;
grant execute on function public.login_bonus() to authenticated;

-- ========== 3. 全国の個人ランキング ==========
-- period: 'week' | 'month'。比べるのは距離（採用された記録だけ＝daily_totals）。
-- その期間に1回以上走った人だけで順位を付ける。新人も順位は付けるが、画面では本人の順位の代わりに「新人」と伸びを出す。
-- 鍵アカウントの人は名前を出さない（「ランナー」と出し、プロフィールへ飛べない）。ブロックし合っている人は一覧から外す。
-- 返す値：runners（走った人数）、me（自分の順位・値・上位%・新人か・前の期間の自分）、
--         tiers（上位1/5/10/25/50%の境目の順位と、そこに届く距離）、rows（上位 lim 人と自分）
create or replace function public.national_ranking(period text default 'week', lim integer default 50, at_date date default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  d date := coalesce(at_date, public.jst_today());
  s date;
  e date;
  ps date;
  pe date;
  n integer;
  res jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if period not in ('week','month') then raise exception 'bad_period'; end if;
  lim := least(greatest(coalesce(lim, 50), 1), 100);
  s := public.period_start(period, d);
  e := least(public.period_end(period, d), d);
  ps := public.period_start(period, s - 1);
  pe := s - 1;

  create temp table if not exists _nat (uid uuid primary key, v numeric, last_end timestamptz, rnk integer) on commit drop;
  truncate _nat;
  insert into _nat
  select t.user_id, sum(t.distance_m), max(t.last_end_at),
         (rank() over (order by sum(t.distance_m) desc, max(t.last_end_at) asc nulls last))::integer
    from public.daily_totals t
   where t.local_date between s and e
   group by t.user_id
  having sum(t.distance_m) > 0;
  select count(*)::integer into n from _nat;

  -- 人数が少ないうちは 1%＝1位、5%＝3位まで、10%＝5位まで を最低にする（上の段ほど広くならないようにそろえる）
  with raw as (
    select p, greatest(ceil(n * p / 100.0)::integer, case p when 1 then 1 when 5 then 3 when 10 then 5 else 1 end) as c
      from unnest(array[1, 5, 10, 25, 50]) as p
  ),
  tier as (select p, max(c) over (order by p) as cut from raw)
  select jsonb_build_object(
    'runners', n,
    'period_start', s,
    'me', (select jsonb_build_object(
             'rank', x.rnk, 'value', coalesce(x.v, 0),
             'top_pct', case when x.rnk is not null and n > 0 then ceil(x.rnk * 100.0 / n)::integer end,
             'rookie', public.is_rookie(me),
             'prev_value', (select coalesce(sum(y.distance_m), 0) from public.daily_totals y
                             where y.user_id = me and y.local_date between ps and pe))
             from (select 1) one left join _nat x on x.uid = me),
    'tiers', (select coalesce(jsonb_agg(jsonb_build_object(
                'pct', tier.p, 'rank', least(tier.cut, n),
                'value', (select min(v) from _nat where rnk <= least(tier.cut, n))) order by tier.p), '[]'::jsonb)
                from tier where n > 0),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object(
               'user_id', case when pr.is_private and pr.id <> me then null else pr.id end,
               'nickname', case when pr.is_private and pr.id <> me then 'ランナー' else pr.nickname end,
               'avatar_url', case when pr.is_private and pr.id <> me then null else pr.avatar_url end,
               'avatar_color', pr.avatar_color, 'level', pr.level,
               'title', ct.name, 'frame', cf.code, 'name_color', cc.style->>'color',
               'value', x.v, 'rank', x.rnk, 'is_me', pr.id = me,
               'is_rookie', public.is_rookie(pr.id)) order by x.rnk, pr.nickname), '[]'::jsonb)
               from _nat x
               join public.profiles pr on pr.id = x.uid
               left join public.cosmetics ct on ct.id = pr.equipped_title
               left join public.cosmetics cf on cf.id = pr.equipped_frame
               left join public.cosmetics cc on cc.id = pr.equipped_color
              where (x.rnk <= lim or x.uid = me)
                and (x.uid = me or not public.is_blocked_between(me, x.uid))))
  into res;
  return res;
end $$;
revoke all on function public.national_ranking(text, integer, date) from public, anon;
grant execute on function public.national_ranking(text, integer, date) to authenticated;
