/**
 * 倒した画面（ボスの窓 試作22 で決定）。台座は出さない。
 * DEFEAT! と宝箱 →（押す）震える → パーンと開く → アイテムが1個ずつ飛び出して上に並ぶ（いちばん珍しいものは最後）
 * → 虹（いちばん上のレア）があれば特別な演出と LEGENDARY! → 報酬の窓。途中で画面を押すと、虹の場面以外はとばせる。
 *
 * 宝箱の絵は仮（金の紋章のアイコン）。立体の宝箱ができたら `chest` に差し替える。
 * 報酬・数字はサーバーが決めた結果（result）。result がないとき（見本）だけ、昔の見本の報酬を出す。
 */
import { Image } from 'expo-image';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Polygon } from 'react-native-svg';

import { Chamfer, FRAME, GoldButton, type Metal, Rpg, metalLayers } from '@/components/rpg';
import { Fonts, headFont } from '@/constants/theme';
import { Emblem } from '@/features/boss/home-hud';

import type { RunResult } from './run-api';

/** いちばん上のレアが出たときの大きな文字（あとで変わるかもしれないので1か所に置く） */
export const LEGEND_WORD = 'LEGENDARY!';

type Reward = { key: string; src: number; metal: Metal; n: number; name: string };
/** サーバーの素材の名前（key）と、絵・枠の色・表示名の対応 */
const LOOK: Record<string, Omit<Reward, 'n' | 'key'>> = {
  shell: { src: require('@/assets/images/rpg/mat-shell.png'), metal: 'copper', name: '貝がら' },
  ma: { src: require('@/assets/images/rpg/mat-ma.png'), metal: 'silver', name: '魔石' },
  kou: { src: require('@/assets/images/rpg/mat-kou.png'), metal: 'silver', name: '鉱石' },
  shou: { src: require('@/assets/images/rpg/mat-shou.png'), metal: 'gold', name: '晶石' },
  shin_mizuham: { src: require('@/assets/images/rpg/item-shin.png'), metal: 'rainbow', name: 'ミズハムの真髄' },
};
const BASE: Reward[] = [
  { key: 'shell', src: require('@/assets/images/rpg/mat-shell.png'), metal: 'copper', n: 3, name: '貝がら' },
  { key: 'ma', src: require('@/assets/images/rpg/mat-ma.png'), metal: 'silver', n: 5, name: '魔石' },
  { key: 'kou', src: require('@/assets/images/rpg/mat-kou.png'), metal: 'silver', n: 2, name: '鉱石' },
  { key: 'shou', src: require('@/assets/images/rpg/mat-shou.png'), metal: 'gold', n: 1, name: '晶石' },
];
const LEGEND: Reward = { key: 'shin', src: require('@/assets/images/rpg/item-shin.png'), metal: 'rainbow', n: 1, name: 'ミズハムの真髄' };
const RAINBOW = ['#ff5d5d', '#ffb340', '#ffe95a', '#5fdc7a', '#4fc4f5', '#8f7bf5', '#f56fd0'];

/** 見本では、2回に1回 虹が出る（両方の演出を見られるように） */
let demoCount = 0;

const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');

/** 宝箱の後ろの光の筋（ゆっくり回る） */
function Rays({ size, colors, speed = 12000 }: { size: number; colors: string[]; speed?: number }) {
  const r = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(r, { toValue: 1, duration: speed, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [r, speed]);
  const n = 18;
  const c = size / 2;
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate: r.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }} pointerEvents="none">
      <Svg width={size} height={size}>
        <G>
          {Array.from({ length: n }, (_, i) => {
            const t = (i / n) * Math.PI * 2;
            const w = Math.PI / n / 1.6;
            const p = (a: number) => `${c + Math.cos(a) * c},${c + Math.sin(a) * c}`;
            return <Polygon key={i} points={`${c},${c} ${p(t - w)} ${p(t + w)}`} fill={colors[i % colors.length]} opacity={0.42} />;
          })}
        </G>
      </Svg>
    </Animated.View>
  );
}

function ItemBox({ r, size = 52 }: { r: Reward; size?: number }) {
  return (
    <View>
      <Chamfer layers={metalLayers(r.metal)} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Image source={r.src} style={{ width: size * 0.78, height: size * 0.78 }} contentFit="contain" />
      </Chamfer>
      <Text style={s.cnt}>×{r.n}</Text>
    </View>
  );
}

