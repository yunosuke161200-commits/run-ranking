-- 装備の付けかえと、二つ名（前の言葉＋後ろの言葉）
--
-- 装備：部位ごとに「付ける装備」を選べる。選んでいない部位は今までどおり「おまかせ」（持っている中で一番効くもの）。
--       選んだ部位は、その装備だけが効く（条件を満たしたときだけ）。
-- 二つ名：言葉は条件（レベル・走った回数・ボスの撃破など）を満たすと増える。言葉の一覧と条件は仮。
--         選んだ組み合わせは cosmetics（kind='title'）の1行として持つので、ランキングやプロフィールは今までの title のまま出る。

-- ========== 装備 ==========
create table public.user_gear (
  user_id uuid not null references public.profiles(id) on delete cascade,
  slot text not null check (slot in ('head','tops','hands','pants','shoes')),
  item_id text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, slot),
  foreign key (user_id, item_id) references public.user_boss_items(user_id, item_id) on delete cascade
);
alter table public.user_gear enable row level security;
revoke all on public.user_gear from anon;
revoke insert, update, delete on public.user_gear from authenticated;
grant select on public.user_gear to authenticated;
create policy user_gear_select on public.user_gear for select to authenticated using (user_id = auth.uid());

-- 装備の合計：選んだ部位はその装備だけ、選んでいない部位は一番効くもの。0.3まで
create or replace function public.boss_gear_bonus(uid uuid, a public.activities, b public.bosses, on_course_m numeric)
returns numeric
language sql stable security definer set search_path = '' as $$
  select least(coalesce(sum(best), 0), 0.30) from (
    select max(public.boss_star_bonus(i.rarity, ui.stars) + case when i.boss_id = b.id then 0.03 else 0 end) as best
      from public.user_boss_items ui
      join public.boss_items i on i.id = ui.item_id
      left join public.user_gear g on g.user_id = ui.user_id and g.slot = i.slot
     where ui.user_id = uid
       and (g.item_id is null or g.item_id = ui.item_id)
       and public.boss_item_condition_met(i.cond, a, on_course_m, b.lap_m)
     group by i.slot) s
$$;

-- 装備の画面：部位ごとに選んでいる装備、全部の装備（持っているか、★、かけら、効き目、手に入れ方）
create or replace function public.my_gear() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'spare_shards', (select spare_shards from public.profiles where id = auth.uid()),
    'equipped', (select coalesce(jsonb_object_agg(g.slot, g.item_id), '{}'::jsonb) from public.user_gear g where g.user_id = auth.uid()),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', i.id, 'name', i.name, 'slot', i.slot, 'rarity', i.rarity, 'cond', i.cond,
                'boss_id', i.boss_id, 'boss_name', b.name,
                'owned', ui.item_id is not null, 'stars', ui.stars, 'shards', ui.shards,
                'bonus', case when ui.item_id is not null then public.boss_star_bonus(i.rarity, ui.stars) end)
                order by i.slot, ui.stars desc nulls last, i.id), '[]'::jsonb)
                from public.boss_items i
                join public.bosses b on b.id = i.boss_id and b.is_active
                left join public.user_boss_items ui on ui.item_id = i.id and ui.user_id = auth.uid()
               where i.slot <> 'pet'))
$$;
revoke all on function public.my_gear() from public, anon;
grant execute on function public.my_gear() to authenticated;

