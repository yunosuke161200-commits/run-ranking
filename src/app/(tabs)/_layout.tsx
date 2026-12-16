import { Tabs } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { TabBar } from '@/components/tab-bar';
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
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'ランキング' }} />
      <Tabs.Screen name="feed" options={{ title: 'フィード' }} />
      <Tabs.Screen name="missions" options={{ title: 'ミッション' }} />
      <Tabs.Screen name="team" options={{ title: 'チーム' }} />
      <Tabs.Screen name="me" options={{ title: 'マイページ' }} />
    </Tabs>
  );
}
