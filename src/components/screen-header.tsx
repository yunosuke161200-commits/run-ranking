import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconBell } from '@/components/icons';
import { Colors, FontSize, headFont } from '@/constants/theme';
import { useUnreadCount } from '@/features/notifications/data';

/** 各タブの上の見出し（小さな説明＋大きな題名＋通知ボタン） */
export function ScreenHeader({ caption, title, right }: { caption?: string; title: string; right?: ReactNode }) {
  const unread = useUnreadCount() > 0;
  return (
    <View style={styles.row}>
      <View style={{ gap: 2, flex: 1 }}>
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {right ?? (
        <Link href="/notifications" asChild>
          <Pressable
            style={styles.bell}
            accessibilityRole="button"
            accessibilityLabel={unread ? '通知（未読あり）' : '通知'}>
            <IconBell color={Colors.text} />
            {unread ? <View style={styles.dot} /> : null}
          </Pressable>
        </Link>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  caption: { fontSize: FontSize.small, color: Colors.textMuted },
  title: { ...headFont, fontSize: FontSize.h1, color: Colors.text, letterSpacing: 0.5 },
  bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.down, borderWidth: 2, borderColor: Colors.card },
});
