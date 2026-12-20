import { Tabs } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { TabBar } from '@/components/tab-bar';
import { startAutoSync } from '@/features/import/sync';
import { onWelcomeFinished, openWelcomeIfNeeded } from '@/features/profile/onboarding';
import { shouldShowRecap } from '@/features/recap/data';
import { useAuth } from '@/lib/auth';

export default function TabsLayout() {
  const { session } = useAuth();
  // トークンの更新でセッションの中身は何度も変わるので、人（ID）が変わったときだけ動かす
  const uid = session?.user.id ?? null;
  const [ready, setReady] = useState(false);
  // はじめての人はニックネームを決めてもらう（1回だけ）。済んでいれば、週の最初に先週の結果発表を1回だけ出す
  useEffect(() => {
    setReady(false);
    if (!uid) return;
    let alive = true;
    const off = onWelcomeFinished(() => alive && setReady(true));
    const t = setTimeout(async () => {
      const done = await openWelcomeIfNeeded(uid).catch(() => true);
      if (!alive || !done) return;
      setReady(true);
      if (await shouldShowRecap()) router.push('/recap');
    }, 600);
    return () => {
      alive = false;
      off();
      clearTimeout(t);
    };
  }, [uid]);
  // ヘルスケア／ヘルスコネクトの取り込みは、はじめの設定が終わってから。
  // 先に許可の画面を出すと、ニックネーム入力のキーボードが許可の画面に重なってしまう
  useEffect(() => (uid && ready ? startAutoSync() : undefined), [uid, ready]);
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'ボス' }} />
      <Tabs.Screen name="feed" options={{ title: 'フィード' }} />
      <Tabs.Screen name="team" options={{ title: 'チーム' }} />
      <Tabs.Screen name="me" options={{ title: 'マイページ' }} />
    </Tabs>
  );
}
