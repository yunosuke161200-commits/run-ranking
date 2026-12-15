import { StyleSheet, Text, View } from 'react-native';

import { Colors, FontSize } from '@/constants/theme';

import { bossById } from './master';

/** 仮の絵：ボスの色の角丸に、名前の地名を出す（本番の絵はデザインを決めてから差し替える） */
export function BossArt({ bossId, size = 56 }: { bossId: string; size?: number }) {
  const b = bossById(bossId);
  const label = b ? b.name.split('の')[0] : '？';
  return (
    <View
      style={[styles.art, { width: size, height: size, borderRadius: size * 0.22, backgroundColor: b?.color ?? Colors.textFaint }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Text style={[styles.artText, { fontSize: Math.max(11, size * 0.22) }]} numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </Text>
    </View>
  );
}

export function Stars({ value, size = FontSize.body }: { value: number; size?: number }) {
  return (
    <Text style={{ fontSize: size, letterSpacing: 1 }} accessibilityLabel={`星${value}`}>
      <Text style={{ color: Colors.gold }}>{'★'.repeat(value)}</Text>
      <Text style={{ color: Colors.line }}>{'★'.repeat(Math.max(0, 5 - value))}</Text>
    </Text>
  );
}

export function Pill({ label, tone = 'plain' }: { label: string; tone?: 'plain' | 'brand' | 'gold' }) {
  const c = tone === 'brand' ? Colors.brand : tone === 'gold' ? Colors.goldText : Colors.textMuted;
  return (
    <View style={[styles.pill, { borderColor: c, backgroundColor: tone === 'brand' ? Colors.brandTint : 'transparent' }]}>
      <Text style={[styles.pillText, { color: c }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  artText: { color: '#FFFFFF', fontWeight: '900' },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  pillText: { fontSize: FontSize.tiny, fontWeight: '800' },
});
