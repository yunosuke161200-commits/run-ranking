import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { cardStyle } from '@/components/ui';
import { Colors, FontSize } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';

type Join = { id: string; name: string; avatar_color: number; avatar_url: string | null; league_id: string; league: string; joined_at: string; welcomed: boolean; welcomes: number };

let sample: Join[] = [
  { id: 'u9', name: 'なお', avatar_color: 2, avatar_url: null, league_id: 'sample', league: '多摩川ランナーズ', joined_at: new Date(Date.now() - 30 * 3600_000).toISOString(), welcomed: false, welcomes: 4 },
  { id: 'u13', name: 'まこと', avatar_color: 6, avatar_url: null, league_id: 'sample', league: '多摩川ランナーズ', joined_at: new Date(Date.now() - 5 * 3600_000).toISOString(), welcomed: false, welcomes: 1 },
];

async function loadJoins(): Promise<Join[]> {
  if (!supabase) return sample.map((j) => ({ ...j }));
  const { data, error } = await supabase.rpc('recent_joins');
  if (error) throw error;
  return data as Join[];
}

async function sendWelcome(j: Join) {
  if (!supabase) {
    sample = sample.map((x) => (x.id === j.id ? { ...x, welcomed: true, welcomes: x.welcomes + 1 } : x));
    return;
  }
  const { error } = await supabase.rpc('send_welcome', { lg: j.league_id, target: j.id });
  if (error) throw error;
}

/** フィードの上：最近チームに入った仲間に「ようこそ」を送る */
export function WelcomeStrip() {
  const q = useAsync(loadJoins, []);
  if (!q.data || q.data.length === 0) return null;
  const send = async (j: Join) => {
    q.setData(q.data!.map((x) => (x.id === j.id ? { ...x, welcomed: true, welcomes: x.welcomes + 1 } : x)));
    await sendWelcome(j).catch(() => q.reload());
  };
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <Text style={styles.head}>新しく入った仲間</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {q.data.map((j) => (
          <Pressable
            key={`${j.league_id}-${j.id}`}
            onPress={() => router.push({ pathname: '/user/[id]', params: { id: j.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${j.name}さん、${j.league}に参加`}
            style={[cardStyle, styles.card]}>
            <Avatar name={j.name} size={48} colorIndex={j.avatar_color} url={j.avatar_url} />
            <Text style={styles.name} numberOfLines={1}>
              {j.name}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {j.welcomes > 0 ? `${j.welcomes}人が歓迎` : j.league}
            </Text>
            <Pressable
              onPress={() => !j.welcomed && send(j)}
              disabled={j.welcomed}
              accessibilityRole="button"
              accessibilityLabel={j.welcomed ? '送りました' : `${j.name}さんに「ようこそ」を送る`}
              style={[styles.btn, j.welcomed ? { backgroundColor: Colors.brandTint } : { backgroundColor: Colors.brand }]}>
              <Text style={[styles.btnText, { color: j.welcomed ? Colors.brand : Colors.onBrand }]}>{j.welcomed ? '送りました' : 'ようこそ'}</Text>
            </Pressable>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { fontSize: FontSize.small, fontWeight: '800', color: Colors.textMuted },
  card: { width: 120, borderRadius: 16, padding: 12, alignItems: 'center', gap: 4 },
  name: { fontSize: FontSize.body, fontWeight: '800', color: Colors.text, marginTop: 2 },
  sub: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.textMuted },
  btn: { marginTop: 6, height: 32, alignSelf: 'stretch', borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: FontSize.small, fontWeight: '900' },
});
