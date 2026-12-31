import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chamfer, FRAME, type Layer } from '@/components/rpg';
import { useIsAppAdmin } from '@/lib/app-admin';
import { headFont } from '@/constants/theme';
import { Emblem } from '@/features/boss/home-hud';

const CARD_BG = '#33271F';
/** 絵のカードの枠：金のふち＋こげ茶の面（角を切った形） */
const CARD: Layer[] = [
  { inset: 0, cut: 9, fill: { kind: 'linear', x1: 0.3, y1: 0, x2: 0.7, y2: 1, stops: [[0, '#C79A45'], [1, '#6E4A17']] } },
  { inset: 2, cut: 8, fill: CARD_BG },
];
/** 文字の側を暗くして、絵へつなぐ */
const FADE: Layer[] = [{ inset: 2, cut: 8, fill: { kind: 'linear', x1: 0, y1: 0, x2: 1, y2: 0, stops: [[0, CARD_BG, 1], [0.31, CARD_BG, 1], [0.62, CARD_BG, 0], [1, CARD_BG, 0]] } }];

const OPTIONS = [
  { key: 'free', name: 'フリーラン', sub: '好きな道を走る（ボスは見本）', img: require('@/assets/images/rpg/run-free.jpg'), what: 'アプリでのランの計測' },
  { key: 'route', name: 'コースを走る', sub: '保存したコースを走る', img: require('@/assets/images/rpg/run-route.jpg'), what: 'コースのストック' },
  { key: 'draw', name: 'コースを作る', sub: '地図に線を引く', img: require('@/assets/images/rpg/run-draw.jpg'), what: 'コースづくり' },
] as const;

/**
 * 「走る」を押したときの窓（ボスの窓 試作14 の「走り方をえらぶ」案A：横長の絵を3枚）。
 * 黒と金の窓に、絵のカードを縦に3枚。中身の画面はまだ準備中。
 */
export function RunMenu() {
  const insets = useSafeAreaInsets();
  const admin = useIsAppAdmin();
  const soon = (title: string, what: string) => router.push({ pathname: '/soon', params: { title, what } });
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(rise, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [rise]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,12,8,0.25)' }]} onPress={() => router.back()} accessibilityLabel="閉じる" />
      <Animated.View style={[s.win, { top: insets.top + 50, opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }]}>
        <Chamfer layers={FRAME} style={s.box}>
          <View style={s.head}>
            <Text style={s.title} accessibilityRole="header">走り方をえらぶ</Text>
            <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="とじる" hitSlop={10} style={s.x}>
              <Emblem name="x" size={20} />
            </Pressable>
          </View>
          <View style={s.rule} />
          {OPTIONS.map((o) => (
            <Pressable key={o.key} onPress={() => (o.key === 'free' ? router.replace('/play') : soon(o.name, o.what))} accessibilityRole="button" accessibilityLabel={`${o.name}。${o.sub}`}>
              {({ pressed }) => (
                <Chamfer layers={CARD} style={[s.card, pressed && { opacity: 0.85 }]}>
                  <Image source={o.img} style={s.pic} contentFit="cover" contentPosition="right" />
                  <Chamfer layers={FADE} style={StyleSheet.absoluteFill} pointerEvents="none" />
                  <View style={s.text} pointerEvents="none">
                    <Text style={s.name}>{o.name}</Text>
                    <Text style={s.sub}>{o.sub}</Text>
                  </View>
                </Chamfer>
              )}
            </Pressable>
          ))}
          {admin ? (
            <Pressable onPress={() => router.replace('/play?sim=1')} accessibilityRole="button" accessibilityLabel="動かずに試す（確認用）" hitSlop={8}>
              <Text style={s.sim}>動かずに試す（確認用・記録は残りません）</Text>
            </Pressable>
          ) : null}
        </Chamfer>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  win: { position: 'absolute', left: 10, right: 10 },
  box: { paddingTop: 16, paddingHorizontal: 18, paddingBottom: 19, gap: 13 },
  head: { alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  title: { ...headFont, fontSize: 26, color: '#fff', textShadowColor: '#000', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  x: { position: 'absolute', right: -4, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  rule: { height: 2, marginHorizontal: 16, marginTop: -8, backgroundColor: '#E2B550', opacity: 0.85 },
  sim: { textAlign: 'center', fontSize: 12, fontWeight: '700', color: '#BFAE8E', textDecorationLine: 'underline', paddingVertical: 2 },
  card: { height: 172, overflow: 'hidden', borderRadius: 2 },
  // 大きさは数字で指定する（上下の位置と縦横比だけだと、iPhone では幅が0になって絵が出なかった）
  pic: { position: 'absolute', right: 2, top: 2, height: 168, width: Math.round((168 * 480) / 340), borderRadius: 6 },
  text: { position: 'absolute', left: 18, top: 0, bottom: 0, justifyContent: 'center' },
  name: { ...headFont, fontSize: 22, lineHeight: 28, color: '#FFF6E2', textShadowColor: CARD_BG, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 5 },
  sub: { fontSize: 13, fontWeight: '700', lineHeight: 18, color: '#E6D6B8', textShadowColor: CARD_BG, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 5 },
});
