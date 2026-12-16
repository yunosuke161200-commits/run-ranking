import { StyleSheet, Text, View } from 'react-native';

import { cardColorOf, Colors } from '@/constants/theme';

import { paceRange, type PublicTeam } from './data';

/** チームの色の四角（頭文字入り） */
export function TeamMark({ id, name, size = 56 }: { id: string; name: string; size?: number }) {
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.18, backgroundColor: cardColorOf(id + 'team') }]}>
      <Text style={[styles.markText, { fontSize: size * 0.46 }]}>{name.charAt(0)}</Text>
    </View>
  );
}

export function Badge({ label, tone = 'plain' }: { label: string; tone?: 'brand' | 'plain' }) {
  return (
    <View style={[styles.badge, tone === 'brand' ? { backgroundColor: Colors.brandTint, borderColor: Colors.brand } : null]}>
      <Text style={[styles.badgeText, tone === 'brand' ? { color: Colors.brand } : null]}>{label}</Text>
    </View>
  );
}

/** 初心者歓迎・ペースの目安・参加のしかた */
export function TeamBadges({ t, showJoin = true }: { t: PublicTeam; showJoin?: boolean }) {
  const pace = paceRange(t.pace_fast_s, t.pace_slow_s);
  return (
    <View style={styles.badges}>
      {t.beginner_welcome ? <Badge label="初心者歓迎" tone="brand" /> : null}
      {pace ? <Badge label={pace} /> : null}
      {showJoin ? <Badge label={t.join_mode === 'open' ? 'すぐ参加できる' : '承認制'} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  markText: { fontWeight: '800', color: 'rgba(255,255,255,0.92)' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { height: 24, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1, borderColor: Colors.line, justifyContent: 'center' },
  badgeText: { fontSize: 12, fontWeight: '600', color: Colors.textSub },
});
