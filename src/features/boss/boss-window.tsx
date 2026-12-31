import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chamfer, FRAME, GoldButton, MapIconButton, type Metal, Rpg, RpgIcon, TILE, TILE_ON, metalLayers } from '@/components/rpg';
import { Fonts, headFont } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';

import { challengeErrorText, loadBossDetail, startChallenge } from './data';
import { type Strength, STRENGTH_LABEL, damagePerKm, itemBonus } from './engine';
import { bossById } from './master';
import { bossWindow } from './schedule';

const STRENGTHS: Strength[] = ['yururi', 'futsuu', 'honki'];

/** 落とす素材（仮：試作14と同じ4つ。名前も仮。素材の仕組みができたらボスごとに差し替える） */
const DROPS: { src: number; metal: Metal; label: string }[] = [
  { src: require('@/assets/images/rpg/mat-shell.png'), metal: 'copper', label: '貝がら' },
  { src: require('@/assets/images/rpg/mat-ma.png'), metal: 'silver', label: '魔石' },
  { src: require('@/assets/images/rpg/mat-kou.png'), metal: 'silver', label: '鉱石' },
  { src: require('@/assets/images/rpg/mat-shou.png'), metal: 'gold', label: '晶石' },
];

/** 「2時間40分」（2:40 だと2分40秒にも読めるので、時間と分を書く） */
function hm(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60_000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d > 0) return [[d, '日'], [h, '時間']] as const;
  if (h > 0) return [[h, '時間'], [m % 60, '分']] as const;
  return [[Math.max(1, m % 60), '分']] as const;
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * ボスの窓（ボスの窓 試作14 の「D 黒と金」）。地図のボスを押すと、地図がボスに寄り、下から窓が出る。
 * 窓の中は 名前／コースと消えるまでの時間／初級・中級・上級／落とす素材／挑む。
 * チームで挑むのは城の窓、コースを走るかどうかは「走り方をえらぶ」で決める。
 */
