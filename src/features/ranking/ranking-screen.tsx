import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconChevronRight } from '@/components/icons';
import { ScreenHeader } from '@/components/screen-header';
import { Colors, FontSize, Radius, Space } from '@/constants/theme';
import { type Metric, type Period, periodCaption, periodRange } from '@/lib/period';

import { MyRankCard, PeriodMetricBar, Podium, RankList, ScopeSwitch } from './parts';
import type { RankingRow, Scope } from './types';
import { useMyLeagues, useRanking } from './use-ranking';

const METRICS: Metric[] = ['distance', 'elevation', 'count'];
const daysLeftIn = (p: Period) => {
  const { end, today } = periodRange(p);
  return Math.round((end.getTime() - today.getTime()) / 86400_000) + 1; // 今日も数える
};

/** S-10 ランキング */
export function RankingScreen() {
  const [scope, setScope] = useState<Scope>('league');
  const [period, setPeriod] = useState<Period>('week');
  const [metric, setMetric] = useState<Metric>('distance');
  const leagues = useMyLeagues();
  const [leagueId, setLeagueId] = useState<string | null>(null);
  const league = useMemo(
    () => leagues?.find((l) => l.id === leagueId) ?? leagues?.[0] ?? null,
    [leagues, leagueId],
  );

  const { rows, error, refreshing, refresh } = useRanking({ scope, leagueId: league?.id ?? null, period, metric });
  const scopeName = scope === 'league' ? league?.name ?? 'リーグ' : 'フォロー中';
  const openUser = (r: RankingRow) => router.push(r.isMe ? '/me' : { pathname: '/user/[id]', params: { id: r.userId } });
  const noLeague = scope === 'league' && leagues !== null && leagues.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.brand} />}>
        <ScreenHeader caption={periodCaption(period)} title="ランキング" />
        <ScopeSwitch value={scope} onChange={setScope} />

        {scope === 'league' && leagues && leagues.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Space.s }}>
            {leagues.map((l) => {
              const on = l.id === league?.id;
              return (
                <Pressable
                  key={l.id}
                  onPress={() => setLeagueId(l.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[styles.leagueChip, on && styles.leagueChipOn]}>
                  <Text style={[styles.leagueChipText, on && { color: Colors.brand }]}>{l.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <PeriodMetricBar
          period={period}
          metric={metric}
          onPeriod={setPeriod}
          onMetric={() => setMetric(METRICS[(METRICS.indexOf(metric) + 1) % METRICS.length])}
        />

        {noLeague ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>まだチームに入っていません</Text>
            <Text style={styles.emptyBody}>チームを作るか、招待リンクから参加すると、仲間との順位がここに出ます。</Text>
            <Pressable onPress={() => router.push('/team')} accessibilityRole="button" style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>チームを探す・作る</Text>
            </Pressable>
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>順位を読み込めませんでした</Text>
            <Text style={styles.emptyBody}>電波の良いところで、下に引っぱって読み込み直してください。</Text>
          </View>
        ) : rows === null ? (
          <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} />
        ) : (
          <>
            <MyRankCard scopeName={scopeName} rows={rows} metric={metric} daysLeft={daysLeftIn(period)} />
            <Podium rows={rows} metric={metric} onPress={openUser} />
            <RankList rows={rows} metric={metric} onPress={openUser} />
          </>
        )}

        <Pressable onPress={() => router.push('/results')} accessibilityRole="button" style={styles.outlineBtn}>
          <Text style={styles.outlineBtnText}>過去の結果を見る</Text>
          <IconChevronRight color={Colors.text} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { paddingTop: 20, paddingHorizontal: Space.l, paddingBottom: Space.xl, gap: Space.l },
  leagueChip: {
    height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: Colors.line,
    backgroundColor: Colors.card, justifyContent: 'center',
  },
  leagueChipOn: { borderColor: Colors.brand, backgroundColor: Colors.brandTint },
  leagueChipText: { fontSize: FontSize.small, fontWeight: '700', color: Colors.textSub },
  empty: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: Space.xl, gap: Space.s, alignItems: 'center' },
  emptyTitle: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.text },
  emptyBody: { fontSize: FontSize.body, color: Colors.textSub, textAlign: 'center', lineHeight: 22 },
  primaryBtn: {
    marginTop: Space.s, height: 48, paddingHorizontal: Space.xl, borderRadius: Radius.button,
    backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center',
  },
  primaryBtnText: { color: Colors.onBrand, fontSize: FontSize.body, fontWeight: '700' },
  outlineBtn: {
    height: 48, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.s,
  },
  outlineBtnText: { fontSize: 14, fontWeight: '700', color: Colors.text },
});
