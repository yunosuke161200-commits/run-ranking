import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { EmptyCard } from '@/components/ui';
import { Colors, Space } from '@/constants/theme';
import { type FeedItem, loadFeed, setLike } from '@/features/activity/data';
import { fmtEventDate, loadEvents, setGoing } from '@/features/team/events';
import { loadMyLeagues, loadOverview } from '@/features/team/data';
import { searchTeams } from '@/features/teams/data';
import { useAsync } from '@/lib/use-async';

import { CourseTile, EventCard, KingTile, PersonCard, RunCard, Shelf, TeamTile } from './cards';
import { followRunner, loadCourses, loadSuggestedRunners } from './data';
import { loadJoins, sendWelcome } from './joins';

type Filter = 'all' | 'team' | 'following';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'team', label: 'チーム' },
  { key: 'following', label: 'フォロー中' },
];

/** S-20 フィード：項目ごとに横スクロールで並べる */
export function FeedScreen() {
  const [filter, setFilter] = useState<Filter>('all');
  const feed = useAsync(loadFeed, []);
  const team = useAsync(async () => {
    const lg = (await loadMyLeagues())[0];
    if (!lg) return null;
    const [ov, events] = await Promise.all([loadOverview(lg.id).catch(() => null), loadEvents(lg.id).catch(() => [])]);
    return { league: lg, segments: ov?.segments ?? [], events };
  }, []);
  const runners = useAsync(loadSuggestedRunners, []);
  const courses = useAsync(loadCourses, []);
  const joins = useAsync(loadJoins, []);
  const teams = useAsync(() => searchTeams('', 'all'), []);

  const refreshing = feed.refreshing;
  const refresh = () => {
    feed.refresh();
    team.reload();
    runners.reload();
    courses.reload();
    joins.reload();
    teams.reload();
  };

  const like = async (f: FeedItem) => {
    if (!feed.data) return;
    const on = !f.liked;
    const patch = (liked: boolean, likes: number) => feed.setData((d) => d && d.map((x) => (x.id === f.id ? { ...x, liked, likes } : x)));
    patch(on, f.likes + (on ? 1 : -1));
    await setLike(f.id, on).catch(() => patch(f.liked, f.likes));
  };
  const open = (f: FeedItem) => router.push({ pathname: '/activity/[id]', params: { id: f.id } });
  const runCard = (f: FeedItem) => <RunCard key={f.id} f={f} onPress={() => open(f)} onLike={() => like(f)} />;

  const show = (...when: Filter[]) => filter === 'all' || when.includes(filter);
  const lg = team.data?.league;
  const teamRuns = (feed.data ?? []).filter((f) => lg && f.team_id === lg.id);
  const otherRuns = (feed.data ?? []).filter((f) => !lg || f.team_id !== lg.id);
  // はじめてのランは先頭に出して、応援が集まるようにする
  const firstFirst = (l: FeedItem[]) => [...l.filter((f) => f.first_run), ...l.filter((f) => !f.first_run)];
  const latest = firstFirst(filter === 'following' ? otherRuns : feed.data ?? []);
  const routeOf = (id: string) => courses.data?.find((c) => c.id === id)?.route ?? null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text} />}>
        <View style={styles.head}>
          <ScreenHeader title="フィード" />
          <View style={styles.chips} accessibilityRole="tablist">
            {FILTERS.map((c) => {
              const on = filter === c.key;
              return (
                <Pressable
                  key={c.key}
                  onPress={() => setFilter(c.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, on && { backgroundColor: Colors.brand }]}>
                  <Text style={[styles.chipText, on && { color: Colors.onBrand }]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {feed.error ? (
          <View style={{ paddingHorizontal: Space.l }}>
            <EmptyCard title="読み込めませんでした" body="下に引っぱって読み込み直してください。" />
          </View>
        ) : !feed.data ? (
          <ActivityIndicator color={Colors.text} style={{ marginTop: Space.xxl }} />
        ) : null}

        {show('team') && joins.data && joins.data.length > 0 ? (
          <Shelf title="新しく入った仲間">
            {joins.data.map((j) => (
              <PersonCard
                key={j.id}
                name={j.name}
                colorIndex={j.avatar_color}
                url={j.avatar_url}
                reason={`${j.league}に参加・${j.welcomes}人が歓迎`}
                button={j.welcomed ? '送りました' : 'ようこそ'}
                buttonOn={j.welcomed}
                onPress={() => router.push({ pathname: '/user/[id]', params: { id: j.id } })}
                onButton={async () => {
                  if (j.welcomed) return;
                  joins.setData((d) => d && d.map((x) => (x.id === j.id ? { ...x, welcomed: true, welcomes: x.welcomes + 1 } : x)));
                  await sendWelcome(j).catch(() => joins.reload());
                }}
              />
            ))}
          </Shelf>
        ) : null}

        {show('following') && latest.length > 0 ? <Shelf title="仲間の最新ラン">{latest.map(runCard)}</Shelf> : null}

        {show('team') && lg && teamRuns.length > 0 ? (
          <Shelf title={lg.name} action="チームへ" onAction={() => router.push('/team')}>
            {teamRuns.map(runCard)}
          </Shelf>
        ) : null}

        {show('following') && runners.data && runners.data.length > 0 ? (
          <Shelf title="おすすめのランナー">
            {runners.data.map((r) => (
              <PersonCard
                key={r.id}
                name={r.nickname}
                colorIndex={r.avatar_color}
                url={r.avatar_url}
                reason={r.reason}
                button={r.following ? 'フォロー中' : 'フォロー'}
                buttonOn={r.following}
                onPress={() => router.push({ pathname: '/user/[id]', params: { id: r.id } })}
                onButton={async () => {
                  const on = !r.following;
                  runners.setData((d) => d && d.map((x) => (x.id === r.id ? { ...x, following: on } : x)));
                  await followRunner(r.id, on).catch(() => runners.setData((d) => d && d.map((x) => (x.id === r.id ? { ...x, following: !on } : x))));
                }}
              />
            ))}
          </Shelf>
        ) : null}

        {filter === 'all' ? (
          teams.data && teams.data.length > 0 ? (
            <Shelf title="チームを探す" action="すべて見る" onAction={() => router.push('/teams')}>
              {teams.data.slice(0, 8).map((t) => (
                <TeamTile
                  key={t.id}
                  t={{ id: t.id, name: t.name, members: t.member_count, tag: t.beginner_welcome ? '初心者歓迎' : t.join_mode === 'open' ? 'すぐ参加できる' : `全体${t.rank ?? '-'}位`, trend: `1人 ${t.week_avg_km.toFixed(1)}km/週` }}
                  onPress={() => router.push({ pathname: '/teams/[id]', params: { id: t.id } })}
                />
              ))}
            </Shelf>
          ) : null
        ) : null}

        {show('team') && courses.data && courses.data.length > 0 ? (
          <Shelf title="おすすめのコース">
            {courses.data.map((c) => (
              <CourseTile key={c.id} c={c} onPress={() => router.push({ pathname: '/segment/[id]', params: { id: c.id } })} />
            ))}
          </Shelf>
        ) : null}

        {show('team') && team.data && team.data.segments.length > 0 ? (
          <Shelf title="区間王" action="チームへ" onAction={() => router.push('/team')}>
            {team.data.segments.map((s) => (
              <KingTile key={s.id} id={s.id} name={s.name} king={s.king?.name ?? null} time={s.king?.time ?? null} route={routeOf(s.id)} onPress={() => router.push({ pathname: '/segment/[id]', params: { id: s.id } })} />
            ))}
          </Shelf>
        ) : null}

        {show('team') && team.data && team.data.events.length > 0 ? (
          <Shelf title="練習会" action="告知する" onAction={() => router.push('/team')}>
            {team.data.events.map((e) => {
              const d = fmtEventDate(e.starts_at);
              return (
                <EventCard
                  key={e.id}
                  id={e.id}
                  md={d.md}
                  sub={`${d.dow} ${d.hm}・${e.going_count}人が参加${e.beginner_ok ? "・初心者OK" : ""}`}
                  title={e.title}
                  going={e.going}
                  onToggle={async () => {
                    const on = !e.going;
                    const patch = (going: boolean, n: number) =>
                      team.setData((t) => t && { ...t, events: t.events.map((x) => (x.id === e.id ? { ...x, going, going_count: n } : x)) });
                    patch(on, e.going_count + (on ? 1 : -1));
                    await setGoing(e, on).catch(() => patch(e.going, e.going_count));
                  }}
                />
              );
            })}
          </Shelf>
        ) : null}

        {feed.data && feed.data.length === 0 && filter !== 'team' ? (
          <View style={{ paddingHorizontal: Space.l }}>
            <EmptyCard title="まだ記録がありません" body="仲間をフォローするか、チームに入ると、みんなのランがここに並びます。" />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { paddingTop: 20, paddingBottom: Space.xxl, gap: 28 },
  head: { paddingHorizontal: Space.l, gap: 14 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#2A2A2A', justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.text },
});