-- 装備を付ける。item を null にすると「おまかせ」に戻す
create or replace function public.equip_gear(p_slot text, p_item text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_slot not in ('head','tops','hands','pants','shoes') then raise exception 'bad_slot'; end if;
  if p_item is null then
    delete from public.user_gear where user_id = uid and slot = p_slot;
    return;
  end if;
  if not exists (select 1 from public.user_boss_items ui join public.boss_items i on i.id = ui.item_id
                  where ui.user_id = uid and ui.item_id = p_item and i.slot = p_slot) then
    raise exception 'item_not_owned';
  end if;
  insert into public.user_gear (user_id, slot, item_id) values (uid, p_slot, p_item)
  on conflict (user_id, slot) do update set item_id = excluded.item_id, updated_at = now();
end $$;
revoke all on function public.equip_gear(text, text) from public, anon;
grant execute on function public.equip_gear(text, text) to authenticated;

-- ========== 二つ名 ==========
create table public.title_words (
  id text primary key,
  part text not null check (part in ('pre','post')),
  word text not null,
  rule jsonb not null,          -- {"type":"start"} / {"type":"level","n":5} / {"type":"runs","n":10} / {"type":"km","n":100}
                                -- {"type":"defeats","n":1} / {"type":"honki","n":1} / {"type":"early","n":5} / {"type":"night","n":5} / {"type":"team"}
  hint text not null,           -- まだのときに出す手に入れ方
  sort smallint not null default 0
);
alter table public.title_words enable row level security;
revoke all on public.title_words from anon;
revoke insert, update, delete on public.title_words from authenticated;
grant select on public.title_words to authenticated;
create policy title_words_select on public.title_words for select to authenticated using (true);

alter table public.profiles add column if not exists title_pre text references public.title_words(id) on delete set null;
alter table public.profiles add column if not exists title_post text references public.title_words(id) on delete set null;

-- 言葉（仮）。前の言葉は「〜の」、後ろの言葉は人を表す言葉
insert into public.title_words (id, part, word, rule, hint, sort) values
  ('p_hajimari', 'pre', 'はじまりの',   '{"type":"start"}',            'はじめから持っている', 1),
  ('p_mainichi', 'pre', '毎日の',       '{"type":"runs","n":10}',      '10回走る', 2),
  ('p_asayake',  'pre', '朝焼けの',     '{"type":"early","n":5}',      '朝7時前に5回走りはじめる', 3),
  ('p_yoru',     'pre', '真夜中の',     '{"type":"night","n":5}',      '夜9時以降に5回走りはじめる', 4),
  ('p_hayate',   'pre', '疾風の',       '{"type":"level","n":10}',     'Lv.10になる', 5),
  ('p_tetsu',    'pre', '鉄脚の',       '{"type":"km","n":300}',       '合計300km走る', 6),
  ('p_mugen',    'pre', '無限の',       '{"type":"km","n":1000}',      '合計1,000km走る', 7),
  ('p_nakama',   'pre', '仲間思いの',   '{"type":"team"}',             'チームに入る', 8),
  ('p_ikari',    'pre', '怒涛の',       '{"type":"defeats","n":10}',   'ボスを10回倒す', 9),
  ('p_densetsu', 'pre', '伝説の',       '{"type":"level","n":30}',     'Lv.30になる', 10),
  ('s_runner',   'post', 'ランナー',    '{"type":"start"}',            'はじめから持っている', 1),
  ('s_hashiriya','post', '走り屋',      '{"type":"runs","n":30}',      '30回走る', 2),
  ('s_tabibito', 'post', '旅人',        '{"type":"km","n":100}',       '合計100km走る', 3),
  ('s_bosskari', 'post', 'ボス狩り',    '{"type":"defeats","n":1}',    'ボスを1回倒す', 4),
  ('s_hunter',   'post', '討伐者',      '{"type":"honki","n":1}',      'ソロの本気でボスを倒す', 5),
  ('s_yusha',    'post', '勇者',        '{"type":"defeats","n":30}',   'ボスを30回倒す', 6),
  ('s_ou',       'post', '王',          '{"type":"level","n":20}',     'Lv.20になる', 7),
  ('s_nakama',   'post', '相棒',        '{"type":"team"}',             'チームに入る', 8)
on conflict (id) do nothing;

-- 本人のいまの数字（言葉の条件を調べるため）
create or replace function public.title_stats(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'level', (select level from public.profiles where id = uid),
    'runs', (select count(*) from public.activities where user_id = uid and status = 'accepted'),
    'km', (select coalesce(sum(distance_m), 0) / 1000 from public.activities where user_id = uid and status = 'accepted'),
    'early', (select count(*) from public.activities where user_id = uid and status = 'accepted'
               and extract(hour from started_at at time zone 'Asia/Tokyo') < 7),
    'night', (select count(*) from public.activities where user_id = uid and status = 'accepted'
               and extract(hour from started_at at time zone 'Asia/Tokyo') >= 21),
    'defeats', (select coalesce(sum(defeats), 0) from public.user_boss_progress where user_id = uid),
    'honki', (select coalesce(sum(solo_honki_defeats), 0) from public.user_boss_progress where user_id = uid),
    'team', exists (select 1 from public.league_members where user_id = uid))
$$;
revoke all on function public.title_stats(uuid) from public, anon, authenticated;

create or replace function public.title_word_unlocked(rule jsonb, st jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case rule->>'type'
    when 'start' then true
    when 'team' then (st->>'team')::boolean
    else coalesce((st->>(rule->>'type'))::numeric, 0) >= (rule->>'n')::numeric end
$$;
revoke all on function public.title_word_unlocked(jsonb, jsonb) from public, anon, authenticated;

-- 二つ名の画面：言葉の一覧（持っているか、手に入れ方）と、いま付けている言葉
create or replace function public.my_title_words() returns jsonb
language sql stable security definer set search_path = '' as $$
  with st as (select public.title_stats(auth.uid()) as v)
  select jsonb_build_object(
    'pre', (select title_pre from public.profiles where id = auth.uid()),
    'post', (select title_post from public.profiles where id = auth.uid()),
    'words', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', w.id, 'part', w.part, 'word', w.word, 'hint', w.hint,
                'unlocked', public.title_word_unlocked(w.rule, st.v)) order by w.part, w.sort), '[]'::jsonb)
                from public.title_words w, st))
$$;
revoke all on function public.my_title_words() from public, anon;
grant execute on function public.my_title_words() to authenticated;

-- 二つ名を付ける。どちらも null で外す。片方だけは不可
create or replace function public.set_title(p_pre text, p_post text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  st jsonb;
  wp public.title_words; ws public.title_words;
  full_name text; cid uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_pre is null and p_post is null then
    update public.profiles set title_pre = null, title_post = null, equipped_title = null where id = uid;
    return null;
  end if;
  select * into wp from public.title_words where id = p_pre and part = 'pre';
  select * into ws from public.title_words where id = p_post and part = 'post';
  if wp.id is null or ws.id is null then raise exception 'bad_word'; end if;
  st := public.title_stats(uid);
  if not public.title_word_unlocked(wp.rule, st) or not public.title_word_unlocked(ws.rule, st) then
    raise exception 'word_locked';
  end if;
  full_name := wp.word || ws.word;
  insert into public.cosmetics (kind, code, name, price_points, unlock_rule)
  values ('title', 'w:' || wp.id || ':' || ws.id, full_name, null, jsonb_build_object('type', 'words'))
  on conflict (code) do update set name = excluded.name
  returning id into cid;
  insert into public.user_cosmetics (user_id, cosmetic_id) values (uid, cid) on conflict do nothing;
  update public.profiles set title_pre = wp.id, title_post = ws.id, equipped_title = cid where id = uid;
  return full_name;
end $$;
revoke all on function public.set_title(text, text) from public, anon;
grant execute on function public.set_title(text, text) to authenticated;
