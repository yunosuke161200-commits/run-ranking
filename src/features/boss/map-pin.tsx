import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';

import type { BossPhase } from './schedule';

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  color: string;
  short: string;
  tag: string;
  phase: BossPhase | 'done';
  label: string;
};

export type BossMapHandle = {
  /** zoom は「地図の絵の拡大率」（0.22〜1.6）。本物の地図ではズームレベルに読み替える */
  centerOn: (p: { lat: number; lng: number }, zoom?: number, animate?: boolean) => void;
  zoomBy: (f: number) => void;
};

export type BossMapProps = {
  pins: MapPin[];
  me: { lat: number; lng: number } | null;
  selected: string | null;
  onPinPress: (id: string) => void;
  /** 最初に表示する場所と拡大率 */
  home: { lat: number; lng: number; zoom: number };
};

const TAG: Record<MapPin['phase'], { bg: string; fg: string; border: string }> = {
  live: { bg: Colors.brand, fg: '#000', border: Colors.brand },
  always: { bg: Colors.brand, fg: '#000', border: Colors.brand },
  hurry: { bg: Colors.down, fg: '#fff', border: Colors.down },
  lock: { bg: 'rgba(18,18,18,0.92)', fg: Colors.textSub, border: Colors.line },
  done: { bg: Colors.gold, fg: '#000', border: Colors.gold },
};

export const Pin = memo(function Pin({ pin, selected, onPress }: { pin: MapPin; selected: boolean; onPress: (id: string) => void }) {
  const t = TAG[pin.phase];
  const lock = pin.phase === 'lock';
  return (
    <Pressable onPress={() => onPress(pin.id)} accessibilityRole="button" accessibilityLabel={`${pin.label}、${pin.tag}`} style={styles.pin} hitSlop={4}>
      <View
        style={[
          styles.tok,
          { backgroundColor: pin.color },
          lock && styles.tokLock,
          pin.phase === 'done' && { borderColor: Colors.gold },
          selected && styles.tokSel,
        ]}>
        <Text style={[styles.tokText, lock && { color: '#BBBBBB' }]} numberOfLines={2}>
          {pin.short}
        </Text>
        {lock ? <View style={styles.tokShade} /> : null}
      </View>
      <View style={[styles.tag, { backgroundColor: t.bg, borderColor: t.border }]}>
        <Text style={[styles.tagText, { color: t.fg }]} numberOfLines={1}>
          {pin.tag}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  pin: { alignItems: 'center', gap: 4, padding: 4 },
  tok: {
    width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#FFFFFF', overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 8, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  tokLock: { borderColor: '#555555' },
  tokShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  tokSel: { borderColor: Colors.brand, transform: [{ scale: 1.12 }] },
  tokText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', textAlign: 'center', lineHeight: 14, zIndex: 1 },
  tag: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  tagText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
