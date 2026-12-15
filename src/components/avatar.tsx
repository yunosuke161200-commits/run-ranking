import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { AvatarColors, Colors } from '@/constants/theme';

type Props = {
  name: string;
  size: number;
  colorIndex?: number;
  url?: string | null;
  /** 装飾の枠の色。なければ薄い線 */
  ring?: string | null;
  ringWidth?: number;
};

/** アバター（装飾の枠付き）。画像がなければ頭文字 */
export function Avatar({ name, size, colorIndex = 0, url, ring, ringWidth = 2 }: Props) {
  const bg = AvatarColors[((colorIndex % AvatarColors.length) + AvatarColors.length) % AvatarColors.length];
  return (
    <View
      style={[
        styles.box,
        { width: size, height: size, borderRadius: size / 2, borderWidth: ringWidth, borderColor: ring ?? Colors.line, backgroundColor: bg },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {url ? (
        <Image source={{ uri: url }} style={{ width: size - ringWidth * 2, height: size - ringWidth * 2, borderRadius: size / 2 }} />
      ) : (
        <Text style={[styles.initial, { fontSize: Math.round(size * 0.38) }]}>{name.charAt(0)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 },
  initial: { fontWeight: '900', color: Colors.text },
});
