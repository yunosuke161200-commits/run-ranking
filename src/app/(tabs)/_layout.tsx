import { router, Stack } from 'expo-router';
import { useEffect } from 'react';

import { startAutoSync } from '@/features/import/sync';
import { shouldShowRecap } from '@/features/recap/data';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function TabsLayout() {
  const { session } = useAuth();
  // ログイン中は、アプリを開くたびにヘルスケア／ヘルスコネクトから取り込む
  useEffect(() => (session ? startAutoSync() : undefined), [session]);
  // はじめての人はニックネームを決めてもらう。済んでいれば、週の最初に先週の結果発表を1回だけ出す
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      if (supabase && session) {
        const { data } = await supabase.from('profiles').select('onboarded').eq('id', session.user.id).single();
        if (!alive) return;
        if (data && !data.onboarded) return router.push({ pathname: '/welcome', params: { first: '1' } });
      }
      if (alive && (await shouldShowRecap())) router.push('/recap');
    }, 600);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [session]);
  // 下のタブバーはなし。ホームは全画面の地図で、ほかの画面は地図の上のウィンドウで開く
  return <Stack screenOptions={{ headerShown: false }} />;
}
