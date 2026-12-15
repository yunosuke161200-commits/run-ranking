import Slider from '@react-native-community/slider';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Colors, FontSize } from '@/constants/theme';

import { type Coord, lengthOf, pointAt } from './data';

const H = 200;

/** 自分のルートの上で、区間（2点）またはスポット（1点）を選ぶ */
export function RoutePicker({
  coords, width, from, to, onFrom, onTo, single = false,
}: { coords: Coord[]; width: number; from: number; to?: number; onFrom: (m: number) => void; onTo?: (m: number) => void; single?: boolean }) {
  const total = lengthOf(coords);
  const lat0 = coords.reduce((s, p) => s + p[1], 0) / coords.length;
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111_320, ky = 110_540;
  const xs = coords.map((p) => p[0] * kx), ys = coords.map((p) => p[1] * ky);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const pad = 20;
  const scale = Math.min((width - pad * 2) / Math.max(maxX - minX, 1), (H - pad * 2) / Math.max(maxY - minY, 1));
  const ox = (width - (maxX - minX) * scale) / 2, oy = (H - (maxY - minY) * scale) / 2;
  const proj = (p: Coord) => [ox + (p[0] * kx - minX) * scale, H - (oy + (p[1] * ky - minY) * scale)];
  const path = (pts: Coord[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${proj(p).map((v) => v.toFixed(1)).join(' ')}`).join(' ');

  // 選んだ範囲の線
  const part: Coord[] = [];
  if (!single && to !== undefined) {
    part.push(pointAt(coords, from));
    let acc = 0;
    for (let i = 1; i < coords.length; i++) {
      acc += lengthOf([coords[i - 1], coords[i]]);
      if (acc > from && acc < to) part.push(coords[i]);
    }
    part.push(pointAt(coords, to));
  }
  const a = proj(pointAt(coords, from));
  const b = to !== undefined ? proj(pointAt(coords, to)) : null;
  const km = (m: number) => (m / 1000).toFixed(2);

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.box}>
        <Svg width={width} height={H}>
          <Path d={path(coords)} stroke={Colors.textFaint} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {part.length > 1 ? <Path d={path(part)} stroke={Colors.brand} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
          <Circle cx={a[0]} cy={a[1]} r={single ? 10 : 8} fill={single ? Colors.brandDark : Colors.card} stroke={Colors.brand} strokeWidth={3} />
          {b ? <Circle cx={b[0]} cy={b[1]} r={8} fill={Colors.brand} stroke={Colors.card} strokeWidth={3} /> : null}
        </Svg>
      </View>
      <Text style={styles.label}>{single ? `スポットの位置：スタートから ${km(from)}km` : `始点：スタートから ${km(from)}km`}</Text>
      <Slider minimumValue={0} maximumValue={total} value={from} onValueChange={onFrom} step={10}
        minimumTrackTintColor={Colors.brand} maximumTrackTintColor={Colors.line} thumbTintColor={Colors.brand} accessibilityLabel={single ? 'スポットの位置' : '始点'} style={{ height: 36 }} />
      {!single && to !== undefined && onTo ? (
        <>
          <Text style={styles.label}>終点：スタートから {km(to)}km（区間の長さ {km(Math.max(0, to - from))}km）</Text>
          <Slider minimumValue={0} maximumValue={total} value={to} onValueChange={onTo} step={10}
            minimumTrackTintColor={Colors.brand} maximumTrackTintColor={Colors.line} thumbTintColor={Colors.brand} accessibilityLabel="終点" style={{ height: 36 }} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: H, borderRadius: 14, overflow: 'hidden', backgroundColor: '#0E1314' },
  label: { fontSize: FontSize.small, fontWeight: '700', color: Colors.textSub },
});
