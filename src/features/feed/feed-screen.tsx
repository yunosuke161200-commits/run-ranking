import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { ScreenHeader } from '@/components/screen-header';
import { EmptyCard, cardStyle, fmtDuration, fmtKm, fmtPace, fmtWhen } from '@/components/ui';
import { Colors, FontSize, Space, tabular } from '@/constants/theme';
import { Heart } from '@/features/activity/activity-screen';
import { type FeedItem, loadFeed, setLike } from '@/features/activity/data';
import { MiniRouteMap } from '@/features/activity/route-map';
import { runTitle } from '@/features/profile/profile-screen';
import { useAsync } from '@/lib/use-async';

import { WelcomeStrip } from './welcome-strip';

/** S-20 フィード（フォロー中とリーグの人の記録） */
export function FeedScreen() {
  const { data, error, refreshing, refresh, setData } = useAsync(loadFeed, []);

  const like = async (f: FeedItem) => {
    if (!data) return;
    const on = !f.liked;
    const patch = (liked: boolean, likes: number) => setData(data.map((x) => (x.id === f.id ? { ...x, liked, likes } : x)));
    patch(on, f.likes + (on ? 1 : -1));
    await setLike(f.id, on).catch(() => patch(f.liked, f.likes));
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={data ?? []}
        keyExtractor={(f) => f.id}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.brand} />}
        ListHeaderComponent={
          <View style={{ gap: Space.m }}>
            <ScreenHeader caption="フォロー中とリーグの記録" title="フィード" />
            <WelcomeStrip />
          </View>
        }
        ListEmptyComponent={
          error ? (
            <EmptyCard title="読み込めませんでした" body="下に引っぱって読み込み直してください。" />
          ) : data ? (
            <EmptyCard title="まだ記録がありません" body="仲間をフォローするか、チームに入ると、みんなのランがここに並びます。" />
          ) : (
            <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} />
          )
        }
        renderItem={({ item: f }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/activity/[id]', params: { id: f.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${f.nickname}の${runTitle(f.started_at)} ${fmtKm(f.distance_m)}キロ`}
            style={({ pressed }) => [cardStyle, styles.card, pressed && { opacity: 0.8 }]}>
            <View style={styles.top}>
              <Avatar name={f.nickname} size={40} colorIndex={f.avatar_color} url={f.avatar_url} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.name}>
                  {f.nickname}
                  {f.check_kind === 'simple' ? <Text style={styles.simple}>  簡易</Text> : null}
                </Text>
                <Text style={styles.when}>{fmtWhen(f.started_at)}</Text>
              </View>
            </View>
            <Text style={styles.title}>{runTitle(f.started_at)}</Text>
            <View style={styles.stats}>
              <Stat label="距離" value={fmtKm(f.distance_m)} unit="km" />
              <Stat label="時間" value={fmtDuration(f.duration_s)} />
              <Stat label="ペース" value={fmtPace(f.duration_s, f.distance_m)} unit="/km" />
            </View>
            <MiniRouteMap route={f.route} />
            <View style={styles.actions}>
              <Pressable
                onPress={() => like(f)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityState={{ selected: f.liked }}
                accessibilityLabel={`いいね ${f.likes}件`}
                style={[styles.like, f.liked ? { borderColor: Colors.down, backgroundColor: 'rgba(255,107,107,0.14)' } : { borderColor: Colors.line }]}>
                <Heart filled={f.liked} color={f.liked ? Colors.down : Colors.text} />
                <Text style={[styles.likeText, tabular, { color: f.liked ? Colors.down : Colors.text }]}>{f.likes}</Text>
              </Pressable>
              {f.comments > 0 ? <Text style={styles.comments}>ひとこと {f.comments}件</Text> : null}
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, tabular]}>
        {value}
        {unit ? <Text style={styles.statUnit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { paddingTop: 20, paddingHorizontal: Space.l, paddingBottom: Space.xl, gap: Space.m },
  card: { borderRadius: 16, padding: 16, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: FontSize.body, fontWeight: '700', color: Colors.text },
  simple: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.textMuted },
  when: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '700' },
  title: { fontSize: FontSize.h3, fontWeight: '900', color: Colors.text },
  stats: { flexDirection: 'row', gap: 8 },
  statLabel: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '700' },
  statValue: { fontSize: FontSize.h2, fontWeight: '800', color: Colors.text },
  statUnit: { fontSize: FontSize.tiny, color: Colors.textMuted },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: Colors.track, paddingTop: 10 },
  like: { height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  likeText: { fontSize: 14, fontWeight: '700' },
  comments: { fontSize: FontSize.small, color: Colors.textMuted, fontWeight: '700' },
});
