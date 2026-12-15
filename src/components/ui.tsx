import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Colors, FontSize, Radius } from '@/constants/theme';

/** 白いカード（細い線と薄い影） */
export const cardStyle: ViewStyle = {
  backgroundColor: Colors.card,
  borderWidth: 1,
  borderColor: Colors.cardBorder,
  shadowColor: Colors.text,
  shadowOpacity: 0.06,
  shadowRadius: 2,
  shadowOffset: { width: 0, height: 1 },
  elevation: 1,
};

export function Card({ children, style, radius = 20, padding = 16 }: { children: React.ReactNode; style?: ViewStyle; radius?: number; padding?: number }) {
  return <View style={[cardStyle, { borderRadius: radius, padding }, style]}>{children}</View>;
}

export function H2({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.h2Row}>
      <Text style={styles.h2} accessibilityRole="header">
        {children}
      </Text>
      {typeof right === 'string' ? <Text style={styles.h2Right}>{right}</Text> : right}
    </View>
  );
}

/** 切替タブ（2〜3個） */
export function Segmented<T extends string | number | boolean>({
  items, value, onChange, compact = false,
}: { items: { key: T; label: string }[]; value: T; onChange: (v: T) => void; compact?: boolean }) {
  return (
    <View style={[compact ? styles.segCompact : [cardStyle, styles.seg]]} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={String(it.key)}
            onPress={() => onChange(it.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segBtn, compact && { height: 36, borderRadius: 8 }, on && { backgroundColor: compact ? Colors.card : Colors.line }]}>
            <Text style={[styles.segText, compact && { fontSize: 13 }, { color: on ? Colors.text : Colors.textMuted }]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 伸びる進み具合バー（動きを減らす設定では止まる：reanimatedの既定） */
export function ProgressBar({ ratio, color = Colors.brand, height = 8 }: { ratio: number; color?: string; height?: number }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(Math.max(0, Math.min(1, ratio)), { duration: 600 });
  }, [ratio, w]);
  const anim = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: Colors.track, overflow: 'hidden', flex: 1 }}>
      <Animated.View style={[{ height: '100%', backgroundColor: color, borderRadius: height / 2 }, anim]} />
    </View>
  );
}

export function PrimaryButton({ label, onPress, style, disabled }: { label: string; onPress: () => void; style?: ViewStyle; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.primary, (pressed || disabled) && { opacity: 0.7 }, style]}>
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

export function EmptyCard({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
      {children}
    </Card>
  );
}

export const fmtNum = (v: number) => Math.round(v).toLocaleString('ja-JP');
export const fmtKm = (m: number) => (Math.floor(m / 100) / 10).toFixed(1);
export function fmtDuration(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`;
}
export function fmtPace(durationS: number, distanceM: number) {
  if (distanceM <= 0) return '—';
  const p = Math.round(durationS / (distanceM / 1000));
  return `${Math.floor(p / 60)}'${String(p % 60).padStart(2, '0')}"`;
}
const DOW = ['日', '月', '火', '水', '木', '金', '土'];
/** 「今日 6:12」「昨日 12:20」「12/13（土）7:00」 */
export function fmtWhen(iso: string) {
  const d = new Date(iso);
  const j = new Date(d.getTime() + 9 * 3600_000);
  const now = new Date(Date.now() + 9 * 3600_000);
  const day = (x: Date) => Math.floor(x.getTime() / 86400_000);
  const hm = `${j.getUTCHours()}:${String(j.getUTCMinutes()).padStart(2, '0')}`;
  const diff = day(now) - day(j);
  if (diff === 0) return `今日 ${hm}`;
  if (diff === 1) return `昨日 ${hm}`;
  return `${j.getUTCMonth() + 1}/${j.getUTCDate()}（${DOW[j.getUTCDay()]}）${hm}`;
}

const styles = StyleSheet.create({
  h2Row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  h2: { fontSize: FontSize.h3, fontWeight: '800', color: Colors.text },
  h2Right: { fontSize: FontSize.small, color: Colors.textMuted, fontWeight: '600' },
  seg: { flexDirection: 'row', gap: 4, borderRadius: Radius.button, padding: 4 },
  segCompact: { flexDirection: 'row', gap: 4, borderRadius: 10, padding: 3, backgroundColor: Colors.background },
  segBtn: { flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 14, fontWeight: '600' },
  primary: { height: 44, borderRadius: Radius.button, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 16 },
  primaryText: { color: Colors.onBrand, fontSize: 14, fontWeight: '800' },
  emptyTitle: { fontSize: FontSize.h3, fontWeight: '600', color: Colors.text },
  emptyBody: { fontSize: FontSize.body, color: Colors.textSub, textAlign: 'center', lineHeight: 22 },
});
