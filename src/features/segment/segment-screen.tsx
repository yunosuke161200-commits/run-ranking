import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { IconCrown } from '@/components/icons';
import { Term } from '@/components/term';
import { EmptyCard, Segmented } from '@/components/ui';
import { cardColorOf, Colors, FontSize, Space, tabular } from '@/constants/theme';
import { MapLines, RouteSketch } from '@/features/activity/route-map';
import { fmtSegTime } from '@/features/team/data';
import { useAsync } from '@/lib/use-async';

import { loadSegment, type SegPeriod } from './data';

const PERIODS: { key: SegPeriod; label: string }[] = [
  { key: 'month', label: '今月' },
  { key: 'year', label: '今年' },
  { key: 'all', label: '通算' },
];

/** 区間の順位表（月・年・通算、区間王との差） */
export function SegmentScreen({ id }: { id: string }) {
  const [period, setPeriod] = useState<SegPeriod>('all');
  const q = useAsync(() => loadSegment(id, period), [id, period]);
  const s = q.data;
  const king = s?.rows[0];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {q.error ? <EmptyCard title="読み込めませんでした" body="しばらくしてからもう一度お試しください。" /> : null}
      {s === null && !q.error ? <ActivityIndicator color={Colors.text} style={{ marginTop: Space.xxl }} /> : null}
      {s ? (
        <>
          <View style={[styles.map, { backgroundColor: cardColorOf(s.id + 'king') }]}>
            <MapLines width={360} height={150} />
            {s.route ? (
              <View style={{ position: 'absolute', top: 20, left: 0, right: 0, alignItems: 'center' }}>
                <RouteSketch route={s.route} width={300} height={110} pad={18} />
              </View>
            ) : null}
          </View>
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.name}>{s.name}</Text>
              <Term k="segment" />
            </View>
            <Text style={styles.sub}>
              {[s.league_name, `${(s.distance_m / 1000).toFixed(1)}km`, s.elevation_gain_m != null ? `登り ${Math.round(s.elevation_gain_m)}m` : null].filter(Boolean).join('・')}
            </Text>
          </View>

          <Segmented<SegPeriod> compact items={PERIODS} value={period} onChange={setPeriod} />

          {king ? (
            <View style={styles.hero}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <IconCrown width={22} height={16} color={Colors.gold} />
                <Text style={styles.heroCaption}>区間王</Text>
                <Term k="king" color="rgba(255,255,255,0.8)" />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={styles.heroName}>{king.name}</Text>
                <Text style={[styles.heroTime, tabular]}>{fmtSegTime(king.time)}</Text>
              </View>
              {s.my_best ? (
                <Text style={styles.heroBody}>
                  {s.my_best.rank === 1
                    ? 'あなたが区間王です。抜かれないように守りましょう'
                    : `あなたは${s.my_best.rank}位 ${fmtSegTime(s.my_best.time)}。区間王まであと${s.my_best.time - king.time}秒`}
                </Text>
              ) : (
                <Text style={styles.heroBody}>この期間はまだ走っていません。通ると自動でタイムが入ります</Text>
              )}
            </View>
          ) : (
            <EmptyCard title="この期間はまだ誰も走っていません" />
          )}

          <View style={styles.list}>
            {s.rows.map((r, i) => (
              <Pressable
                key={r.user_id}
                onPress={() => router.push(r.is_me ? '/me' : { pathname: '/user/[id]', params: { id: r.user_id } })}
                accessibilityRole="button"
                accessibilityLabel={`${r.rank}位 ${r.name} ${fmtSegTime(r.time)}`}
                style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: Colors.track }, r.is_me && { backgroundColor: Colors.brandTint }]}>
                <Text style={[styles.rank, tabular, r.rank <= 3 && { color: [Colors.gold, Colors.silver, Colors.bronze][r.rank - 1] }]}>{r.rank}</Text>
                <Avatar name={r.name} size={32} colorIndex={r.avatar_color} url={r.avatar_url} ringWidth={0} />
                <Text style={[styles.rowName, r.is_me && { color: Colors.brand }]} numberOfLines={1}>
                  {r.is_me ? `${r.name}（あなた）` : r.name}
                </Text>
                <Text style={[styles.gap, tabular]}>{i === 0 ? '' : `+${r.time - king!.time}秒`}</Text>
                <Text style={[styles.time, tabular]}>{fmtSegTime(r.time)}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.note}>1人1つ、いちばん速いタイムだけを並べています。ランキングから外れた記録は入りません。</Text>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Space.l, gap: 14, paddingBottom: Space.xxl },
  map: { height: 150, borderRadius: 12, overflow: 'hidden' },
  name: { fontSize: 22, fontWeight: '800', color: Colors.text },
  sub: { fontSize: FontSize.small, color: Colors.textMuted },
  hero: { backgroundColor: Colors.hero, borderRadius: 12, padding: 14, gap: 4 },
  heroCaption: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  heroName: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  heroTime: { fontSize: 26, color: '#FFFFFF' },
  heroBody: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  list: { backgroundColor: Colors.card, borderRadius: 12, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
  rank: { width: 22, textAlign: 'center', fontSize: 16, color: Colors.text },
  rowName: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.text },
  gap: { fontSize: 12, color: Colors.textMuted },
  time: { width: 56, textAlign: 'right', fontSize: 16, color: Colors.text },
  note: { fontSize: 12, color: Colors.textMuted, lineHeight: 18 },
});
