import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconBook, IconChevronRight, IconLocate, IconMinus, IconMission, IconPlus } from '@/components/icons';
import { Colors, Fonts, FontSize, tabular } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';

import { BossMap, type BossMapHandle, MAP_NOTE, type MapPin } from './boss-map';
import { BossSheetBody } from './boss-sheet';
import { type BossListItem, loadBossHub } from './data';
import { BASE_DAMAGE_PER_KM, ON_COURSE_BONUS, damagePerKm } from './engine';
import { inMap } from './map-art';
import { BOSSES, type BossMaster, distanceM } from './master';
import { type BossWindow, bossWindow, fmtClock, fmtShort } from './schedule';
import { Sheet } from './sheet';

/** 見本の現在地（二子玉川あたり） */
const DEMO_ME = { lat: 35.6115, lng: 139.6266 };
const TOKYO = { lat: 35.675, lng: 139.71, zoom: 0.3 };
const INTRO_KEY = 'boss-intro-seen';
type Filter = 'all' | 'out' | 'lock';

type Row = { b: BossMaster; w: BossWindow; item: BossListItem | undefined; km: number | null };

const short = (b: BossMaster) => b.name.split('の')[0];
const tagOf = (w: BossWindow) =>
  w.phase === 'lock' ? `出現まで ${fmtClock(w.msLeft)}` : w.phase === 'always' ? 'いつでも' : `あと ${fmtClock(w.msLeft)}`;
const nearOf = (w: BossWindow) =>
  w.phase === 'lock' ? `出現まで ${fmtShort(w.msLeft)}` : w.phase === 'always' ? '入門・いつでも挑める' : `あと ${fmtShort(w.msLeft)}`;

/** 1秒ごとに今の時刻（この画面を見ている間だけ） */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      const t = setInterval(() => setNow(Date.now()), 1000);
      return () => clearInterval(t);
    }, []),
  );
  return now;
}

