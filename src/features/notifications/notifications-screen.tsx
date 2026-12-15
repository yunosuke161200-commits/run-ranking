import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { showDialog } from '@/components/dialog';
import { IconArrowDown, IconArrowUp, IconMission, IconRanking, IconTeam } from '@/components/icons';
import { EmptyCard, cardStyle, fmtWhen } from '@/components/ui';
import { Colors, FontSize, Space } from '@/constants/theme';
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
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={Colors.brand} />}>
      {q.error ? <EmptyCard title="通知を読み込めませんでした" body="下に引っぱって読み込み直してください。" /> : null}
      {!q.data && !q.error ? <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} /> : null}
      {q.data && q.data.length === 0 ? (
        <EmptyCard title="通知はまだありません" body="順位が動いたときや、仲間が応援してくれたときにここに届きます。" />
      ) : null}
      {groups.map(([label, items]) => (
        <View key={label} style={{ gap: 8 }}>
          <Text style={styles.group}>{label}</Text>
          <View style={[cardStyle, styles.list]}>
            {items.map((n, i) => (
              <Row key={n.id} n={n} first={i === 0} onAnswered={() => q.setData((q.data ?? []).filter((x) => x.id !== n.id))} />
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function Row({ n, first, onAnswered }: { n: Notice; first: boolean; onAnswered: () => void }) {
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
      style={({ pressed }) => [styles.row, !first && styles.rowLine, !n.read && { backgroundColor: Colors.brandTint }, pressed && { opacity: 0.7 }]}>
      <Badge n={n} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.title}>{n.title}</Text>
        {n.body ? <Text style={styles.body}>{n.body}</Text> : null}
        <Text style={styles.when}>{fmtWhen(n.created_at)}</Text>
        {n.kind === 'follow_request' && n.actor ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <Pressable onPress={() => answer(true)} accessibilityRole="button" style={[styles.btn, { backgroundColor: Colors.brand }]}>
              <Text style={[styles.btnText, { color: Colors.onBrand }]}>承認する</Text>
            </Pressable>
            <Pressable onPress={() => answer(false)} accessibilityRole="button" style={[styles.btn, { backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.line }]}>
              <Text style={styles.btnText}>削除</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      {!n.read ? <View style={styles.dot} accessibilityElementsHidden /> : null}
    </Pressable>
  );
}

/** 人からの通知は顔、それ以外は種類のしるし */
function Badge({ n }: { n: Notice }) {
  if (n.actor) {
    const mark = n.kind === 'overtaken' ? Colors.down : n.kind === 'overtook' ? Colors.up : null;
    return (
      <View>
        <Avatar name={n.actor.name} size={44} colorIndex={n.actor.avatar_color} url={n.actor.avatar_url} />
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
      <Icon size={22} color={Colors.brand} />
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
  content: { padding: Space.l, gap: Space.l, paddingBottom: Space.xxl },
  group: { fontSize: FontSize.small, fontWeight: '800', color: Colors.textMuted },
  list: { borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 14, paddingHorizontal: 14, alignItems: 'flex-start' },
  rowLine: { borderTopWidth: 1, borderTopColor: Colors.track },
  title: { fontSize: FontSize.body, fontWeight: '800', color: Colors.text, lineHeight: 21 },
  body: { fontSize: FontSize.small, color: Colors.textSub, lineHeight: 19 },
  when: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '700' },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.brand, marginTop: 6 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  mini: { position: 'absolute', right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.card },
  btn: { height: 36, paddingHorizontal: 16, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: FontSize.small, fontWeight: '800', color: Colors.text },
});
