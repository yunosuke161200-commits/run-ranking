import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

/**
 * アプリ全体の管理者か（サーバーの app_admins に入っている人だけ true）。
 * 確認用の機能を出すかどうかにだけ使う。端末側では書き換えられない。
 */
export function useIsAppAdmin(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.rpc('is_app_admin').then(({ data }) => alive && setOk(data === true), () => {});
    return () => {
      alive = false;
    };
  }, []);
  return ok;
}
