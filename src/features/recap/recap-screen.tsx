import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Hero } from '@/components/hero';
import { IconArrowUp, IconCrown } from '@/components/icons';
import { Colors, FontSize, Radius, Space, tabular } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';

import { loadRecap, markRecapSeen, type Recap } from './data';

/** S-32 月曜の結果発表（先週のまとめを1枚ずつ見せる） */
export function RecapScreen() {
  const q = useAsync(loadRecap, []);
  const [i, setI] = useState(0);
  useEffect(() => {
    markRecapSeen();
  }, []);
  const r = q.data;
  const slides = r ? buildSlides(r) : [];
  const last = i >= slides.length - 1;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const share = () => {
    if (!r) return;
    const best = r.places[0];
    Share.share({
      message: `先週は${r.km.toFixed(1)}km、${r.days}日走りました${best ? `。${best.name}で${best.rank}位` : ''}（ランキングラン）`,
    }).catch(() => {});
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}>
        <View style={styles.dots}>
          {slides.map((_, k) => (
            <View key={k} style={[styles.dot, k <= i && { backgroundColor: Colors.brand }]} />
          ))}
        </View>
        <Pressable onPress={close} accessibilityRole="button" hitSlop={12}>
          <Text style={styles.skip}>閉じる</Text>
        </Pressable>
      </View>

      <Pressable style={{ flex: 1, justifyContent: 'center' }} onPress={() => !last && setI(i + 1)} accessibilityRole="button" accessibilityLabel="次へ">
        {!r ? (
          q.error ? <Text style={styles.small}>読み込めませんでした</Text> : <ActivityIndicator color={Colors.brand} />
        ) : (
          <Animated.View key={i} entering={FadeInDown.duration(380)}>
            <Hero style={styles.card}>{slides[i]}</Hero>
          </Animated.View>
        )}
      </Pressable>

      <View style={styles.bottom}>
        {last ? (
          <>
            <Pressable onPress={share} accessibilityRole="button" style={[styles.btn, { backgroundColor: Colors.brand }]}>
              <Text style={[styles.btnText, { color: Colors.onBrand }]}>結果を共有する</Text>
            </Pressable>
            <Pressable onPress={close} accessibilityRole="button" style={[styles.btn, { borderWidth: 1, borderColor: Colors.line }]}>
              <Text style={styles.btnText}>今週もがんばる</Text>
            </Pressable>
          </>
        ) : (
          <Pressable onPress={() => setI(i + 1)} accessibilityRole="button" style={[styles.btn, { backgroundColor: Colors.brand }]}>
            <Text style={[styles.btnText, { color: Colors.onBrand }]}>次へ</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

function buildSlides(r: Recap) {
  const diff = r.km - r.prev_km;
  const s: React.ReactNode[] = [];
  const ws = new Date(`${r.week_start}T00:00:00Z`);
  const we = new Date(ws.getTime() + 6 * 86400_000);
  s.push(
    <>
      <Text style={styles.kicker}>
        先週（{ws.getUTCMonth() + 1}/{ws.getUTCDate()}〜{we.getUTCMonth() + 1}/{we.getUTCDate()}）の結果発表
      </Text>
      <Text style={[styles.hero, tabular]}>
        {r.km.toFixed(1)}
        <Text style={styles.heroUnit}> km</Text>
      </Text>
      <Text style={styles.line}>
        {r.days}日・{r.runs}回走りました
      </Text>
      {r.prev_km > 0 ? (
        <Text style={[styles.delta, { color: diff >= 0 ? '#FFFFFF' : 'rgba(255,255,255,0.7)' }]}>
          {diff >= 0 ? `前の週より ${diff.toFixed(1)}km 多く走りました` : `前の週より ${(-diff).toFixed(1)}km 少なめでした`}
        </Text>
      ) : null}
    </>,
  );
  for (const p of r.places) {
    const up = p.prev_rank ? p.prev_rank - p.rank : 0;
    s.push(
      <>
        <Text style={styles.kicker}>{p.name}</Text>
        {p.rank === 1 ? <IconCrown width={52} height={36} color={Colors.gold} /> : null}
        <Text style={[styles.hero, tabular, p.rank <= 3 && { color: [Colors.goldText, Colors.silverText, Colors.bronzeText][p.rank - 1] }]}>
          {p.rank}
          <Text style={styles.heroUnit}> 位</Text>
        </Text>
        <Text style={styles.line}>{p.runners}人中</Text>
        {up > 0 ? (
          <View style={styles.upRow}>
            <IconArrowUp color="#FFFFFF" />
            <Text style={[styles.delta, { color: '#FFFFFF' }]}>前の週から{up}つ上がりました</Text>
          </View>
        ) : null}
        {p.rank === 1 ? <Text style={styles.small}>殿堂入りしました。マイページに残ります</Text> : null}
      </>,
    );
  }
  s.push(
    <>
      <Text style={styles.kicker}>積み上げたもの</Text>
      <View style={styles.grid}>
        <Stat n={`+${r.xp.toLocaleString('ja-JP')}`} label="経験値" />
        <Stat n={`Lv.${r.level}`} label={r.level_ups ? `${r.level_ups}回レベルアップ` : '今のレベル'} />
        <Stat n={`${r.missions}`} label="ミッション達成" />
        <Stat n={`+${r.points}`} label="ポイント" />
      </View>
    </>,
  );
  s.push(
    <>
      <Text style={styles.kicker}>仲間から</Text>
      <Text style={[styles.hero, tabular]}>
        {r.cheers}
        <Text style={styles.heroUnit}> 回</Text>
      </Text>
      <Text style={styles.line}>応援をもらいました</Text>
      {r.pbs ? <Text style={styles.delta}>区間の自己ベストを{r.pbs}回更新</Text> : null}
      <Text style={styles.small}>今週も、仲間の記録に応援を送りましょう</Text>
    </>,
  );
  return s;
}

function Stat({ n, label }: { n: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statN, tabular]}>{n}</Text>
      <Text style={styles.statL}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background, paddingHorizontal: Space.l },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 },
  dots: { flex: 1, flexDirection: 'row', gap: 4 },
  dot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.track },
  skip: { color: Colors.textSub, fontSize: FontSize.small, fontWeight: '700' },
  card: { borderRadius: 26, paddingVertical: 36, paddingHorizontal: 24, alignItems: 'center', gap: 10 },
  kicker: { fontSize: FontSize.small, fontWeight: '700', color: 'rgba(255,255,255,0.75)', textAlign: 'center' },
  hero: { fontSize: 72, fontWeight: '800', color: Colors.onHero, lineHeight: 80 },
  heroUnit: { fontSize: FontSize.h2, fontWeight: '700', color: 'rgba(255,255,255,0.75)' },
  line: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.onHero },
  delta: { fontSize: FontSize.body, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  upRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  small: { fontSize: FontSize.small, color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  stat: { width: '47%', backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 14, paddingVertical: 14, alignItems: 'center', gap: 2 },
  statN: { fontSize: FontSize.h2, fontWeight: '800', color: Colors.onHero },
  statL: { fontSize: FontSize.tiny, fontWeight: '600', color: 'rgba(255,255,255,0.7)' },
  bottom: { gap: 10, paddingBottom: Space.l, paddingTop: Space.l },
  btn: { height: 50, borderRadius: Radius.button, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: FontSize.body, fontWeight: '800', color: Colors.text },
});
