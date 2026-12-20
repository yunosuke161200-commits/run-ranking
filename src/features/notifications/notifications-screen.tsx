import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { showDialog } from '@/components/dialog';
import { IconArrowDown, IconArrowUp, IconMission, IconRanking, IconTeam } from '@/components/icons';
import { Btn } from '@/components/gui';
import { EmptyCard, fmtWhen } from '@/components/ui';
import { Colors, Space } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';

import { answerFollowRequest, loadNotifications, markAllRead, type Notice } from './data';

/** S-40 通知（順位の変動、応援、フォロー申請など） */
export function NotificationsScreen() {
  const q = useAsync(loadNotifications, []);
  // 開いたら既読にする（一覧の点は、この画面を出ている間は残す）
  useEffect(() => {
    if (q.data) markAllRead();
  }, [q.data]);

  const groups = group(q.data ?? []);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={Colors.brand} />}>
      {q.error ? <EmptyCard title="通知を読み込めませんでした" body="下に引っぱって読み込み直してください。" /> : null}
      {!q.data && !q.error ? <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} /> : null}
      {q.data && q.data.length === 0 ? (
        <EmptyCard title="通知はまだありません" body="順位が動いたときや、仲間が応援してくれたときにここに届きます。" />
      ) : null}
      {groups.map(([label, items]) => (
        <View key={label}>
          <Text style={styles.group}>{label}</Text>
          <View>
            {items.map((n) => (
              <Row key={n.id} n={n} onAnswered={() => q.setData((q.data ?? []).filter((x) => x.id !== n.id))} />
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function Row({ n, onAnswered }: { n: Notice; onAnswered: () => void }) {
  const open = () => n.link && router.push(n.link as Href);
  const answer = async (accept: boolean) => {
    if (!n.actor) return;
    try {
      await answerFollowRequest(n.actor.id, accept, n.id);
      onAnswered();
    } catch {
      showDialog('できませんでした', 'しばらくしてからもう一度お試しください。');
    }
  };
  return (
    <Pressable
      onPress={open}
      disabled={!n.link}
      accessibilityRole="button"
      accessibilityLabel={`${n.read ? '' : '未読、'}${n.title}${n.body ? `、${n.body}` : ''}`}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.pressed }]}>
      <View style={[styles.dot, n.read && { backgroundColor: 'transparent' }]} accessibilityElementsHidden />
      <Badge n={n} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>{n.title}</Text>
        {n.body ? <Text style={styles.body}>{n.body}</Text> : null}
        {n.kind === 'follow_request' && n.actor ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <Btn sm pri label="承認する" onPress={() => answer(true)} style={{ minHeight: 34 }} />
            <Btn sm label="削除" onPress={() => answer(false)} style={{ minHeight: 34 }} />
          </View>
        ) : null}
      </View>
      <Text style={styles.when}>{fmtWhen(n.created_at)}</Text>
    </Pressable>
  );
}

/** 人からの通知は顔、それ以外は種類のしるし */
function Badge({ n }: { n: Notice }) {
  if (n.actor) {
    const mark = n.kind === 'overtaken' ? Colors.down : n.kind === 'overtook' ? Colors.up : null;
    return (
      <View>
        <Avatar name={n.actor.name} size={36} ringWidth={1.5} colorIndex={n.actor.avatar_color} url={n.actor.avatar_url} />
        {mark ? (
          <View style={[styles.mini, { backgroundColor: mark }]}>
            {n.kind === 'overtaken' ? <IconArrowDown size={11} color="#fff" /> : <IconArrowUp size={11} color="#fff" />}
          </View>
        ) : null}
      </View>
    );
  }
  const Icon = n.kind === 'goal_near' || n.kind === 'goal_done' ? IconTeam : n.kind === 'level_up' ? IconMission : IconRanking;
  return (
    <View style={styles.icon}>
      <Icon size={18} color={Colors.text} />
    </View>
  );
}

function group(list: Notice[]): [string, Notice[]][] {
  const day = (iso: string) => Math.floor((new Date(iso).getTime() + 9 * 3600_000) / 86400_000);
  const today = day(new Date().toISOString());
  const out: Record<string, Notice[]> = {};
  for (const n of list) {
    const d = today - day(n.created_at);
    const k = d === 0 ? '今日' : d === 1 ? '昨日' : d < 7 ? 'この1週間' : 'それより前';
    (out[k] ??= []).push(n);
  }
  return ['今日', '昨日', 'この1週間', 'それより前'].filter((k) => out[k]).map((k) => [k, out[k]]);
}

const styles = StyleSheet.create({
  content: { padding: 18, paddingBottom: 28 },
  group: { fontSize: 12, fontWeight: '700', color: Colors.textSub, marginTop: 10, marginBottom: 2 },
  row: { flexDirection: 'row', gap: 10, paddingVertical: 12, alignItems: 'flex-start', borderBottomWidth: 1, borderBottomColor: Colors.rule },
  title: { fontSize: 13, fontWeight: '700', color: Colors.text, lineHeight: 19 },
  body: { fontSize: 11, color: Colors.textSub, lineHeight: 16 },
  when: { fontSize: 11, color: Colors.textSub, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.text, marginTop: 15 },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.card, borderWidth: 1.5, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  mini: { position: 'absolute', right: -2, bottom: -2, width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.card },
});
