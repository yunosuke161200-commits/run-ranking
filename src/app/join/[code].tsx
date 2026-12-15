import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, PrimaryButton } from '@/components/ui';
import { Colors, FontSize, Space } from '@/constants/theme';
import { joinLeague, previewLeague } from '@/features/team/data';
import { useAsync } from '@/lib/use-async';

/** S-02 招待からの参加 */
export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data, error } = useAsync(() => previewLeague(code), [code]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const join = async () => {
    setBusy(true);
    try {
      await joinLeague(code);
      router.replace('/team');
    } catch (e) {
      setErr(String((e as { message?: string }).message).includes('league_full') ? 'このチームは満員です（100人まで）。' : '参加できませんでした。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        {data === null && !error ? (
          <ActivityIndicator color={Colors.brand} />
        ) : !data ? (
          <Card style={{ gap: 8 }}>
            <Text style={styles.title}>招待コードが見つかりません</Text>
            <Text style={styles.body}>コードをもう一度確かめてください。</Text>
          </Card>
        ) : (
          <Card style={{ gap: 12, alignItems: 'center', paddingVertical: 28 }}>
            <Text style={styles.caption}>チームに招待されています</Text>
            <Text style={styles.title}>{data.name}</Text>
            <Text style={styles.body}>{[data.area, `メンバー${data.member_count}人`].filter(Boolean).join('・')}</Text>
            {err ? <Text style={{ color: Colors.down }}>{err}</Text> : null}
            <PrimaryButton label={busy ? '参加中…' : 'このチームに参加する'} onPress={join} disabled={busy} style={{ alignSelf: 'stretch', marginTop: Space.s }} />
            <Text style={styles.note}>参加すると、チームのメンバーにあなたの記録とランキングが見えるようになります。</Text>
          </Card>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { flex: 1, padding: Space.l, justifyContent: 'center' },
  caption: { fontSize: FontSize.small, color: Colors.textMuted, fontWeight: '700' },
  title: { fontSize: 22, fontWeight: '900', color: Colors.text },
  body: { fontSize: FontSize.body, color: Colors.textSub },
  note: { fontSize: FontSize.tiny, color: Colors.textMuted, textAlign: 'center', lineHeight: 16 },
});
