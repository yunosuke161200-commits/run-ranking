import { type ReactNode, useState } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';

/**
 * 目立たせたい面（自分の順位、目標の追い込み、結果発表など）。
 * ティールのグラデーションに、右上から光が差すような円を重ねる。文字は Colors.onHero を使う。
 */
export function Hero({ children, style, glow = true, ...rest }: ViewProps & { children: ReactNode; glow?: boolean }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      {...rest}
      style={[styles.box, style]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 ? (
        <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="heroBg" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={Colors.heroFrom} />
              <Stop offset="1" stopColor={Colors.heroTo} />
            </LinearGradient>
            <RadialGradient id="heroGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#5FF5DC" stopOpacity={0.35} />
              <Stop offset="1" stopColor="#5FF5DC" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={size.w} height={size.h} fill="url(#heroBg)" />
          {glow ? (
            <>
              <Circle cx={size.w * 0.92} cy={size.h * 0.05} r={Math.max(size.w, size.h) * 0.55} fill="url(#heroGlow)" />
              <Circle cx={size.w * 0.88} cy={size.h * 0.12} r={Math.min(size.w, size.h) * 0.42} fill="none" stroke="#FFFFFF" strokeOpacity={0.08} strokeWidth={1.5} />
              <Circle cx={size.w * 0.88} cy={size.h * 0.12} r={Math.min(size.w, size.h) * 0.62} fill="none" stroke="#FFFFFF" strokeOpacity={0.05} strokeWidth={1.5} />
            </>
          ) : null}
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: Colors.brandDark, borderWidth: 1, borderColor: 'rgba(95,245,220,0.35)' },
});
