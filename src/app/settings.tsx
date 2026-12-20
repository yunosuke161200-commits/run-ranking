import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { showDialog } from '@/components/dialog';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Btn, Cap, GIcon, Win } from '@/components/gui';
import { Colors } from '@/constants/theme';
import { COACH_KEY } from '@/features/boss/home-screen';
import { requestHealthAccess, syncHealth } from '@/features/import/sync';
import { Avatar } from '@/components/avatar';
import { loadBlocked, unblockUser } from '@/features/profile/data';
import { useAsync } from '@/lib/use-async';
import { signOut, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/** S-54 設定・S-55 連携・S-56 退会（最小限） */
export default function Settings() {
  const { demo } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
  const blocked = useAsync(loadBlocked, []);
  const source = Platform.OS === 'ios' ? 'ヘルスケア' : 'ヘルスコネクト';

  const sync = async () => {
    setMsg('取り込み中…');
    try {
      const n = await syncHealth();
      setMsg(n > 0 ? `${n}件の記録を送りました` : '新しい記録はありませんでした');
    } catch {
      setMsg('取り込めませんでした');
    }
  };
  const del = () =>
    showDialog('退会する', 'あなたの記録、ルート、フォロー、チームへの参加、ポイントと装飾がすべて消え、元に戻せません。', [
      { text: 'やめる', style: 'cancel' },
      {
        text: '退会する',
        style: 'destructive',
        onPress: async () => {
          const { error } = (await supabase?.rpc('delete_my_account')) ?? { error: null };
          if (error) return showDialog('退会できませんでした', 'しばらくしてからもう一度お試しください。');
          await signOut();
          router.replace('/login');
        },
      },
    ]);

  const coachAgain = async () => {
    await AsyncStorage.removeItem(COACH_KEY).catch(() => {});
    router.dismissAll();
  };

  return (
    <Win title="設定" scroll={false}>
      <ScrollView contentContainerStyle={styles.content}>
        <Cap style={styles.k}>記録の取り込み</Cap>
        <Text style={styles.body}>{source}からランの記録を読み込みます。アプリを開くたびに自動で取り込みます。</Text>
        <Row label={`${source}の許可を確認する`} onPress={() => requestHealthAccess()} />
        <Row label="今すぐ取り込む" onPress={sync} />
        {msg ? <Text style={styles.msg}>{msg}</Text> : null}

        <Cap style={styles.k}>プロフィール</Cap>
        <Row label="ニックネームとアイコンの色を変える" onPress={() => router.push('/welcome')} />
        <Row label="ボタンの説明をもう一度見る" onPress={coachAgain} />

        <Cap style={styles.k}>ブロックした人</Cap>
        {blocked.data && blocked.data.length ? (
          blocked.data.map((b) => (
            <View key={b.id} style={styles.blockRow}>
              <Avatar name={b.name} size={32} colorIndex={b.avatar_color} url={b.avatar_url} ringWidth={1.5} />
              <Text style={styles.blockName}>{b.name}</Text>
              <Btn
                sm
                label="解除"
                onPress={() =>
                  showDialog(`${b.name}さんのブロックを解除`, 'また記録や応援が見えるようになります。フォローは元に戻らないので、必要ならもう一度フォローしてください。', [
                    { text: 'やめる', style: 'cancel' },
                    { text: '解除する', onPress: () => unblockUser(b.id).then(blocked.reload).catch(() => showDialog('解除できませんでした')) },
                  ])
                }
                style={{ minHeight: 34 }}
              />
            </View>
          ))
        ) : (
          <Text style={[styles.body, { paddingVertical: 8 }]}>ブロックしている人はいません。相手のページの「…」からブロックできます。</Text>
        )}

        <Cap style={styles.k}>アカウント</Cap>
        {!demo ? <Row label="ログアウト" onPress={() => signOut()} /> : null}
        {!demo ? <Row label="退会する" danger onPress={del} /> : <Text style={styles.body}>見本データで表示中です。</Text>}
        <Text style={styles.note}>健康データは順位の計算にだけ使い、広告やマーケティングには使いません。</Text>
      </ScrollView>
    </Win>
  );
}

function Row({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.pressed }]}>
      <Text style={[styles.rowText, danger && { color: Colors.down }]}>{label}</Text>
      {danger ? null : <GIcon.chev size={16} color={Colors.textSub} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 18, paddingBottom: 28 },
  k: { fontWeight: '700', marginTop: 18, marginBottom: 4 },
  body: { fontSize: 12, color: Colors.textSub, lineHeight: 18 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: Colors.rule },
  rowText: { flex: 1, fontSize: 14, color: Colors.text },
  msg: { fontSize: 12, color: Colors.text, fontWeight: '700', marginTop: 6 },
  blockRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderBottomWidth: 1, borderBottomColor: Colors.rule },
  blockName: { flex: 1, fontSize: 14, fontWeight: '700', color: Colors.text },
  note: { fontSize: 11, color: Colors.textSub, textAlign: 'center', marginTop: 20 },
});
