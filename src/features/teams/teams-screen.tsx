import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { EmptyCard, Segmented } from '@/components/ui';
import { Colors, FontSize, Radius, Space, tabular } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';

import { loadTeamRanking, searchTeams, type PublicTeam, type TeamFilter } from './data';
import { TeamBadges, TeamMark } from './parts';

type Tab = 'search' | 'ranking';
const FILTERS: { key: TeamFilter; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'beginner', label: '初心者歓迎' },
  { key: 'open', label: 'すぐ参加できる' },
];

const openTeam = (id: string) => router.push({ pathname: '/teams/[id]', params: { id } });

/** チームを探す／アプリ全体のチーム順位 */
export function TeamsScreen({ initialTab = 'search' }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Segmented<Tab>
        items={[
          { key: 'search', label: 'チームを探す' },
          { key: 'ranking', label: 'チーム順位' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'search' ? <Search /> : <Ranking />}
    </ScrollView>
  );
}

function Search() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState<TeamFilter>('all');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const list = useAsync(() => searchTeams(debounced, filter), [debounced, filter]);

  return (
    <>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="チーム名・場所・主催の名前で探す"
        placeholderTextColor={Colors.textFaint}
        style={styles.search}
        returnKeyType="search"
        accessibilityLabel="チームを探す"
      />
      <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="tablist">
        {FILTERS.map((f) => {
          const on = f.key === filter;
          return (
            <Pressable key={f.key} onPress={() => setFilter(f.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.chip, on && { backgroundColor: Colors.brand }]}>
              <Text style={[styles.chipText, on && { color: Colors.onBrand }]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {list.error ? <EmptyCard title="読み込めませんでした" body="しばらくしてからもう一度お試しください。" /> : null}
      {!list.data && !list.error ? <ActivityIndicator color={Colors.text} style={{ marginTop: Space.xl }} /> : null}
      {list.data && list.data.length === 0 ? (
        <EmptyCard title="見つかりませんでした" body="別のことばで探すか、新しくチームを作ってみましょう。" />
      ) : null}
      {(list.data ?? []).map((t) => (
        <TeamRow key={t.id} t={t} />
      ))}
    </>
  );
}

function TeamRow({ t }: { t: PublicTeam }) {
  return (
    <Pressable
      onPress={() => openTeam(t.id)}
      accessibilityRole="button"
      accessibilityLabel={`${t.name}、${t.area ?? ''}、${t.member_count}人${t.beginner_welcome ? '、初心者歓迎' : ''}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <TeamMark id={t.id} name={t.name} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.name} numberOfLines={1}>
            {t.name}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {[t.area, `${t.member_count}人`].filter(Boolean).join('・')}
          </Text>
          <View style={styles.owner}>
            <Avatar name={t.owner.name} size={18} colorIndex={t.owner.avatar_color} url={t.owner.avatar_url} ringWidth={0} />
            <Text style={styles.ownerText}>主催 {t.owner.name}</Text>
          </View>
        </View>
        {t.my_status === 'pending' ? <Text style={styles.pending}>申請中</Text> : null}
      </View>
      <TeamBadges t={t} />
      {t.next_event ? (
        <Text style={styles.event} numberOfLines={1}>
          次の練習会：{t.next_event.title}
          {t.next_event.beginner_ok ? '（初心者OK）' : ''}
        </Text>
      ) : null}
    </Pressable>
  );
}

function Ranking() {
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const rows = useAsync(() => loadTeamRanking(period), [period]);
  const mine = rows.data?.find((r) => r.mine);
  return (
    <>
      <Segmented<'week' | 'month'> compact items={[{ key: 'week', label: '今週' }, { key: 'month', label: '今月' }]} value={period} onChange={setPeriod} />
      <Text style={styles.note}>1人あたりの平均距離で比べています。人数の多いチームが有利にならないようにするためです。3人以上の公開チームが対象です。</Text>
      {mine ? (
        <View style={styles.mine} accessible accessibilityLabel={`${mine.name}は${mine.rank}位、1人あたり${mine.avg_km}キロ`}>
          <Text style={styles.mineCaption}>あなたのチーム</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={[styles.mineRank, tabular]}>{mine.rank}</Text>
            <Text style={styles.mineUnit}>位／{rows.data!.length}チーム</Text>
            <View style={{ flex: 1 }} />
            <Text style={[styles.mineVal, tabular]}>{mine.avg_km.toFixed(1)}</Text>
            <Text style={styles.mineUnit}>km/人</Text>
          </View>
          <Text style={styles.mineName}>{mine.name}</Text>
        </View>
      ) : null}
      {!rows.data && !rows.error ? <ActivityIndicator color={Colors.text} style={{ marginTop: Space.xl }} /> : null}
      <View style={styles.list}>
        {(rows.data ?? []).map((r, i) => (
          <Pressable
            key={r.id}
            onPress={() => openTeam(r.id)}
            accessibilityRole="button"
            style={[styles.rankRow, i > 0 && { borderTopWidth: 1, borderTopColor: Colors.track }, r.mine && { backgroundColor: Colors.brandTint }]}>
            <Text style={[styles.rankNum, tabular, r.rank <= 3 && { color: [Colors.gold, Colors.silver, Colors.bronze][r.rank - 1] }]}>{r.rank}</Text>
            <TeamMark id={r.id} name={r.name} size={36} />
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={[styles.rankName, r.mine && { color: Colors.brand }]} numberOfLines={1}>
                {r.name}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {[r.area, `${r.member_count}人`, r.beginner_welcome ? '初心者歓迎' : null].filter(Boolean).join('・')}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.rankVal, tabular]}>{r.avg_km.toFixed(1)}</Text>
              <Text style={styles.unit}>km/人</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: Space.l, gap: 14, paddingBottom: Space.xxl },
  search: { height: 48, borderRadius: Radius.button, paddingHorizontal: 14, fontSize: FontSize.body, color: Colors.text, backgroundColor: '#2A2A2A' },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#2A2A2A', justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.text },
  row: { backgroundColor: Colors.card, borderRadius: 12, padding: 14, gap: 10 },
  name: { fontSize: 17, fontWeight: '700', color: Colors.text },
  sub: { fontSize: FontSize.small, color: Colors.textMuted },
  owner: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  ownerText: { fontSize: 12, fontWeight: '600', color: Colors.textSub },
  pending: { fontSize: 12, fontWeight: '700', color: Colors.brand },
  event: { fontSize: FontSize.small, color: Colors.textSub },
  note: { fontSize: 12, color: Colors.textMuted, lineHeight: 18 },
  mine: { backgroundColor: Colors.hero, borderRadius: 12, padding: 14, gap: 2 },
  mineCaption: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  mineRank: { fontSize: 40, color: '#FFFFFF' },
  mineVal: { fontSize: 24, color: '#FFFFFF' },
  mineUnit: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  mineName: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  list: { backgroundColor: Colors.card, borderRadius: 12, overflow: 'hidden' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12 },
  rankNum: { width: 22, textAlign: 'center', fontSize: 17, color: Colors.text },
  rankName: { fontSize: 15, fontWeight: '700', color: Colors.text },
  rankVal: { fontSize: 17, color: Colors.text },
  unit: { fontSize: 11, color: Colors.textMuted },
});
