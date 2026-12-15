import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Hero } from '@/components/hero';
import { Avatar } from '@/components/avatar';
import { IconChevronRight } from '@/components/icons';
import { Card, EmptyCard, Segmented } from '@/components/ui';
import { Colors, FontSize, Space, tabular } from '@/constants/theme';
import { formatValue, type Metric, MetricLabels, MetricUnits } from '@/lib/period';
import { useAsync } from '@/lib/use-async';

import { loadResults, periodLabel, type Place, type ResultPeriod } from './data';

const MEDAL = [Colors.gold, Colors.silver, Colors.bronze];
const MEDAL_TEXT = [Colors.goldText, Colors.silverText, Colors.bronzeText];

/** S-31 過去の結果（確定した週・月・年の順位） */
export function ResultsScreen() {
  const [period, setPeriod] = useState<ResultPeriod>('week');
  const [metric, setMetric] = useState<Metric>('distance');
  const q = useAsync(() => loadResults(period, metric), [period, metric]);

  return (
    <ScrollView
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={Colors.brand} />}>
      <Segmented items={[{ key: 'week', label: '週' }, { key: 'month', label: '月' }, { key: 'year', label: '年' }]} value={period} onChange={setPeriod} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['distance', 'elevation', 'count'] as Metric[]).map((m) => {
          const on = m === metric;
          return (
            <Pressable key={m} onPress={() => setMetric(m)} accessibilityRole="button" accessibilityState={{ selected: on }}
              style={[styles.chip, on && { backgroundColor: Colors.text, borderColor: Colors.text }]}>
              <Text style={[styles.chipText, on && { color: Colors.onBrand }]}>{MetricLabels[m]}</Text>
            </Pressable>
          );
        })}
      </View>

      {period === 'week' ? (
        <Pressable onPress={() => router.push('/recap')} accessibilityRole="button" style={({ pressed }) => [pressed && { opacity: 0.8 }]}>
          <Hero style={styles.recap}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.recapTitle}>先週の結果発表をもう一度見る</Text>
            <Text style={styles.recapSub}>順位・レベル・ミッションを1枚ずつ振り返る</Text>
          </View>
          <IconChevronRight color={Colors.onHero} />
          </Hero>
        </Pressable>
      ) : null}

      {q.error ? <EmptyCard title="読み込めませんでした" body="下に引っぱって読み込み直してください。" /> : null}
      {!q.data && !q.error ? <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} /> : null}
      {q.data && q.data.length === 0 ? (
        <EmptyCard
          title="まだ確定した結果がありません"
          body={`${period === 'week' ? '週' : period === 'month' ? '月' : '年'}が終わると、翌日の0時すぎに順位が確定してここに残ります。`}
        />
      ) : null}

      {(q.data ?? []).map((r) => (
        <View key={r.period_start} style={{ gap: 8 }}>
          <Text style={styles.when}>{periodLabel(period, r.period_start)}</Text>
          {r.places.map((p, i) => (
            <PlaceCard key={i} p={p} metric={metric} />
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

function PlaceCard({ p, metric }: { p: Place; metric: Metric }) {
  const medal = p.rank <= 3;
  return (
    <Card style={{ gap: 12 }} padding={14}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[styles.rankBadge, medal ? { backgroundColor: MEDAL[p.rank - 1] } : { backgroundColor: Colors.track }]}>
          <Text style={[styles.rankNum, tabular, { color: medal ? '#fff' : Colors.textSub }]}>{p.rank}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.place}>{p.name}</Text>
          <Text style={styles.sub}>
            {p.runners ? `${p.runners}人中 ${p.rank}位` : `${p.rank}位`}・{formatValue(metric, p.value)}
            {MetricUnits[metric]}
          </Text>
        </View>
        {p.rank === 1 ? <Text style={styles.hall}>殿堂入り</Text> : null}
      </View>
      {p.top && p.top.length ? (
        <View style={styles.top}>
          {p.top.map((t) => (
            <View key={t.rank} style={styles.topRow}>
              <Text style={[styles.topRank, tabular, { color: MEDAL_TEXT[t.rank - 1] }]}>{t.rank}</Text>
              <Avatar name={t.name} size={26} colorIndex={t.avatar_color} ring={MEDAL[t.rank - 1]} />
              <Text style={[styles.topName, t.is_me && { color: Colors.brand }]} numberOfLines={1}>
                {t.name}
                {t.is_me ? '（あなた）' : ''}
              </Text>
              <Text style={[styles.topVal, tabular]}>
                {formatValue(metric, t.value)}
                <Text style={styles.unit}> {MetricUnits[metric]}</Text>
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: Space.l, gap: Space.l, paddingBottom: Space.xxl },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.card, justifyContent: 'center' },
  chipText: { fontSize: FontSize.small, fontWeight: '700', color: Colors.textSub },
  recap: { borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  recapTitle: { fontSize: FontSize.body, fontWeight: '900', color: Colors.onHero },
  recapSub: { fontSize: FontSize.tiny, color: 'rgba(255,255,255,0.85)', fontWeight: '700' },
  when: { fontSize: FontSize.small, fontWeight: '800', color: Colors.textMuted },
  rankBadge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  rankNum: { fontSize: FontSize.h2, fontWeight: '900' },
  place: { fontSize: FontSize.body, fontWeight: '800', color: Colors.text },
  sub: { fontSize: FontSize.small, color: Colors.textSub, fontWeight: '700' },
  hall: { fontSize: FontSize.tiny, fontWeight: '800', color: Colors.goldText, backgroundColor: 'rgba(255,200,61,0.14)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  top: { borderTopWidth: 1, borderTopColor: Colors.track, paddingTop: 10, gap: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topRank: { width: 16, fontSize: FontSize.body, fontWeight: '900', textAlign: 'center' },
  topName: { flex: 1, fontSize: FontSize.small, fontWeight: '700', color: Colors.text },
  topVal: { fontSize: FontSize.body, fontWeight: '800', color: Colors.text },
  unit: { fontSize: FontSize.tiny, color: Colors.textMuted },
});
