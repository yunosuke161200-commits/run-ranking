import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, H2 } from '@/components/ui';
import { Colors, FontSize, Space } from '@/constants/theme';
import { requestHealthAccess, syncHealth } from '@/features/import/sync';
import { signOut, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/** S-54 設定・S-55 連携・S-56 退会（最小限） */
export default function Settings() {
  const { demo } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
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
    Alert.alert('退会する', 'あなたの記録、ルート、フォロー、チームへの参加、ポイントと装飾がすべて消え、元に戻せません。', [
      { text: 'やめる', style: 'cancel' },
      {
        text: '退会する',
        style: 'destructive',
        onPress: async () => {
          const { error } = (await supabase?.rpc('delete_my_account')) ?? { error: null };
          if (error) return Alert.alert('退会できませんでした', 'しばらくしてからもう一度お試しください。');
          await signOut();
          router.replace('/login');
        },
      },
    ]);

  return (
    <ScrollView style={{ backgroundColor: Colors.background }} contentContainerStyle={styles.content}>
      <Card style={{ gap: 12 }}>
        <H2>連携</H2>
        <Text style={styles.body}>{source}からランの記録を読み込みます。アプリを開くたびに自動で取り込みます。</Text>
        <Row label={`${source}の許可を確認する`} onPress={() => requestHealthAccess()} />
        <Row label="今すぐ取り込む" onPress={sync} />
        {msg ? <Text style={styles.msg}>{msg}</Text> : null}
      </Card>
      <Card style={{ gap: 4 }}>
        <H2>アカウント</H2>
        {!demo ? <Row label="ログアウト" onPress={() => signOut()} /> : null}
        {!demo ? <Row label="退会する" danger onPress={del} /> : <Text style={styles.body}>見本データで表示中です。</Text>}
      </Card>
      <Text style={styles.note}>健康データは順位の計算にだけ使い、広告やマーケティングには使いません。</Text>
    </ScrollView>
  );
}

function Row({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <Text style={[styles.rowText, danger && { color: Colors.down }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: Space.l, gap: Space.l },
  body: { fontSize: FontSize.small, color: Colors.textSub, lineHeight: 20 },
  row: { minHeight: 48, justifyContent: 'center', borderTopWidth: 1, borderTopColor: Colors.track },
  rowText: { fontSize: FontSize.body, fontWeight: '700', color: Colors.text },
  msg: { fontSize: FontSize.small, color: Colors.brand, fontWeight: '700' },
  note: { fontSize: FontSize.tiny, color: Colors.textMuted, textAlign: 'center' },
});