/** ボスのタブ：地図の上に出現中・もうすぐ出るボスと、今日のおすすめ */
export function BossHomeScreen() {
  const insets = useSafeAreaInsets();
  const { data, reload } = useAsync(loadBossHub, []);
  const now = useNow();
  const map = useRef<BossMapHandle>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(supabase ? null : DEMO_ME);
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [intro, setIntro] = useState(false);
  const focused = useIsFocused();

  // 挑戦から戻ってきたら読み直す
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  // すでに許可されていれば今の場所を読む（ここでは許可を求めない）
  useEffect(() => {
    if (!supabase) return;
    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) return;
      const pos = await Location.getLastKnownPositionAsync();
      if (pos) setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    })().catch(() => {});
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(INTRO_KEY)
      .then((v) => !v && setIntro(true))
      .catch(() => {});
  }, []);
  const closeIntro = () => {
    setIntro(false);
    AsyncStorage.setItem(INTRO_KEY, '1').catch(() => {});
  };

  const h = data?.home;
  const perKm = h ? damagePerKm(h.level, h.stats, 0) - BASE_DAMAGE_PER_KM * ON_COURSE_BONUS : 0;

  const rows: Row[] = useMemo(
    () =>
      BOSSES.map((b) => {
        const item = data?.list.find((x) => x.id === b.id);
        return { b, w: bossWindow(b.id, now, !!b.intro), item, km: me ? distanceM(me, b.center) / 1000 : null };
      }),
    [data, now, me],
  );

  // 今日のおすすめ：出ているボスのうち、入門 → 残り時間が長い順。どこを走ってもいいので距離は問わない
  const rec = useMemo(
    () => rows.filter((r) => r.w.phase !== 'lock' && r.w.phase !== 'hurry').sort((a, z) => Number(!!z.b.intro) - Number(!!a.b.intro) || z.w.msLeft - a.w.msLeft)[0],
    [rows],
  );
  const near = useMemo(
    () =>
      rows
        .filter((r) => r !== rec)
        .sort((a, z) => Number(a.w.phase === 'lock') - Number(z.w.phase === 'lock') || (a.km ?? 0) - (z.km ?? 0) || a.w.msLeft - z.w.msLeft),
    [rows, rec],
  );
  const outCount = rows.filter((r) => r.w.phase !== 'lock').length;

  const pins: MapPin[] = rows
    .filter((r) => filter === 'all' || (filter === 'out' ? r.w.phase !== 'lock' : r.w.phase === 'lock'))
    .map((r) => ({ id: r.b.id, lat: r.b.center.lat, lng: r.b.center.lng, color: r.b.color, short: short(r.b), tag: tagOf(r.w), phase: r.w.phase, label: r.b.name }));

  const open = useCallback((id: string) => {
    const b = BOSSES.find((x) => x.id === id);
    if (b) map.current?.centerOn({ lat: b.center.lat - 0.012, lng: b.center.lng }, 0.5);
    setSel(id);
  }, []);

  const locate = async () => {
    if (me) return map.current?.centerOn(me, 0.6);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setMe(p);
      if (inMap(p)) map.current?.centerOn(p, 0.6);
    } catch {
      // 場所が取れないときは何もしない
    }
  };

  const home = useMemo(() => (me && inMap(me) ? { lat: me.lat + 0.03, lng: me.lng + 0.028, zoom: 0.42 } : TOKYO), [me]);
  const selRow = rows.find((r) => r.b.id === sel);
  const left = h ? Math.max(0, h.daily_limit - h.challenges_today) : null;

  return (
    <View style={styles.root}>
      <BossMap ref={map} pins={pins} me={me && inMap(me) ? me : null} selected={sel} onPinPress={open} home={home} key={me ? 'me' : 'tokyo'} />

      <View style={[styles.top, { top: insets.top + 10 }]} pointerEvents="box-none">
        <Pressable style={styles.hud} onPress={() => router.push('/boss')} accessibilityRole="button" accessibilityLabel="自分の強さを見る">
          <View style={styles.lv}>
            <Text style={[styles.lvN, tabular]}>{h?.level ?? '–'}</Text>
            <Text style={styles.lvS}>Lv</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={styles.hudT}>
                今日の挑戦 あと<Text style={tabular}>{left ?? '–'}</Text>回
              </Text>
              <Pressable onPress={() => setIntro(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="遊び方" style={styles.qm}>
                <Text style={styles.qmText}>?</Text>
              </Pressable>
            </View>
            <Text style={styles.hudS}>
              出現中 <Text style={tabular}>{outCount}</Text> 体・タップで強さを見る
            </Text>
          </View>
        </Pressable>
        <View style={{ gap: 8 }}>
          <RoundBtn label="ミッション" onPress={() => router.push('/missions')}>
            <IconMission size={22} color={Colors.text} strokeWidth={1.8} />
          </RoundBtn>
          <RoundBtn label="ボス図鑑" onPress={() => router.push('/boss/zukan')}>
            <IconBook color={Colors.text} />
          </RoundBtn>
        </View>
      </View>

      <View style={[styles.filters, { top: insets.top + 84 }]} pointerEvents="box-none">
        {([['all', 'すべて'], ['out', '出現中'], ['lock', 'もうすぐ']] as const).map(([k, t]) => (
          <Pressable key={k} onPress={() => setFilter(k)} accessibilityRole="button" accessibilityState={{ selected: filter === k }} style={[styles.chip, filter === k && styles.chipOn]}>
            <Text style={[styles.chipText, filter === k && { color: '#000' }]}>{t}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        <View style={styles.side} pointerEvents="box-none">
          <RoundBtn label="拡大" onPress={() => map.current?.zoomBy(1.25)}>
            <IconPlus color={Colors.text} />
          </RoundBtn>
          <RoundBtn label="縮小" onPress={() => map.current?.zoomBy(0.8)}>
            <IconMinus color={Colors.text} />
          </RoundBtn>
          <RoundBtn label="現在地へ" onPress={locate}>
            <IconLocate color={Colors.text} />
          </RoundBtn>
        </View>
        {MAP_NOTE ? <Text style={styles.mapNote}>{MAP_NOTE}</Text> : null}
        {h?.active ? (
          <Pressable onPress={() => router.push({ pathname: '/boss/challenge/[id]', params: { id: h.active!.id } })} accessibilityRole="button" style={styles.active}>
            <View style={{ flex: 1 }}>
              <Text style={styles.activeK}>ねらい中</Text>
              <Text style={styles.activeText} numberOfLines={1}>
                {h.active.boss_name ?? 'ボス'}
              </Text>
            </View>
            <Text style={styles.activeGo}>走り終わったら確認</Text>
            <IconChevronRight size={16} color="#000" />
          </Pressable>
        ) : rec ? (
          <Pressable onPress={() => open(rec.b.id)} accessibilityRole="button" style={styles.rec}>
            <View style={[styles.recArt, { backgroundColor: rec.b.color }]}>
              <Text style={styles.artText}>{short(rec.b)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.recK}>今日のおすすめ</Text>
              <Text style={styles.recT} numberOfLines={1}>
                {rec.b.name}
              </Text>
              <Text style={styles.recM}>
                どこでもOK・
                <Text style={{ color: Colors.text, fontWeight: '800' }}>{perKm > 0 ? `${(Math.ceil((30 / perKm) * 10) / 10).toFixed(1)}km` : '–'}</Text>
                で倒せる
              </Text>
            </View>
            <View style={styles.recGo}>
              <Text style={styles.recGoText}>ねらう</Text>
            </View>
          </Pressable>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.near} snapToInterval={230} decelerationRate="fast">
          {near.map((r) => (
            <Pressable key={r.b.id} onPress={() => open(r.b.id)} accessibilityRole="button" accessibilityLabel={`${r.b.name}、${nearOf(r.w)}`} style={styles.nc}>
              <View style={[styles.ncArt, { backgroundColor: r.b.color }, r.w.phase === 'lock' && { opacity: 0.45 }]}>
                <Text style={[styles.artText, { fontSize: 12 }]}>{short(r.b)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.ncT} numberOfLines={1}>
                  {r.b.name}
                </Text>
                <Text style={[styles.ncTm, { color: r.w.phase === 'lock' ? Colors.textSub : r.w.phase === 'hurry' ? Colors.down : Colors.brand }]}>{nearOf(r.w)}</Text>
                {r.km != null ? <Text style={styles.ncM}>ここから {r.km.toFixed(1)}km</Text> : null}
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <Sheet open={!!selRow} onClose={() => setSel(null)} label="ボスの詳細">
        {selRow ? <BossSheetBody bossId={selRow.b.id} win={selRow.w} me={me} busyElsewhere={!!h?.active} onClose={() => setSel(null)} /> : null}
      </Sheet>

      <Modal visible={intro && focused} transparent animationType="fade" onRequestClose={closeIntro}>
        <View style={styles.introBg}>
          <View style={styles.introBox}>
            <Text style={styles.introH}>ボス戦の遊び方</Text>
            {[
              ['ボスを選ぶ', '地図のボスは、決まった時間だけ出現します'],
              ['「ねらう」を押して走る', 'どこを走ってもOK。現地のコースならダメージ+10%'],
              ['記録が届くと勝負がつく', '時計やヘルスケアの記録から自動でダメージ。倒すとアイテム'],
            ].map(([t, s], i) => (
              <View key={t} style={styles.step}>
                <View style={styles.stepN}>
                  <Text style={[styles.stepNText, tabular]}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepT}>{t}</Text>
                  <Text style={styles.stepS}>{s}</Text>
                </View>
              </View>
            ))}
            <Text style={styles.stepS}>挑戦は1日1回。走らずにやめれば回数は戻ります。</Text>
            <Pressable onPress={closeIntro} accessibilityRole="button" style={[styles.go, { marginTop: 16 }]}>
              <Text style={styles.goText}>はじめる</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function RoundBtn({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.rbtn, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  );
}

const glass = { backgroundColor: 'rgba(18,18,18,0.92)', borderWidth: 1, borderColor: Colors.track } as const;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#15191A' },
  top: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  hud: { ...glass, flex: 1, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  lv: { width: 40, height: 40, borderRadius: 12, backgroundColor: Colors.hero, alignItems: 'center', justifyContent: 'center' },
  lvN: { fontSize: 17, color: Colors.text, lineHeight: 18 },
  lvS: { fontSize: 9, color: Colors.text, opacity: 0.8, fontWeight: '700' },
  hudT: { fontSize: 14, color: Colors.text, fontWeight: '700' },
  hudS: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  qm: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: Colors.textFaint, alignItems: 'center', justifyContent: 'center' },
  qmText: { fontSize: 11, color: Colors.textMuted, fontWeight: '700' },
  rbtn: { ...glass, width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  filters: { position: 'absolute', left: 12, flexDirection: 'row', gap: 6 },
  chip: { ...glass, minHeight: 32, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center' },
  chipOn: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  chipText: { fontSize: 12, color: Colors.textSub, fontWeight: '700' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 8, gap: 8 },
  side: { alignSelf: 'flex-end', marginRight: 12, gap: 8, marginBottom: 4 },
  mapNote: { fontSize: 11, color: Colors.textFaint, paddingHorizontal: 12 },
  rec: {
    marginHorizontal: 12, backgroundColor: '#181818', borderWidth: 1, borderColor: Colors.brand, borderRadius: 18, padding: 12,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  recArt: { width: 64, height: 64, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  artText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13, textAlign: 'center' },
  recK: { fontSize: 11, color: Colors.brand, fontWeight: '800' },
  recT: { fontSize: 16, color: Colors.text, fontWeight: '800' },
  recM: { fontSize: 12, color: Colors.textSub },
  recGo: { backgroundColor: Colors.brand, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  recGoText: { color: '#000', fontWeight: '800', fontSize: 13 },
  active: { marginHorizontal: 12, backgroundColor: Colors.brand, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  activeK: { color: '#000', fontSize: 11, fontWeight: '700', opacity: 0.7 },
  activeText: { color: '#000', fontWeight: '800', fontSize: FontSize.body },
  activeGo: { color: '#000', fontWeight: '700', fontSize: 12 },
  near: { paddingHorizontal: 12, gap: 10, paddingBottom: 4 },
  nc: {
    width: 220, backgroundColor: 'rgba(30,30,30,0.96)', borderWidth: 1, borderColor: Colors.line, borderRadius: 16, padding: 8,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  ncArt: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ncT: { fontSize: 13, color: Colors.text, fontWeight: '700' },
  ncTm: { fontSize: 12, marginTop: 2, fontWeight: '700', fontVariant: ['tabular-nums'] },
  ncM: { fontSize: 11, color: Colors.textMuted },
  introBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  introBox: { backgroundColor: '#181818', borderRadius: 22, paddingVertical: 22, paddingHorizontal: 18, width: '100%', maxWidth: 360 },
  introH: { fontSize: 20, color: Colors.text, fontWeight: '800', marginBottom: 6 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10 },
  stepN: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.hero, alignItems: 'center', justifyContent: 'center' },
  stepNText: { color: Colors.text, fontSize: 16, fontFamily: Fonts.num },
  stepT: { fontSize: 16, color: Colors.text, fontWeight: '800' },
  stepS: { fontSize: 13, color: Colors.textMuted, lineHeight: 19 },
  go: { minHeight: 54, borderRadius: 14, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center' },
  goText: { fontSize: 16, fontWeight: '800', color: '#000000' },
});
