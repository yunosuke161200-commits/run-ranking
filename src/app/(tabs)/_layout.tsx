import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';

import { TabBar } from '@/components/tab-bar';
import { startAutoSync } from '@/features/import/sync';
import { useAuth } from '@/lib/auth';

export default function TabsLayout() {
  const { session } = useAuth();
  // ログイン中は、アプリを開くたびにヘルスケア／ヘルスコネクトから取り込む
  useEffect(() => (session ? startAutoSync() : undefined), [session]);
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