export function BossWindowScreen({ id }: { id: string }) {
  const b = bossById(id);
  const insets = useSafeAreaInsets();
  const { data, error } = useAsync(() => loadBossDetail(id), [id]);
  const now = useNow();
  const [pick, setPick] = useState<Strength>('futsuu');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // 素材の名前の吹き出し。タップで2秒、長押しは指を離すまで
  const [tip, setTip] = useState<{ label: string; hold: boolean } | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTip = (label: string, ms: number) => {
    if (tipTimer.current) clearTimeout(tipTimer.current);
    setTip({ label, hold: ms === 0 });
    if (ms > 0) tipTimer.current = setTimeout(() => setTip(null), ms);
  };
  useEffect(() => () => { if (tipTimer.current) clearTimeout(tipTimer.current); }, []);

  // 押したらすぐ、下からサッと出す（待ちや跳ね返りを入れると、もっさり見える）
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(rise, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [rise]);
  const close = () => router.back();

  const top = insets.top + 8;
  const chrome = (
    <>
      <MapIconButton icon={<RpgIcon name="back" size={17} />} label="もどる" onPress={close} style={[s.corner, { top, left: 12 }]} />
      <MapIconButton icon={<RpgIcon name="book" size={30} />} label="図鑑" onPress={() => router.push('/boss/zukan')} style={[s.corner, { top, right: 12 }]} />
    </>
  );

  if (!b) {
    return (
      <View style={StyleSheet.absoluteFill}>
        {chrome}
        <Chamfer layers={FRAME} style={[s.win, { bottom: insets.bottom + 24, padding: 32 }]}>
          <Text style={s.subText}>ボスが見つかりませんでした</Text>
        </Chamfer>
      </View>
    );
  }

  const w = bossWindow(b.id, now, !!b.intro);
  const out = w.phase !== 'lock';
  const left = data ? Math.max(0, data.daily_limit - data.challenges_today) : 0;
  const gear = data?.my_item ? itemBonus(data.item.rarity, data.my_item.stars, true) : 0;
  const perKm = data ? damagePerKm(data.level, data.stats, gear) : 0;
  const kmToKill = (hp: number) => (perKm > 0 ? Math.ceil((hp / perKm) * 10) / 10 : 0);

  const start = async () => {
    setMsg(null);
    setBusy(true);
    try {
      const c = await startChallenge({ bossId: b.id, mode: 'solo', strength: pick, leagueId: null, lat: null, lng: null });
      router.replace({ pathname: '/boss/challenge/[id]', params: { id: c.id } });
    } catch (e) {
      setMsg(challengeErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const timeLabel = w.phase === 'lock' ? '出現まで' : '消滅まで';
  const goLabel = !out ? 'まだ出ていません' : left <= 0 ? '今日はもう挑みました' : busy ? '確認しています…' : '挑む';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* 窓の外（地図のボスの上）を押しても閉じる */}
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="閉じる" />
      {chrome}
      <Animated.View
        style={[s.win, { bottom: insets.bottom + 24, opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [80, 0] }) }] }]}
        accessibilityLabel={b.name}>
        <Chamfer layers={FRAME} style={s.box}>
          <Text style={s.name} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
            {b.name}
          </Text>
          <View style={s.rule} />

          <View style={s.fx}>
            <Text style={s.subText}>{b.course === 'oneway' ? '片道' : '1周'}</Text>
            <Text style={s.fxNum}>
              {b.lapKm.toFixed(1)}
              <Text style={s.fxUnit}>km</Text>
            </Text>
            <View style={s.bar} />
            {w.phase === 'always' ? (
              <Text style={s.subText}>いつでも挑める</Text>
            ) : (
              <>
                <RpgIcon name="timer" size={17} color={w.phase === 'hurry' ? '#FF8A6E' : Rpg.sub} />
                <Text style={[s.subText, w.phase === 'hurry' && { color: '#FF8A6E' }]}>{timeLabel}</Text>
                <Text style={s.fxNum}>
                  {hm(w.msLeft).map(([n, u]) => (
                    <Text key={u}>
                      {n}
                      <Text style={s.fxUnitJa}>{u}</Text>
                    </Text>
                  ))}
                </Text>
              </>
            )}
          </View>

          {!data ? (
            error ? <Text style={[s.subText, { textAlign: 'center', marginVertical: 30 }]}>読み込めませんでした。閉じてもう一度開いてください。</Text> : <View style={s.loading}><ActivityIndicator color={Rpg.gold} /></View>
          ) : (
            <>
              <View style={s.lv} accessibilityRole="radiogroup">
                {STRENGTHS.map((k) => {
                  const on = pick === k;
                  const c = on ? Rpg.dark : Rpg.tileText;
                  return (
                    <Pressable key={k} style={{ flex: 1 }} onPress={() => setPick(k)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${STRENGTH_LABEL[k]} 約${kmToKill(data.solo_hp[k]).toFixed(1)}キロ HP${data.solo_hp[k]}`}>
                      <Chamfer layers={on ? TILE_ON : TILE} style={s.tile}>
                        <Text style={[s.lvName, { color: c }]}>{STRENGTH_LABEL[k]}</Text>
                        <Text style={[s.lvKm, { color: c }]}>
                          {kmToKill(data.solo_hp[k]).toFixed(1)}
                          <Text style={s.lvUnit}>km</Text>
                        </Text>
                        <Text style={[s.lvHp, { color: c }]}>HP {data.solo_hp[k].toLocaleString('ja-JP')}</Text>
                      </Chamfer>
                    </Pressable>
                  );
                })}
              </View>

              <View style={s.rw} accessibilityLabel={`落とすもの ${DROPS.map((d) => d.label).join('、')}`}>
                <RpgIcon name="chest" size={42} />
                {DROPS.map((d) => (
                  <Pressable
                    key={d.label}
                    onPress={() => showTip(d.label, 2000)}
                    onLongPress={() => showTip(d.label, 0)}
                    onPressOut={() => tip?.hold && setTip(null)}
                    delayLongPress={300}
                    accessibilityRole="button"
                    accessibilityLabel={d.label}>
                    {tip?.label === d.label ? (
                      <View style={s.tipWrap} pointerEvents="none">
                        <View style={s.tip}>
                          <Text style={s.tipText} numberOfLines={1}>{d.label}</Text>
                        </View>
                      </View>
                    ) : null}
                    <Chamfer layers={metalLayers(d.metal)} style={s.drop}>
                      <Image source={d.src} style={{ width: 40, height: 40 }} contentFit="contain" />
                    </Chamfer>
                  </Pressable>
                ))}
              </View>

              {msg ? <Text style={s.warn}>{msg}</Text> : null}
              <GoldButton label={goLabel} small={goLabel !== '挑む'} disabled={!out || left <= 0 || busy} onPress={start} />
              {out && left <= 0 ? (
                <Pressable onPress={() => router.push({ pathname: '/soon', params: { title: '追加挑戦パス', what: '追加挑戦パス' } })} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 32, justifyContent: 'center' }}>
                  <Text style={[s.subText, { textDecorationLine: 'underline' }]}>追加挑戦パス（120円）で +1回</Text>
                </Pressable>
              ) : null}
            </>
          )}
        </Chamfer>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  corner: { position: 'absolute', zIndex: 2 },
  win: { position: 'absolute', left: 10, right: 10 },
  box: { paddingTop: 22, paddingHorizontal: 18, paddingBottom: 19, gap: 13 },
  name: { ...headFont, fontSize: 31, lineHeight: 38, color: '#fff', textAlign: 'center', textShadowColor: '#000', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0, paddingHorizontal: 16 },
  rule: { height: 2, marginHorizontal: 16, marginTop: -8, backgroundColor: Rpg.gold, opacity: 0.85 },
  fx: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginTop: 2 },
  subText: { fontSize: 14, fontWeight: '700', color: Rpg.sub },
  fxNum: { fontFamily: Fonts.num, fontSize: 17, color: Rpg.text },
  fxUnit: { fontFamily: Fonts.num, fontSize: 14 },
  fxUnitJa: { fontFamily: undefined, fontSize: 14, fontWeight: '700' },
  bar: { width: 1.5, height: 15, backgroundColor: Rpg.sub, opacity: 0.5, marginHorizontal: 6 },
  lv: { flexDirection: 'row', gap: 8 },
  tile: { height: 84, alignItems: 'center', justifyContent: 'center', gap: 4 },
  lvName: { ...headFont, fontSize: 17, lineHeight: 20 },
  lvKm: { fontFamily: Fonts.num, fontSize: 25, lineHeight: 28 },
  lvUnit: { fontFamily: Fonts.num, fontSize: 13 },
  lvHp: { fontFamily: Fonts.num, fontSize: 13, opacity: 0.8 },
  rw: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12 },
  drop: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  /** 読み込み中も、読み終わったときと同じ高さにして、窓が伸び縮みしないようにする（札84＋素材52＋ボタン62＋すき間13×2） */
  loading: { height: 224, alignItems: 'center', justifyContent: 'center' },
  tipWrap: { position: 'absolute', bottom: 60, left: -40, right: -40, alignItems: 'center', zIndex: 5 },
  tip: { backgroundColor: Rpg.ink, borderWidth: 1.5, borderColor: Rpg.gold, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 5, minWidth: 64, alignItems: 'center' },
  tipText: { fontSize: 13, fontWeight: '700', color: Rpg.text },
  warn: { fontSize: 13, fontWeight: '700', color: '#FF8A6E', textAlign: 'center' },
});
