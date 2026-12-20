import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';

import { Btn, Num, Win } from '@/components/gui';
import { Colors } from '@/constants/theme';
import { BONUS_REWARDS, rewardText } from '@/features/rewards/data';
import { BonusWeek } from '@/features/rewards/parts';

/**
 * ログインボーナス（その日はじめて開いたときに出る小さなウィンドウ）。
 * ?wd=今日の曜日(1=月)&count=今週の日数&days=1,2,4 — 中身はホームで login_bonus を呼んだ結果
 */
export default function BonusWindow() {
  const q = useLocalSearchParams<{ wd?: string; count?: string; days?: string }>();
  const wd = Math.min(7, Math.max(1, Number(q.wd) || 1));
  const count = Number(q.count) || 1;
  const days = (q.days ?? String(wd)).split(',').map(Number).filter((x) => x >= 1 && x <= 7);
  const r = BONUS_REWARDS[wd - 1];
  return (
    <Win title="ログインボーナス" short>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: Colors.text }}>今週 {count} 日目</Text>
        {r.points ? (
          <Text>
            <Num style={{ fontSize: 34 }}>+{r.points}</Num>
            <Text style={{ fontSize: 13, color: Colors.text }}> pt</Text>
          </Text>
        ) : null}
        {r.shards ? <Text style={{ fontSize: r.points ? 14 : 22, fontWeight: '700', color: Colors.text }}>{r.box ? '宝箱：' : ''}かけら ×{r.shards}</Text> : null}
        <Text style={{ fontSize: 12, color: Colors.textSub, marginTop: 4 }}>受け取りボックスに届きました</Text>
      </View>
      <View style={{ marginTop: 16 }}>
        <BonusWeek days={days} today={wd} />
      </View>
      <Text style={{ fontSize: 11, color: Colors.textSub, textAlign: 'center', marginTop: 12 }}>
        日曜は宝箱（{rewardText(BONUS_REWARDS[6])}）。休んでも大丈夫。
      </Text>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <Btn label="とじる" onPress={() => router.back()} style={{ flex: 1 }} />
        <Btn pri label="ボックスを見る" onPress={() => router.replace({ pathname: '/inbox', params: { tab: 'get' } })} style={{ flex: 1.4 }} />
      </View>
    </Win>
  );
}
