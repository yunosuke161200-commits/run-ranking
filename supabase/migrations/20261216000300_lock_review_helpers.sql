-- 内部だけで使う関数は、ログイン中の人からも直接呼べないようにする
-- （recent_weekly_median は他人の週ごとの距離の中央値を返せてしまうため）
revoke execute on function public.is_rookie(uuid) from authenticated;
revoke execute on function public.recent_weekly_median(uuid) from authenticated;
revoke execute on function public.pace_floor(numeric) from authenticated;