type Stage = 'closed' | 'shake' | 'items' | 'legend' | 'window';

export function DefeatView({ km, sec, onNext, chest, forceLegend, result }: { km: number; sec: number; onNext: () => void; chest?: (open: boolean) => ReactNode; forceLegend?: boolean; result?: RunResult | null }) {
  const insets = useSafeAreaInsets();
  const rew = result?.reward ?? null;
  // 結果があればサーバーの報酬。なければ見本（2回に1回 虹）。?legend=1 は確認用に虹を必ず出す
  const legend = useMemo(() => (rew ? rew.legend || !!forceLegend : forceLegend || demoCount++ % 2 === 1), [rew, forceLegend]);
  const base = useMemo(() => {
    if (!rew) return BASE;
    return rew.items.filter((i) => LOOK[i.key] && LOOK[i.key].metal !== 'rainbow').map((i) => ({ key: i.key, n: i.n, ...LOOK[i.key] }));
  }, [rew]);
  const legendItem = useMemo(() => {
    const l = rew?.items.find((i) => LOOK[i.key]?.metal === 'rainbow');
    return l ? { key: l.key, n: l.n, ...LOOK[l.key] } : LEGEND;
  }, [rew]);
  const items = useMemo(() => (legend ? [...base, legendItem] : base), [legend, base, legendItem]);
  const [stage, setStage] = useState<Stage>('closed');
  const [shown, setShown] = useState(0);
  const [legendIn, setLegendIn] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const head = useRef(new Animated.Value(0)).current;
  const win = useRef(new Animated.Value(0)).current;
  const lg = useRef(new Animated.Value(0)).current;
  const flies = useRef(items.map(() => new Animated.Value(0))).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    Animated.spring(head, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }).start();
  }, [head]);

  const baseN = base.length;
  const openChest = () => {
    if (stage !== 'closed') return;
    setStage('shake');
    // 震える（だんだん強く）→ パーンと開く
    Animated.sequence(
      [3, -3, 5, -5, 7, -7, 9, -9, 0].map((v, i) => Animated.timing(shake, { toValue: v, duration: 60 + i * 4, useNativeDriver: true })),
    ).start(() => {
      setStage('items');
      Animated.sequence([Animated.timing(pop, { toValue: 1, duration: 120, useNativeDriver: true }), Animated.timing(pop, { toValue: 0, duration: 380, useNativeDriver: true })]).start();
      // ふつうの報酬を1個ずつ（1.1倍の速さ）
      for (let i = 0; i < baseN; i++) later(250 + i * 380, () => fly(i));
      const after = 250 + baseN * 380 + 300;
      if (legend) later(after, startLegend);
      else later(after + 200, showWindow);
    });
  };
  const fly = (i: number) => {
    setShown((n) => Math.max(n, i + 1));
    Animated.timing(flies[i], { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  };
  const startLegend = () => {
    setStage('legend');
    Animated.timing(lg, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    later(1400, () => setLegendIn(true));
    later(4200, endLegend);
  };
  const endLegend = () => {
    Animated.timing(lg, { toValue: 0, duration: 350, useNativeDriver: true }).start();
    setStage('items');
    fly(baseN);
    later(700, showWindow);
  };
  const showWindow = () => {
    setStage('window');
    Animated.timing(win, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  // 途中で押すと最後までとばす（虹の場面は、正体が出たあとだけとばせる）
  const skip = () => {
    if (stage === 'items') {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      for (let i = 0; i < baseN; i++) flies[i].setValue(1);
      setShown(baseN);
      if (legend && shown < items.length) startLegend();
      else showWindow();
    } else if (stage === 'legend' && legendIn) {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      endLegend();
    }
  };

  const H = 844;
  const chestTop = stage === 'window' ? 0.3 : 0.42;
  const slotX = (i: number) => (i - (items.length - 1) / 2) * 62;
  const paceSec = Math.round(sec / km);

  return (
    <Pressable style={s.root} onPress={skip} disabled={stage === 'closed' || stage === 'window'} accessible={false}>
      <Image source={require('@/assets/images/rpg/play-bg.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(26,18,12,0.25)' }]} />

      <Animated.Text style={[s.defeat, { top: insets.top + 54, transform: [{ scale: head.interpolate({ inputRange: [0, 1], outputRange: [1.8, 1] }) }], opacity: head }]} accessibilityRole="header">
        DEFEAT!
      </Animated.Text>

      {/* 並んだアイテム */}
      <View style={[s.row, { top: insets.top + 150 }]} pointerEvents="none">
        {items.slice(0, shown).map((r, i) => (
          <Animated.View
            key={r.key}
            style={{
              position: 'absolute',
              left: slotX(i) - 26,
              opacity: flies[i],
              transform: [
                { translateY: flies[i].interpolate({ inputRange: [0, 1], outputRange: [H * chestTop - 180, 0] }) },
                { translateX: flies[i].interpolate({ inputRange: [0, 1], outputRange: [-slotX(i), 0] }) },
                { scale: flies[i].interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
              ],
            }}>
            <ItemBox r={r} />
          </Animated.View>
        ))}
      </View>

      {/* 宝箱 */}
      <View style={[s.chestWrap, { top: `${chestTop * 100}%` }]}>
        <View style={s.rays}>
          <Rays size={340} colors={['#FFF3B8']} />
        </View>
        <Pressable onPress={openChest} disabled={stage !== 'closed'} accessibilityRole="button" accessibilityLabel="宝箱をひらく">
          <Animated.View style={{ transform: [{ translateX: shake }, { rotate: shake.interpolate({ inputRange: [-9, 9], outputRange: ['-4deg', '4deg'] }) }, { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }] }}>
            {chest ? chest(stage !== 'closed' && stage !== 'shake') : <Emblem name={stage === 'closed' || stage === 'shake' ? 'chest' : 'open'} size={120} />}
          </Animated.View>
        </Pressable>
        <Animated.View style={[s.flash, { opacity: pop.interpolate({ inputRange: [0, 1], outputRange: [0, 0.65] }) }]} pointerEvents="none" />
        {stage === 'closed' ? (
          <View style={s.hint}>
            <Text style={s.hintT}>宝箱を押してひらく</Text>
          </View>
        ) : null}
      </View>

      {/* 虹：暗くなり、光の柱と LEGENDARY! */}
      {stage === 'legend' ? (
        <Animated.View style={[StyleSheet.absoluteFill, s.lgBg, { opacity: lg }]}>
          {legendIn ? (
            <>
              <View style={s.lgRays}>
                <Rays size={700} colors={RAINBOW} speed={9000} />
              </View>
              <View style={[s.lgWord, { top: insets.top + 70 }]}>
                {LEGEND_WORD.split('').map((ch, i) => (
                  <Text key={i} style={[s.lgCh, { color: RAINBOW[i % RAINBOW.length] }]}>
                    {ch}
                  </Text>
                ))}
              </View>
              <Image source={legendItem.src} style={s.lgItem} contentFit="contain" />
              <Text style={s.lgName}>{legendItem.name}</Text>
            </>
          ) : (
            <View style={[s.chestWrap, { top: '42%' }]}>
              <Emblem name="open" size={120} />
            </View>
          )}
        </Animated.View>
      ) : null}

      {/* 報酬の窓 */}
      {stage === 'window' ? (
        <Animated.View style={[s.win, { bottom: insets.bottom + 16, opacity: win, transform: [{ translateY: win.interpolate({ inputRange: [0, 1], outputRange: [80, 0] }) }] }]}>
          <Chamfer layers={FRAME} style={s.box}>
            <Text style={s.winT} accessibilityRole="header">報酬</Text>
            <View style={s.rule} />
            <View style={s.winItems}>
              {items.map((r) => (
                <ItemBox key={r.key} r={r} size={48} />
              ))}
            </View>
            <View style={s.stats}>
              <Stat label="距離" value={km.toFixed(2)} unit="km" />
              <Stat label="時間" value={`${pad(sec / 60)}:${pad(sec % 60)}`} />
              <Stat label="ペース" value={`${Math.floor(paceSec / 60)}'${pad(paceSec % 60)}"`} />
            </View>
            <Text style={s.dmg}>
              与えたダメージ <Text style={s.dmgN}>{result ? Math.round(result.damage).toLocaleString('ja-JP') : '1,000'}</Text>
              {rew ? (
                <>
                  {'   '}コイン +<Text style={s.dmgN}>{rew.coins}</Text>
                </>
              ) : null}
            </Text>
            {rew && !rew.granted ? <Text style={s.dmg}>{result?.test ? '確認用の走りなので、報酬は受け取っていません' : '今日の分の報酬はすでに受け取っています'}</Text> : null}
            <View style={s.exp}>
              <Text style={s.expL}>EXP</Text>
              <View style={s.expBar}>
                <View style={[s.expFill, rew?.exp ? { width: `${Math.min(100, (rew.exp.xp / rew.exp.need) * 100)}%` } : null]} />
              </View>
              <Text style={s.expN}>+{rew ? rew.xp : 240}</Text>
            </View>
            <GoldButton label="つぎへ" onPress={onNext} />
          </Chamfer>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statL}>{label}</Text>
      <Text style={s.statV}>
        {value}
        {unit ? <Text style={{ fontSize: 13 }}>{unit}</Text> : null}
      </Text>
    </View>
  );
}

const dark = { textShadowColor: Rpg.dark, textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 6 };

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#94c456' },
  defeat: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: Fonts.num, fontSize: 58, lineHeight: 66, color: '#FFDF8E', ...dark },
  row: { position: 'absolute', left: '50%', width: 0, height: 60 },
  cnt: { position: 'absolute', right: -6, bottom: -6, fontFamily: Fonts.num, fontSize: 12, color: '#fff', textShadowColor: '#000', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  chestWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', marginTop: -60 },
  rays: { position: 'absolute', top: 60 - 170, left: '50%', marginLeft: -170 },
  flash: { position: 'absolute', top: -40, width: 220, height: 220, borderRadius: 110, backgroundColor: '#FFF6D0' },
  hint: { marginTop: 22, backgroundColor: 'rgba(35,27,23,0.9)', borderRadius: 4, paddingHorizontal: 14, paddingVertical: 6 },
  hintT: { fontSize: 14, fontWeight: '700', color: Rpg.text },

  lgBg: { backgroundColor: '#140F1E', alignItems: 'center' },
  lgRays: { position: 'absolute', top: '50%', left: '50%', marginLeft: -350, marginTop: -350 },
  lgWord: { position: 'absolute', flexDirection: 'row', justifyContent: 'center', left: 0, right: 0 },
  lgCh: { fontFamily: Fonts.num, fontSize: 44, lineHeight: 52, textShadowColor: '#1d120b', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 4 },
  lgItem: { position: 'absolute', top: '32%', width: 180, height: 256 },
  lgName: { position: 'absolute', top: '66%', ...headFont, fontSize: 18, color: '#fff', ...dark },

  win: { position: 'absolute', left: 10, right: 10 },
  box: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 16, gap: 11 },
  winT: { ...headFont, fontSize: 22, color: '#fff', textAlign: 'center', textShadowColor: '#000', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  rule: { height: 2, marginHorizontal: 30, marginTop: -6, backgroundColor: Rpg.gold, opacity: 0.85 },
  winItems: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  stats: { flexDirection: 'row', gap: 6 },
  stat: { flex: 1, backgroundColor: Rpg.tile, borderRadius: 4, paddingVertical: 7, alignItems: 'center' },
  statL: { fontSize: 11, fontWeight: '700', color: Rpg.sub },
  statV: { fontFamily: Fonts.num, fontSize: 20, color: Rpg.text },
  dmg: { fontSize: 12, fontWeight: '700', color: Rpg.sub, textAlign: 'center' },
  dmgN: { fontFamily: Fonts.num, fontSize: 14, color: Rpg.text },
  exp: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  expL: { fontFamily: Fonts.num, fontSize: 12, color: Rpg.text },
  expBar: { flex: 1, height: 10, borderRadius: 5, backgroundColor: '#241A15', borderWidth: 1.5, borderColor: '#2C1F16', overflow: 'hidden' },
  expFill: { width: '72%', height: '100%', backgroundColor: '#86B03C' },
  expN: { fontFamily: Fonts.num, fontSize: 13, color: '#C4E07A' },
});
