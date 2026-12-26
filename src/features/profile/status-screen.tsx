import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { CircleBtn, GIcon, Num, plate } from '@/components/gui';
import { fmtKm, fmtWhen } from '@/components/ui';
import { Colors, Line } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';
import { loadBossHub } from '@/features/boss/data';
import { BOSSES } from '@/features/boss/master';

import { loadFrames, loadProfile, type Frame } from './data';
import { type Gear, type GearSlot, loadGear, loadTitleWords, titleText, wornItem } from './gear';
import { runTitle, SelfSettings } from './profile-screen';

/** 装備の5か所（左に3つ、右に2つ） */
const SLOTS_L = [['head', '頭'], ['tops', 'トップス'], ['hands', '手袋']] as const;
const SLOTS_R = [['pants', 'パンツ'], ['shoes', '靴']] as const;


/** 人の形（装備の色はまだないので、ぜんぶ基本の色） */
function Body({ size = 110 }: { size?: number }) {
  const skin = '#CFCFCF';
  const wear = '#9A9A9A';
  return (
    <Svg width={size} height={size * 1.6} viewBox="0 0 100 160" accessibilityLabel="アバター">
      <Rect x={33} y={98} width={15} height={46} rx={3} fill="#555" />
      <Rect x={52} y={98} width={15} height={46} rx={3} fill="#555" />
      <Rect x={29} y={142} width={21} height={10} rx={5} fill={Colors.text} />
      <Rect x={50} y={142} width={21} height={10} rx={5} fill={Colors.text} />
      <Rect x={18} y={52} width={10} height={44} rx={5} fill={skin} />
      <Rect x={72} y={52} width={10} height={44} rx={5} fill={skin} />
      <Circle cx={23} cy={98} r={6} fill={Colors.text} />
      <Circle cx={77} cy={98} r={6} fill={Colors.text} />
      <Rect x={30} y={46} width={40} height={56} rx={8} fill={wear} />
      <Circle cx={50} cy={26} r={17} fill={skin} />
      <Path d="M32 24a18 18 0 0 1 36 0z" fill={Colors.text} />
    </Svg>
  );
}

