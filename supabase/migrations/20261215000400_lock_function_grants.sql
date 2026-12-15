-- 関数はログインした人だけが呼べるようにする（PUBLICへの既定の実行権限を外す）
revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public, anon;
grant execute on function
  public.jst_today(), public.is_blocked_between(uuid, uuid), public.is_league_member(uuid), public.is_league_admin(uuid),
  public.can_view_activities(uuid), public.preview_league(text), public.join_league(text, uuid),
  public.period_start(text, date), public.period_end(text, date),
  public.get_ranking(text, uuid, text, text, date), public.xp_needed(integer),
  public.ingest_activity(text, text, timestamptz, timestamptz, numeric, numeric, smallint, smallint, integer, boolean, integer, jsonb),
  public.my_raw_route(uuid), public.review_activity(uuid, boolean), public.buy_cosmetic(uuid), public.delete_my_account()
  to authenticated;
