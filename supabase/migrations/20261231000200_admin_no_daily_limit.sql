-- 1日のボス挑戦の上限：アプリの管理者（app_admins）には設けない。ほかの人は今までどおり1回。
create or replace function public.boss_daily_limit(uid uuid) returns integer
language sql stable set search_path = '' as $$
  select case when exists (select 1 from public.app_admins where user_id = uid) then 1000 else 1 end
$$;
