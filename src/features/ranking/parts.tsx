import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { Hero } from '@/components/hero';
import { Avatar } from '@/components/avatar';
import { IconArrowDown, IconArrowUp, IconCrown } from '@/components/icons';
import { Term } from '@/components/term';
import { Colors, FontSize, MinTouch, Radius, tabular } from '@/constants/theme';
import { formatValue, type Metric, MetricLabels, MetricUnits, type Period, PeriodLabels } from '@/lib/period';

import type { RankingRow, Scope } from './types';

const cardShadow = {
  backgroundColor: Colors.card,
  borderWidth: 1,
  borderColor: Colors.cardBorder,
  shadowColor: Colors.text,
  shadowOpacity: 0.06,
  shadowRadius: 2,
  shadowOffset: { width: 0, height: 1 },
  elevation: 1,
} as const;

/** チーム／フォロー中の切替 */
export function ScopeSwitch({ value, onChange }: { value: Scope; onChange: (s: Scope) => void }) {
  const items: { key: Scope; label: string }[] = [
    { key: 'league', label: 'チーム' },
    { key: 'following', label: 'フォロー中' },
  ];
  return (
    <View style={[styles.scopeWrap, cardShadow]} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            onPress={() => onChange(it.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.scopeBtn, on && { backgroundColor: Colors.line }]}>
            <Text style={[styles.scopeText, { color: on ? Colors.text : Colors.textMuted }]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 今日・今週・今月・今年と、指標の切替（指標は3つ並べて、押せることが一目でわかるように） */
export function PeriodMetricBar({
  period, metric, onPeriod, onMetric,
}: { period: Period; metric: Metric; onPeriod: (p: Period) => void; onMetric: (m: Metric) => void }) {
  const periods: Period[] = ['day', 'week', 'month', 'year'];
  const metrics: Metric[] = ['distance', 'elevation', 'count'];
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 4 }} accessibilityRole="tablist">
        {periods.map((p) => {
          const on = p === period;
          return (
            <Pressable
              key={p}
              onPress={() => onPeriod(p)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              hitSlop={6}
              style={[styles.chip, on ? styles.chipOn : null]}>
              <Text style={[styles.chipText, { color: on ? Colors.onBrand : Colors.textSub }]}>{PeriodLabels[p]}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.metricRow} accessibilityRole="tablist">
        {metrics.map((m) => {
          const on = m === metric;
          return (
            <Pressable key={m} onPress={() => onMetric(m)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.metricBtn, on && { backgroundColor: Colors.line }]}>
              <Text style={[styles.metricText, { color: on ? Colors.text : Colors.textMuted }]}>{MetricLabels[m]}</Text>
              {m === 'elevation' ? <Term k="elevation" color={on ? Colors.text : Colors.textMuted} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** 今週のライバル：自分のすぐ上の人（1位なら、すぐ下の人） */
export function rivalOf(rows: RankingRow[]): RankingRow | null {
  const ranked = rows.filter((r) => r.rank !== null);
  const i = ranked.findIndex((r) => r.isMe);
  if (i < 0) {
    // 順位のない人（新人・まだ走っていない）は、自分より少しだけ上の人をライバルにする
    const mine = rows.find((r) => r.isMe)?.value ?? 0;
    return [...ranked].reverse().find((r) => r.value > mine) ?? null;
  }
  return ranked[i - 1] ?? ranked[i + 1] ?? null;
}

function RivalTag() {
  return (
    <View style={styles.rivalTag}>
      <Text style={styles.rivalText}>ライバル</Text>
    </View>
  );
}

/** 自分の順位カード（ティールの塊） */
export function MyRankCard({
  scopeName, rows, metric, daysLeft, prevLabel = '前の期間',
}: { scopeName: string; rows: RankingRow[]; metric: Metric; daysLeft?: number; prevLabel?: string }) {
  const unit = MetricUnits[metric];
  const ranked = rows.filter((r) => r.rank !== null);
  const meIdx = ranked.findIndex((r) => r.isMe);
  const me = rows.find((r) => r.isMe);
  const fmt = (v: number) => formatValue(metric, v) + unit;

  let up: string;
  let down: string;
  const rookie = !!me?.rookie;
  if (rookie) {
    const r = rivalOf(rows);
    up = r ? `すぐ上の${r.name}まで あと${fmt(r.value - (me?.value ?? 0))}` : 'いちばん上です。すごい！';
    const prev = me?.prevValue ?? 0;
    const cur = me?.value ?? 0;
    down = prev > 0
      ? cur >= prev
        ? `${prevLabel}の自分より ${fmt(cur - prev)} 多く走っています`
        : `${prevLabel}の自分（${fmt(prev)}）まで あと${fmt(prev - cur)}`
      : '走り始めて4週間は順位を付けず、自分の伸びを見せます';
  } else if (meIdx < 0) {
    up = ranked.length ? `${ranked[ranked.length - 1].name}まで あと${fmt(ranked[ranked.length - 1].value)}` : '走ると順位に入ります';
    down = 'まだこの期間の記録がありません';
  } else {
    const above = ranked[meIdx - 1];
    const below = ranked[meIdx + 1];
    up = above ? `ライバルの${above.name}まで あと${fmt(above.value - ranked[meIdx].value)}` : '1位をキープ中。このまま逃げ切ろう';
    down = below ? `${below.name}が ${fmt(ranked[meIdx].value - below.value)} 差で追っています` : 'うしろには誰もいません';
  }

  // 残りの日数で割った「1日あたり」で、追いつくまでの道のりを見せる
  const above = rookie ? rivalOf(rows) : meIdx > 0 ? ranked[meIdx - 1] : meIdx < 0 ? ranked[ranked.length - 1] : null;
  const gapV = above ? above.value - (me?.value ?? 0) : 0;
  const chase =
    above && daysLeft && daysLeft > 0 && metric !== 'count'
      ? `残り${daysLeft}日。1日 ${formatValue(metric, gapV / daysLeft + (metric === 'distance' ? 100 : 1))}${unit} ずつ走れば${above.name}を抜けます`
      : null;

  return (
    <Hero
      style={styles.myCard}
      accessible
      accessibilityLabel={`${scopeName}でのあなたの順位 ${meIdx >= 0 ? `${ranked[meIdx].rank}位` : 'なし'}、${rows.length}人中。${me ? fmt(me.value) : ''}。${up}。${down}`}>
      <View style={styles.myTop}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <Text style={styles.myCaption} numberOfLines={1}>
            {rookie ? `${scopeName}でのあなた` : `${scopeName}でのあなたの順位`}
          </Text>
          {rookie ? (
            <View style={styles.baseline}>
              <Text style={[styles.myRookie]}>新人</Text>
              <Text style={styles.myTotal}>{rows.length}人のチーム</Text>
            </View>
          ) : (
            <View style={styles.baseline}>
              <Text style={[styles.myRank, tabular]}>{meIdx >= 0 ? ranked[meIdx].rank : '—'}</Text>
              <Text style={styles.myRankUnit}>位</Text>
              <Text style={[styles.myTotal, tabular]}>／{rows.length}人</Text>
            </View>
          )}
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Text style={[styles.myValue, tabular]}>{formatValue(metric, me?.value ?? 0)}</Text>
          <Text style={styles.myCaption}>{unit}</Text>
        </View>
      </View>
      <View style={styles.myDivider} />
      <View style={{ gap: 6 }}>
        <View style={styles.gapRow}>
          <IconArrowUp color={Colors.onHero} />
          <Text style={styles.gapText}>{up}</Text>
        </View>
        <View style={[styles.gapRow, { opacity: 0.75 }]}>
          <IconArrowDown color={Colors.onHero} />
          <Text style={styles.gapText}>{down}</Text>
        </View>
      </View>
      {chase ? <Text style={styles.chase}>{chase}</Text> : null}
    </Hero>
  );
}

const MEDAL = [Colors.gold, Colors.silver, Colors.bronze];
const MEDAL_TEXT = [Colors.goldText, Colors.silverText, Colors.bronzeText];

/** 表彰台（上位3人。2位・1位・3位の順に並べる） */
export function Podium({ rows, metric, onPress }: { rows: RankingRow[]; metric: Metric; onPress: (r: RankingRow) => void }) {
  const rival = rivalOf(rows);
  const top = rows.filter((r) => r.rank !== null && r.rank <= 3).slice(0, 3);
  if (top.length === 0) return null;
  const order = [top[1], top[0], top[2]];
  return (
    <View style={styles.podium}>
      {order.map((r, i) => {
        if (!r) return <View key={`empty${i}`} style={{ flex: 1 }} />;
        const idx = (r.rank ?? 1) - 1;
        const first = r.rank === 1;
        const size = first ? 64 : 52;
        const barH = first ? 92 : r.rank === 2 ? 72 : 60;
        return (
          <Animated.View key={r.userId} layout={LinearTransition.duration(300)} style={styles.podiumCol}>
            <Pressable
              onPress={() => onPress(r)}
              accessibilityRole="button"
              accessibilityLabel={`${r.rank}位 ${r.name} ${formatValue(metric, r.value)}${MetricUnits[metric]}`}
              style={styles.podiumInner}>
              {first ? <IconCrown color={Colors.gold} /> : null}
              <Avatar name={r.name} size={size} colorIndex={r.avatarColor} url={r.avatarUrl} ring={MEDAL[idx]} ringWidth={3} />
              <Text style={[styles.podiumName, { color: r.isMe ? Colors.brand : r.nameColor ?? Colors.text }]} numberOfLines={1}>
                {r.name}
              </Text>
              {rival?.userId === r.userId ? <RivalTag /> : null}
              <View style={[styles.podiumBar, { height: barH, borderTopColor: MEDAL[idx] }]}>
                <Text style={[styles.podiumRank, tabular, { color: MEDAL_TEXT[idx] }]}>{r.rank}</Text>
                <Text style={[styles.podiumValue, tabular]}>
                  {formatValue(metric, r.value)}
                  {MetricUnits[metric]}
                </Text>
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** 4位以下の一覧。0の人は最後に「まだ走っていません」 */
export function RankList({ rows, metric, onPress }: { rows: RankingRow[]; metric: Metric; onPress: (r: RankingRow) => void }) {
  const rival = rivalOf(rows);
  const podiumIds = new Set(rows.filter((r) => r.rank !== null && r.rank <= 3).slice(0, 3).map((r) => r.userId));
  const others = rows.filter((r) => !podiumIds.has(r.userId));
  // 順位のある人 → 新人 → まだ走っていない人 の順
  const rest = [...others.filter((r) => r.rank !== null), ...others.filter((r) => r.rank === null && r.rookie && r.value > 0), ...others.filter((r) => r.rank === null && !(r.rookie && r.value > 0))];
  if (rest.length === 0) return null;
  return (
    <View style={[styles.list, cardShadow]}>
      {rest.map((r, i) => {
        const rookie = r.rank === null && !!r.rookie && r.value > 0;
        const none = r.rank === null && !rookie;
        const delta = r.delta ?? 0;
        return (
          <Animated.View key={r.userId} layout={LinearTransition.duration(300)}>
            <Pressable
              onPress={() => onPress(r)}
              accessibilityRole="button"
              accessibilityLabel={
                none
                  ? `${r.name} まだ走っていません`
                  : rookie
                  ? `新人 ${r.name}${r.isMe ? '（あなた）' : ''} ${formatValue(metric, r.value)}${MetricUnits[metric]}`
                  : `${r.rank}位 ${r.name}${r.isMe ? '（あなた）' : ''} ${formatValue(metric, r.value)}${MetricUnits[metric]}`
              }
              style={({ pressed }) => [
                styles.row,
                i > 0 && styles.rowBorder,
                r.isMe && { backgroundColor: 'rgba(255,255,255,0.06)' },
                pressed && { opacity: 0.7 },
              ]}>
              {rookie ? (
                <View style={styles.rookieTag}>
                  <Text style={styles.rookieText}>新人</Text>
                </View>
              ) : (
                <Text style={[styles.rowRank, tabular, { color: none ? Colors.textFaint : Colors.textSub }]}>{none ? '' : r.rank}</Text>
              )}
              <Avatar name={r.name} size={40} colorIndex={r.avatarColor} url={r.avatarUrl} ring={r.isMe ? Colors.brand : r.frameColor} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={[styles.rowName, { color: r.isMe ? Colors.brand : r.nameColor ?? Colors.text }]} numberOfLines={1}>
                  {r.name}
                  {r.isMe ? '（あなた）' : ''}
                  {r.simple ? <Text style={styles.simple}>  簡易</Text> : null}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {rival?.userId === r.userId ? <RivalTag /> : null}
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {none ? 'まだ走っていません' : rookie ? 'はじめて4週間以内・順位はまだ付きません' : r.title ?? ' '}
                  </Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={[styles.rowValue, tabular, { color: none ? Colors.textFaint : Colors.text }]}>
                  {none ? '—' : formatValue(metric, r.value) + MetricUnits[metric]}
                </Text>
                {r.delta !== null && !none ? (
                  <Text style={[styles.rowDelta, tabular, { color: delta > 0 ? Colors.up : delta < 0 ? Colors.down : Colors.textFaint }]}>
                    {delta > 0 ? `▲${delta}` : delta < 0 ? `▼${-delta}` : '−'}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  scopeWrap: { flexDirection: 'row', gap: 4, borderRadius: Radius.button, padding: 4 },
  scopeBtn: { flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  scopeText: { fontSize: 14, fontWeight: '600' },

  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: Colors.line, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.text, borderColor: Colors.text },
  chipText: { fontSize: 14, fontWeight: '600' },
  metricRow: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 10, backgroundColor: Colors.card },
  metricBtn: { flex: 1, height: 36, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  metricText: { fontSize: 14, fontWeight: '600' },

  myCard: { borderRadius: 22, paddingVertical: 18, paddingHorizontal: 20, gap: 12 },
  myTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  myCaption: { fontSize: FontSize.small, fontWeight: '600', color: Colors.onHero, opacity: 0.75 },
  baseline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  myRank: { fontSize: 56, fontWeight: '700', color: Colors.onHero, lineHeight: 60 },
  myRankUnit: { fontSize: 20, fontWeight: '800', color: Colors.onHero },
  myTotal: { fontSize: 15, fontWeight: '600', color: Colors.onHero, opacity: 0.75 },
  myValue: { fontSize: 28, fontWeight: '700', color: Colors.onHero, lineHeight: 32 },
  myDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.25)' },
  gapRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gapText: { fontSize: 14, fontWeight: '600', color: Colors.onHero, flexShrink: 1 },

  chase: { fontSize: FontSize.tiny, fontWeight: '600', color: Colors.onHero, opacity: 0.85, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10, overflow: 'hidden' },
  myRookie: { fontSize: 40, fontWeight: '800', color: Colors.onHero, lineHeight: 52 },
  rookieTag: { width: 34, marginHorizontal: -6, height: 20, borderRadius: 5, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center' },
  rookieText: { fontSize: 11, fontWeight: '800', color: Colors.onBrand },
  rivalTag: { backgroundColor: Colors.brandTint, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  rivalText: { fontSize: 10, fontWeight: '800', color: Colors.brand },
  podium: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  podiumCol: { flex: 1 },
  podiumInner: { alignItems: 'center', gap: 6 },
  podiumName: { fontSize: 14, fontWeight: '600', maxWidth: '100%' },
  podiumBar: {
    alignSelf: 'stretch', borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 4, borderBottomRightRadius: 4,
    backgroundColor: Colors.card, borderTopWidth: 3, alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  podiumRank: { fontSize: 22, fontWeight: '700' },
  podiumValue: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textSub },

  list: { borderRadius: Radius.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: MinTouch },
  rowBorder: { borderTopWidth: 1, borderTopColor: Colors.track },
  rowRank: { width: 22, fontSize: FontSize.h3, fontWeight: '700', textAlign: 'center' },
  rowName: { fontSize: FontSize.body, fontWeight: '600' },
  simple: { fontSize: FontSize.tiny, fontWeight: '600', color: Colors.textMuted },
  rowTitle: { fontSize: FontSize.tiny, fontWeight: '600', color: Colors.textMuted },
  rowValue: { fontSize: FontSize.h3, fontWeight: '600' },
  rowDelta: { fontSize: FontSize.tiny, fontWeight: '600' },
});
