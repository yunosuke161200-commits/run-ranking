import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { EmptyCard } from '@/components/ui';
import { Colors, FontSize, Space, tabular } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';

import { loadBossHub } from './data';
import { BOSSES } from './master';
import { Stars } from './parts';

/** ボス図鑑：倒したボスと、手に入れたアイテムの★ */
export function ZukanScreen() {
  const { data, error } = useAsync(loadBossHub, []);
  const cellW = Math.floor((Math.min(useWindowDimensions().width, 520) - Space.l * 2 - 8 * 3) / 4);
  if (!data) {
    return <View style={styles.center}>{error ? <EmptyCard title="読み込めませんでした" /> : <ActivityIndicator color={Colors.brand} />}</View>;
  }
  const got = data.list.filter((x) => x.defeats > 0).length;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.proto}>
        <Text style={styles.protoT}>試作の画面（仮）</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[
            { t: '城レイドの窓', go: () => router.push({ pathname: '/boss/castle/[id]', params: { id: 'futako' } }) },
            { t: '討伐中の画面', go: () => router.push('/boss/hunt') },
            { t: 'ボスと武器', go: () => router.push('/boss/lore') },
          ].map((x) => (
            <Pressable key={x.t} onPress={x.go} accessibilityRole="button" style={styles.protoBtn}>
              <Text style={styles.protoBtnT}>{x.t}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Text style={styles.lead}>
        <Text style={[styles.count, tabular]}>{got}</Text> / {BOSSES.length} 体を倒しました
      </Text>
      <Text style={styles.note}>倒すたびにアイテムの★を引き直せます。★が上なら入れ替え、同じか下ならかけらになります。</Text>
      <View style={styles.grid}>
        {BOSSES.map((b) => {
          const it = data.list.find((x) => x.id === b.id);
          const done = !!it && it.defeats > 0;
          return (
            <Pressable
              key={b.id}
              onPress={() => router.push({ pathname: '/boss/[id]', params: { id: b.id } })}
              accessibilityRole="button"
              accessibilityLabel={done ? `${b.name}、${it!.defeats}回倒した` : `${b.name}、まだ倒していない`}
              style={[styles.cell, { width: cellW }]}>
              <View style={[styles.art, { backgroundColor: done ? b.color : '#2A2A2A' }]}>
                <Text style={[styles.artText, !done && { color: '#555555' }]}>{done ? b.name.split('の')[0] : '？'}</Text>
              </View>
              <Text style={styles.name} numberOfLines={2}>
                {done ? b.name : b.spotName}
              </Text>
              {done ? (
                <>
                  <Stars value={it!.item_stars ?? 1} size={11} />
                  <Text style={[styles.sub, tabular]}>{it!.defeats}回</Text>
                </>
              ) : (
                <Text style={styles.sub}>まだ</Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  proto: { backgroundColor: Colors.card, borderRadius: 14, padding: 12, gap: 8, borderWidth: 1.5, borderColor: Colors.line },
  protoT: { fontSize: FontSize.small, fontWeight: '800', color: Colors.textMuted },
  protoBtn: { borderWidth: 1.5, borderColor: Colors.text, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  protoBtnT: { fontSize: FontSize.small, fontWeight: '800', color: Colors.text },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Space.l },
  content: { padding: Space.l, paddingBottom: Space.xxl, gap: Space.m },
  lead: { fontSize: FontSize.h3, color: Colors.text, fontWeight: '800' },
  count: { fontSize: 28 },
  note: { fontSize: FontSize.small, color: Colors.textMuted, lineHeight: 19 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { backgroundColor: Colors.card, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 4, alignItems: 'center', gap: 4 },
  art: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  artText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12, textAlign: 'center' },
  name: { fontSize: 11, color: Colors.textSub, textAlign: 'center', lineHeight: 14, minHeight: 28 },
  sub: { fontSize: 11, color: Colors.textMuted },
});
