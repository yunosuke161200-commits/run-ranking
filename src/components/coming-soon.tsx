import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { Colors, FontSize, Radius, Space } from '@/constants/theme';

/** まだ作っていない画面の仮置き（見た目だけそろえる） */
export function ComingSoon({ title, caption, note }: { title: string; caption?: string; note: string }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader title={title} caption={caption} />
        <View style={styles.card}>
          <Text style={styles.title}>準備中です</Text>
          <Text style={styles.body}>{note}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { paddingTop: 20, paddingHorizontal: Space.l, paddingBottom: Space.xl, gap: Space.l },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: Space.xl, gap: Space.s, borderWidth: 1, borderColor: Colors.cardBorder },
  title: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.text },
  body: { fontSize: FontSize.body, color: Colors.textSub, lineHeight: 22 },
});
