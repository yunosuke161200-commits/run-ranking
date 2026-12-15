import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { Colors } from '@/constants/theme';

/** 目立たせたい面（自分の順位、目標の追い込み、結果発表など）。くすんだ単色で、文字は Colors.onHero を使う */
export function Hero({ children, style, color, ...rest }: ViewProps & { children: ReactNode; color?: string; glow?: boolean }) {
  return (
    <View {...rest} style={[styles.box, color ? { backgroundColor: color } : null, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: Colors.hero },
});