function Slot({ slot, label, gear }: { slot: GearSlot; label: string; gear: Gear | null }) {
  const w = gear ? wornItem(gear, slot) : null;
  const it = w?.item;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/gear', params: { slot } })}
      accessibilityRole="button"
      accessibilityLabel={`${label}の装備、${it ? it.name : 'なし'}`}
      style={{ alignItems: 'center', gap: 2, width: 72 }}>
      <View style={s.sq}>
        {it ? <Num style={{ fontSize: 12 }}>★{it.stars}</Num> : <Text style={{ fontSize: 10, color: Colors.textSub }}>なし</Text>}
      </View>
      <Text style={{ fontSize: 11, color: Colors.text }}>{label}</Text>
      {it ? (
        <Text style={{ fontSize: 9.5, color: Colors.textSub, textAlign: 'center' }} numberOfLines={2}>
          {it.name}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** ステータス（灰色の画面）。二つ名・名前・装備・Lv・数字・ボス図鑑 */
export function StatusScreen() {
  const insets = useSafeAreaInsets();
  const p = useAsync(() => loadProfile(null), []);
  const hub = useAsync(loadBossHub, []);
  const frames = useAsync(loadFrames, []);
  const gear = useAsync(loadGear, []);
  const titleW = useAsync(loadTitleWords, []);
  // 装備や二つ名のウィンドウから戻ってきたら読み直す
  const reloadGear = gear.reload;
  const reloadTitle = titleW.reload;
  const reloadP = p.reload;
  useFocusEffect(
    useCallback(() => {
      reloadGear();
      reloadTitle();
      reloadP();
    }, [reloadGear, reloadTitle, reloadP]),
  );
  const d = p.data;
  const defeats = hub.data ? hub.data.list.reduce((a, b) => a + (b.defeats > 0 ? 1 : 0), 0) : null;

  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <View style={s.bar}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="地図にもどる" style={s.bk} hitSlop={6}>
          <GIcon.back size={18} />
          <Text style={{ fontSize: 13, color: Colors.text }}>地図</Text>
        </Pressable>
        <Text style={s.title} accessibilityRole="header">
          ステータス
        </Text>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <CircleBtn size={40} onPress={() => router.push('/settings')} accessibilityLabel="設定">
            <GIcon.gear size={18} />
          </CircleBtn>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 28 + insets.bottom }} refreshControl={<RefreshControl refreshing={p.refreshing} onRefresh={p.refresh} tintColor={Colors.text} />}>
        {!d ? (
          p.error ? <Text style={s.note}>読み込めませんでした。下に引っぱって読み込み直してください。</Text> : <ActivityIndicator color={Colors.text} style={{ marginTop: 40 }} />
        ) : (
          <>
            <Pressable onPress={() => router.push('/title')} accessibilityRole="button" style={{ alignItems: 'center' }}>
              <View style={s.ttl}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.text }}>{(titleW.data && titleText(titleW.data)) || d.title || '二つ名なし'}</Text>
              </View>
              <Text style={{ fontSize: 30, fontWeight: '700', letterSpacing: 2, color: Colors.text, marginTop: 4 }}>{d.name}</Text>
              <Text style={{ fontSize: 11, color: Colors.textSub }}>二つ名をタップで変更</Text>
            </Pressable>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
              <View style={{ gap: 10 }}>
                {SLOTS_L.map(([k, t]) => (
                  <Slot key={k} slot={k} label={t} gear={gear.data} />
                ))}
              </View>
              <Body />
              <View style={{ gap: 10 }}>
                {SLOTS_R.map(([k, t]) => (
                  <Slot key={k} slot={k} label={t} gear={gear.data} />
                ))}
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 16 }}>
              <Text style={{ fontSize: 13, color: Colors.textSub }}>Lv</Text>
              <Num style={{ fontSize: 32 }}>{d.level}</Num>
              <View style={{ flex: 1 }} />
              <Text style={{ fontSize: 11, color: Colors.textSub }}>
                コイン <Num style={{ fontSize: 13 }}>{(d.points ?? 0).toLocaleString('ja-JP')}</Num>
              </Text>
            </View>

            <View style={s.stats}>
              <Stat cap="今年" v={String(d.year?.km ?? 0)} u="km" />
              <Stat cap="撃破" v={defeats == null ? '—' : String(defeats)} u="体" mid />
              <Stat cap="回数" v={String(d.year?.count ?? 0)} u="回" />
            </View>

            <Pressable onPress={() => router.push('/boss/zukan')} accessibilityRole="button" style={s.li}>
              <GIcon.book size={22} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: Colors.text }}>ボス図鑑</Text>
              <Text style={{ fontSize: 11, color: Colors.textSub }}>
                {defeats ?? '—'} / {BOSSES.length} 体
              </Text>
              <GIcon.chev size={18} />
            </Pressable>
            <Pressable onPress={() => router.push('/forge')} accessibilityRole="button" style={s.li}>
              <GIcon.gear size={22} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: Colors.text }}>工房</Text>
              <GIcon.chev size={18} />
            </Pressable>
            <Pressable onPress={() => router.push('/boss')} accessibilityRole="button" style={s.li}>
              <GIcon.chart size={22} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: Colors.text }}>あなたの強さ</Text>
              <GIcon.chev size={18} />
            </Pressable>

            <Text style={s.k}>最近の記録</Text>
            {d.recent && d.recent.length ? (
              d.recent.map((r) => (
                <Pressable key={r.id} onPress={() => router.push({ pathname: '/activity/[id]', params: { id: r.id } })} accessibilityRole="button" style={s.li}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }}>{runTitle(r.started_at)}</Text>
                    <Text style={{ fontSize: 11, color: Colors.textSub }}>{fmtWhen(r.started_at)}</Text>
                  </View>
                  <Text>
                    <Num style={{ fontSize: 16 }}>{fmtKm(r.distance_m)}</Num>
                    <Text style={{ fontSize: 10, color: Colors.text }}>km</Text>
                  </Text>
                  <GIcon.chev size={16} />
                </Pressable>
              ))
            ) : (
              <Text style={s.note}>まだ記録がありません。</Text>
            )}

            <Text style={s.k}>プロフィールの設定</Text>
            <SelfSettings d={d} frames={frames.data ?? ([] as Frame[])} onChange={(patch) => p.setData({ ...d, ...patch })} reloadFrames={frames.reload} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Stat({ cap, v, u, mid }: { cap: string; v: string; u: string; mid?: boolean }) {
  return (
    <View style={[{ flex: 1, alignItems: 'center', paddingVertical: 10 }, mid && { borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#D6D6D6' }]}>
      <Text style={{ fontSize: 11, color: Colors.textSub }}>{cap}</Text>
      <Text>
        <Num style={{ fontSize: 22 }}>{v}</Num>
        <Text style={{ fontSize: 11, color: Colors.text }}>{u}</Text>
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.statusBg },
  bar: { flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 14 },
  bk: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 40 },
  title: { fontSize: 16, fontWeight: '700', color: Colors.text },
  ttl: { borderWidth: Line, borderColor: Colors.text, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 3, backgroundColor: '#fff' },
  sq: { ...plate, width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', marginTop: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#D6D6D6' },
  li: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderBottomWidth: 1, borderBottomColor: '#D6D6D6' },
  k: { fontSize: 12, fontWeight: '700', color: Colors.textSub, marginTop: 22, marginBottom: 4 },
  note: { fontSize: 12, color: Colors.textSub },
});
