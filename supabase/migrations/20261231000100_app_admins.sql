-- アプリ全体の管理者（リーグの管理者とは別）。確認用の機能を出す相手を決める。
-- 一覧はアプリからは読み書きできない。入れるときは SQL エディタで次のように行う：
--   insert into public.app_admins (user_id) values ('<auth.users の id>');
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

-- 自分が管理者かだけを答える（他の人の一覧は見えない）
create or replace function public.is_app_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;
revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;
