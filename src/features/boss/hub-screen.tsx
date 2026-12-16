import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { IconChevronRight } from '@/components/icons';
import { Card, EmptyCard, H2, ProgressBar, Segmented, cardStyle } from '@/components/ui';
import { Colors, FontSize, Space, tabular } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';

import { type BossListItem, loadBossHub } from './data';
import { LEVEL_BONUS_MAX_LV, MAP_PIECES_FOR_WEAKNESS, STAT_MAX_BONUS, levelBonus } from './engine';
import { distanceM } from './master';
import { BossArt, Pill, Stars } from './parts';

type Sort = 'near' | 'intro' | 'todo';
const pct = (v: number) => `+${(Math.round(v * 1000) / 10).toFixed(1)}%`;

/** あなたの強さ：自分の強さ・今週の小ボス・地図のかけらと、都内10か所のボス */
export function BossHubScreen() {
  const { data, error, refreshing, refresh } = useAsync(loadBossHub, []);
  const [sort, setSort] = useState<Sort>('near');
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);

  // 近い順に並べるため、すでに許可されていれば今の場所を読む（ここでは許可を求めない）
  useEffect(() => {
    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) return;
      const pos = await Location.getLastKnownPositionAsync();
      if (pos) setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    })().catch(() => {});
  }, []);

  const list = useMemo(() => {
    if (!data) return [];
    const withDist = data.list.map((b) => ({ ...b, dist: here ? distanceM(here, b) : null }));
    if (sort === 'intro') return withDist.filter((b) => b.intro || b.lap_m <= 2000);
    if (sort === 'todo') return withDist.filter((b) => b.defeats === 0);
    return here ? [...withDist].sort((a, b) => (a.dist ?? 0) - (b.dist ?? 0)) : withDist;
  }, [data, here, sort]);

  const h = data?.home;
  const stat = h ? h.stats.konjou * STAT_MAX_BONUS + h.stats.stamina * STAT_MAX_BONUS + h.stats.kire * STAT_MAX_BONUS : 0;

  return (
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.brand} />}>
      {error ? <EmptyCard title="読み込めませんでした" body="下に引っぱって読み込み直してください。" /> : null}
      {!data || !h ? (
        !error && <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} />
      ) : (
        <>
          {h.active ? (
            <Pressable onPress={() => router.push(`/boss/challenge/${h.active!.id}`)} accessibilityRole="button" style={[cardStyle, styles.active]}>
              <Text style={styles.activeText}>挑戦中のボスがあります</Text>
              <IconChevronRight size={16} color={Colors.onBrand} />
            </Pressable>
          ) : null}

          <Card style={{ gap: 10 }}>
            <H2 right={`今日の挑戦 ${h.challenges_today}/${h.daily_limit}`}>Lv.{h.level} のステータス</H2>
            <StatRow label="レベル" ratio={Math.min(h.level, LEVEL_BONUS_MAX_LV) / LEVEL_BONUS_MAX_LV} value={pct(levelBonus(h.level))} color={Colors.brand} />
            <StatRow label="こんじょう" ratio={h.stats.konjou} value={pct(h.stats.konjou * STAT_MAX_BONUS)} color={Colors.gold} />
            <StatRow label="スタミナ" ratio={h.stats.stamina} value={pct(h.stats.stamina * STAT_MAX_BONUS)} color="#2F7EA6" />
            <StatRow label="キレ" ratio={h.stats.kire} value={pct(h.stats.kire * STAT_MAX_BONUS)} color="#A2384F" />
            <Text style={styles.note}>
              直近4週間：{h.stats.run_days}日・{h.stats.km}km・普段より速かった日 {h.stats.fast_days}日。ステータスの合計 {pct(stat)}
            </Text>
          </Card>

          <Card style={{ gap: 8 }}>
            <H2 right={`あと${Math.max(0, h.small_boss.target_km - h.small_boss.done_km).toFixed(1)}km`}>今週の小ボス（近所）</H2>
            <View style={{ flexDirection: 'row' }}><ProgressBar ratio={h.small_boss.done_km / h.small_boss.target_km} color={Colors.down} height={10} /></View>
            <Text style={styles.note}>どこを走ってもダメージが入ります。倒すと地図のかけらが1つ。</Text>
          </Card>

          <Card style={{ gap: 8 }}>
            <H2 right={`${h.map_pieces}/${MAP_PIECES_FOR_WEAKNESS}`}>地図のかけら</H2>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {Array.from({ length: MAP_PIECES_FOR_WEAKNESS }, (_, i) => (
                <View key={i} style={[styles.piece, i < h.map_pieces && styles.pieceGot]} />
              ))}
            </View>
            <Text style={styles.note}>
              {h.weakness_boss ? '弱点が分かっています。次の挑戦でダメージ+10%。' : '5つ集めると、選んだボスの弱点が分かります（次の1回だけダメージ+10%）。'}
            </Text>
          </Card>

          <H2 right="都内10か所（試し公開）">ご当地ボス</H2>
          <Segmented
            compact
            items={[{ key: 'near', label: here ? '近い順' : 'すべて' }, { key: 'intro', label: '入門向け' }, { key: 'todo', label: 'まだ倒していない' }]}
            value={sort}
            onChange={setSort}
          />
          <View style={{ gap: 8 }}>
            {list.map((b) => (
              <BossRow key={b.id} b={b} dist={b.dist} />
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function StatRow({ label, ratio, value, color }: { label: string; ratio: number; value: string; color: string }) {
  return (
    <View style={styles.statRow} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.statLabel}>{label}</Text>
      <ProgressBar ratio={ratio} color={color} />
      <Text style={[styles.statValue, tabular]}>{value}</Text>
    </View>
  );
}

function BossRow({ b, dist }: { b: BossListItem; dist: number | null }) {
  const lap = b.course_kind === 'oneway' ? `片道 約${(b.lap_m / 1000).toFixed(1)}km` : `1周 約${(b.lap_m / 1000).toFixed(1)}km`;
  return (
    <Pressable onPress={() => router.push(`/boss/${b.id}`)} accessibilityRole="button" style={({ pressed }) => [cardStyle, styles.row, pressed && { opacity: 0.8 }]}>
      <BossArt bossId={b.id} size={52} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.rowName}>{b.name}</Text>
        <Text style={styles.rowSub}>
          {b.spot_name}・{lap}
          {dist != null ? `・${(dist / 1000).toFixed(1)}km先` : ''}
        </Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
          {b.intro ? <Pill label="入門" tone="brand" /> : null}
          {b.in_season ? <Pill label="季節で強化中" tone="gold" /> : null}
          {b.team_defeated ? <Pill label="今週チームで撃破" tone="brand" /> : null}
          {b.defeats > 0 ? <Pill label={`${b.defeats}回撃破`} /> : null}
        </View>
      </View>
      {b.item_stars ? <Stars value={b.item_stars} size={11} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: Space.m, paddingHorizontal: Space.l, paddingBottom: Space.xxl, gap: Space.l },
  active: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.brand, borderRadius: 16, padding: 16 },
  activeText: { color: Colors.onBrand, fontWeight: '900', fontSize: FontSize.body },
  note: { fontSize: FontSize.small, color: Colors.textMuted, lineHeight: 19 },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statLabel: { width: 76, fontSize: FontSize.small, fontWeight: '700', color: Colors.text },
  statValue: { width: 52, textAlign: 'right', fontSize: FontSize.small, fontWeight: '800', color: Colors.text },
  piece: { width: 30, height: 30, borderRadius: 7, borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.line },
  pieceGot: { borderWidth: 0, backgroundColor: '#2F7EA6' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12 },
  rowName: { fontSize: FontSize.body, fontWeight: '800', color: Colors.text },
  rowSub: { fontSize: FontSize.small, color: Colors.textMuted },
});
