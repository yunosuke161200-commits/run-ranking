import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Colors, Fonts, FontSize, tabular } from '@/constants/theme';

import type { Challenge } from './data';
import { bossById } from './master';

const STEP = 350;

/** 結果の演出：ダメージの内訳が1行ずつ出て、HPが減り、★が1つずつ点く */
export function BattleResult({ c }: { c: Challenge }) {
  const b = bossById(c.boss_id);
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
  }, []);

  const won = c.status === 'defeated' || !!c.raid?.defeated_at;
  const bd = c.breakdown;
  const base = bd?.base ?? 0;
  const lv = Math.round(base * (bd?.level_and_stats ?? 0));
  const gear = Math.round((base + lv) * (bd?.gear ?? 0));
  const course = Math.round(bd?.on_course ?? 0);
  const total = Math.round(c.damage ?? 0);
  const lines: [string, string][] = [
    [`走った距離 ${((c.distance_m ?? 0) / 1000).toFixed(1)}km`, `${Math.round(base)}`],
    ['レベル・ステータス', `+${lv}`],
    ...(gear > 0 ? ([['装備', `+${gear}`]] as [string, string][]) : []),
    ...(course > 0 ? ([['コースの上を走った', `+${course}`]] as [string, string][]) : []),
    ...(bd && bd.multiplier !== 1 ? ([['弱点・ルーキー・近所から', `×${bd.multiplier}`]] as [string, string][]) : []),
  ];
  const tEnd = (lines.length + 1) * STEP + 250;

  // HP（ソロは挑戦のHP。チームは結果だけ）
  const hp = c.mode === 'solo' ? c.hp ?? 0 : 0;
  const left = Math.max(0, hp - total);
  const ratio = useSharedValue(1);
  useEffect(() => {
    if (hp <= 0) return;
    ratio.value = reduce ? left / hp : withDelay(tEnd, withTiming(left / hp, { duration: 800 }));
  }, [hp, left, reduce, ratio, tEnd]);
  const bar = useAnimatedStyle(() => ({ width: `${ratio.value * 100}%` }));

  // ★を1つずつ
  const stars = c.reward?.stars ?? 0;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!stars) return;
    if (reduce) return setShown(stars);
    let k = 0;
    let iv: ReturnType<typeof setInterval> | undefined;
    const t = setTimeout(() => {
      iv = setInterval(() => {
        k += 1;
        setShown(k);
        if (k >= stars && iv) clearInterval(iv);
      }, 320);
    }, tEnd + 700);
    return () => {
      clearTimeout(t);
      if (iv) clearInterval(iv);
    };
  }, [stars, reduce, tEnd]);

  const enter = (i: number) => (reduce ? undefined : FadeInDown.delay(250 + i * STEP).duration(300));
  const label = c.status === 'defeated' ? '撃破！' : c.status === 'done' ? (won ? 'チームで撃破！' : 'チームに貢献') : c.status === 'failed' ? 'あと少し' : '結果';

  return (
    <View style={{ gap: 14 }}>
      <View style={[styles.arena, { backgroundColor: b?.color ?? Colors.card }]}>
        <View style={[styles.big, { backgroundColor: b?.color ?? Colors.card }, !won && c.status === 'failed' && { opacity: 0.9 }]}>
          <Text style={styles.bigText}>{b ? b.name.split('の')[0] : '？'}</Text>
        </View>
        <View style={[styles.ribbon, won ? { backgroundColor: Colors.gold } : { backgroundColor: '#FFFFFF' }]}>
          <Text style={styles.ribbonText}>{label}</Text>
        </View>
      </View>

      {hp > 0 ? (
        <View style={{ gap: 6 }}>
          <View style={styles.between}>
            <Text style={styles.sub}>{c.boss_name}</Text>
            <Text style={[styles.sub, tabular]}>
              HP {left} / {hp}
            </Text>
          </View>
          <View style={styles.hp} accessibilityLabel={`残りHP ${left}`}>
            <Animated.View style={[styles.hpFill, bar]} />
          </View>
        </View>
      ) : null}

      <View>
        {lines.map(([k, v], i) => (
          <Animated.View key={k} entering={enter(i)} style={styles.ln}>
            <Text style={styles.lnK}>{k}</Text>
            <Text style={[styles.lnV, tabular]}>{v}</Text>
          </Animated.View>
        ))}
        <Animated.View entering={enter(lines.length)} style={[styles.ln, { borderBottomWidth: 0 }]}>
          <Text style={[styles.lnK, { fontSize: 18, color: Colors.text, fontWeight: '800' }]}>与えたダメージ</Text>
          <Text style={[styles.lnV, tabular, { fontSize: 22 }]}>{total}</Text>
        </Animated.View>
      </View>

      {c.reward ? (
        <Animated.View entering={reduce ? undefined : FadeIn.delay(tEnd + 500)} style={styles.item}>
          <Text style={styles.sub}>{c.reward.medal ? 'ソロ討伐メダル！ ★を2回引いて良い方' : '手に入ったアイテム'}</Text>
          <Text style={styles.itemName}>{c.item_name}</Text>
          <Text style={styles.stars} accessibilityLabel={`星${stars}`}>
            <Text style={{ color: Colors.gold }}>{'★'.repeat(shown)}</Text>
            <Text style={{ color: Colors.line }}>{'★'.repeat(Math.max(0, 5 - shown))}</Text>
          </Text>
          {shown >= stars && stars >= 4 ? <Text style={styles.hit}>当たり！</Text> : null}
          <Text style={styles.sub}>
            {c.reward.shard ? `持っている★${c.reward.owned_stars}の方が上なので、かけらになりました` : '図鑑に記録しました・フィードに討伐カードが出ます'}
          </Text>
        </Animated.View>
      ) : null}

      {c.status === 'failed' ? (
        <View style={styles.lose}>
          <Text style={styles.loseT}>あとHP {left}</Text>
          <Text style={styles.sub}>次は約{(left / 10).toFixed(1)}km多く走れば倒せます。ボスが出ている間なら、もう一度ねらえます</Text>
        </View>
      ) : null}

      {c.raid ? (
        <View style={styles.lose}>
          <Text style={styles.loseT}>チームの今週 合計 {Math.round(c.raid.damage)} ダメージ</Text>
          <Text style={styles.sub}>{c.raid.defeated_at ? '撃破済み。参加した全員に宝箱が届きました' : 'みんなで削っています。撃破すると参加した全員に宝箱'}</Text>
        </View>
      ) : null}

      {c.reward || c.status === 'done' ? (
        <Pressable onPress={() => router.navigate('/feed')} accessibilityRole="button" style={styles.go}>
          <Text style={styles.goText}>フィードで見る</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={() => router.dismissTo('/')} accessibilityRole="button" style={[styles.go, styles.goSub]}>
        <Text style={[styles.goText, { color: Colors.text }]}>地図に戻る</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  arena: { height: 210, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  big: {
    width: 130, height: 130, borderRadius: 65, borderWidth: 4, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 15, shadowOffset: { width: 0, height: 10 }, elevation: 8,
  },
  bigText: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  ribbon: { position: 'absolute', left: 14, top: 12, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  ribbonText: { fontSize: 12, fontWeight: '800', color: '#000000' },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  sub: { fontSize: FontSize.small, color: Colors.textSub, lineHeight: 19 },
  hp: { height: 14, backgroundColor: Colors.track, borderRadius: 9, overflow: 'hidden' },
  hpFill: { height: '100%', backgroundColor: Colors.down, borderRadius: 9 },
  ln: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#262626' },
  lnK: { fontSize: 14, color: Colors.textSub },
  lnV: { fontSize: 15, color: Colors.text, fontFamily: Fonts.num },
  item: { backgroundColor: Colors.card, borderRadius: 16, padding: 16, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: Colors.gold },
  itemName: { fontSize: FontSize.h3, fontWeight: '800', color: Colors.text },
  stars: { fontSize: 28, letterSpacing: 2 },
  hit: { fontSize: 15, fontWeight: '800', color: Colors.gold },
  lose: { backgroundColor: '#2A1A19', borderRadius: 16, padding: 14, gap: 4 },
  loseT: { fontSize: 16, color: Colors.text, fontWeight: '800' },
  go: { minHeight: 52, borderRadius: 14, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center' },
  goSub: { backgroundColor: '#2F2F2F' },
  goText: { fontSize: 16, fontWeight: '800', color: Colors.onBrand },
});
