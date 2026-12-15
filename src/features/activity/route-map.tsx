import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import { Colors } from '@/constants/theme';

import type { ActivityDetail, Geo } from './data';

const W = 358;
const H = 220;
const PAD = 24;

/** ルートを簡易地図として描く（地図の画像は使わない。自宅周辺は斜線で示す） */
export function RouteMap({ a, width = W }: { a: ActivityDetail; width?: number }) {
  const lines: number[][][] = !a.route ? [] : a.route.type === 'LineString' ? [a.route.coordinates] : a.route.coordinates;
  const pts = lines.flat();
  if (pts.length < 2) {
    return (
      <View style={[styles.box, { height: 120, alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={styles.none}>この記録にはルートがありません</Text>
      </View>
    );
  }
  const lat0 = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111_320; // 経度1度あたりのm
  const ky = 110_540;
  const xs = pts.map((p) => p[0] * kx);
  const ys = pts.map((p) => p[1] * ky);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min((width - PAD * 2) / Math.max(maxX - minX, 1), (H - PAD * 2) / Math.max(maxY - minY, 1));
  const ox = (width - (maxX - minX) * scale) / 2;
  const oy = (H - (maxY - minY) * scale) / 2;
  const proj = (p: number[]) => [ox + (p[0] * kx - minX) * scale, H - (oy + (p[1] * ky - minY) * scale)];
  const d = lines.map((l) => l.map((p, i) => `${i ? 'L' : 'M'}${proj(p).map((v) => v.toFixed(1)).join(' ')}`).join(' ')).join(' ');
  const start = proj(lines[0][0]);
  const last = lines[lines.length - 1];
  const end = proj(last[last.length - 1]);
  const maskR = a.is_me && a.home_mask_m ? a.home_mask_m * scale : 0;

  return (
    <View style={styles.box}>
      <Svg width={width} height={H} accessibilityLabel={a.is_me ? '走ったルート。斜線の円は他の人には見えません' : '走ったルート（スタートとゴールの周りは隠れています）'}>
        <Defs>
          <Pattern id="hatch" width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <Rect width={8} height={8} fill="#2A2A2A" />
            <Line x1={0} y1={0} x2={0} y2={8} stroke="#333333" strokeWidth={3} />
          </Pattern>
        </Defs>
        <Path d={`M0 ${H * 0.2} L${width} ${H * 0.27} M0 ${H * 0.9} L${width} ${H * 0.82} M${width * 0.22} 0 L${width * 0.28} ${H} M${width * 0.7} 0 L${width * 0.64} ${H}`} stroke="#2E2E2E" strokeWidth={6} />
        {maskR > 0 ? (
          <>
            <Circle cx={start[0]} cy={start[1]} r={maskR} fill="url(#hatch)" stroke={Colors.textFaint} strokeDasharray="4 4" />
            <Circle cx={end[0]} cy={end[1]} r={maskR} fill="url(#hatch)" stroke={Colors.textFaint} strokeDasharray="4 4" />
          </>
        ) : null}
        <Path d={d} stroke={Colors.brand} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={end[0]} cy={end[1]} r={7} fill={Colors.onHero} stroke={Colors.brand} strokeWidth={2} />
      </Svg>
      <View style={styles.badges}>
        {a.segments.slice(0, 1).map((s) => (
          <View key={s.name} style={styles.badge}>
            <View style={{ width: 14, height: 4, borderRadius: 2, backgroundColor: Colors.brand }} />
            <Text style={[styles.badgeText, { color: Colors.brand }]}>区間：{s.name}</Text>
          </View>
        ))}
        {a.checkpoints.slice(0, 1).map((c) => (
          <View key={c.name} style={styles.badge}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.onHero }} />
            <Text style={[styles.badgeText, { color: Colors.text }]}>スポット：{c.name}</Text>
          </View>
        ))}
      </View>
      {maskR > 0 ? (
        <Text style={styles.note}>
          斜線は自宅周辺 {a.home_mask_m! >= 1000 ? `${a.home_mask_m! / 1000}km` : `${a.home_mask_m}m`}（他の人には見えません）
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mini: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#242424' },
  box: { height: H, borderRadius: 16, overflow: 'hidden', backgroundColor: '#242424' },
  none: { fontSize: 13, color: Colors.textMuted },
  badges: { position: 'absolute', left: 12, top: 12, gap: 6, alignItems: 'flex-start' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(18,18,18,0.85)', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '600' },
  note: { position: 'absolute', left: 12, bottom: 10, fontSize: 11, fontWeight: '600', color: Colors.textSub, backgroundColor: 'rgba(18,18,18,0.85)', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, overflow: 'hidden' },
});

/** フィードのカード用の小さな地図。幅はカードに合わせて自動で決まる */
export function MiniRouteMap({ route, height = 140 }: { route: Geo; height?: number }) {
  const [width, setWidth] = useState(0);
  const lines: number[][][] = !route ? [] : route.type === 'LineString' ? [route.coordinates] : route.coordinates;
  const pts = lines.flat();
  if (pts.length < 2) return null;
  let d = '';
  let end = [0, 0];
  if (width > 0) {
    const pad = 18;
    const lat0 = pts.reduce((sum, p) => sum + p[1], 0) / pts.length;
    const kx = Math.cos((lat0 * Math.PI) / 180) * 111_320;
    const ky = 110_540;
    const xs = pts.map((p) => p[0] * kx);
    const ys = pts.map((p) => p[1] * ky);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const scale = Math.min((width - pad * 2) / Math.max(maxX - minX, 1), (height - pad * 2) / Math.max(maxY - minY, 1));
    const ox = (width - (maxX - minX) * scale) / 2;
    const oy = (height - (maxY - minY) * scale) / 2;
    const proj = (p: number[]) => [ox + (p[0] * kx - minX) * scale, height - (oy + (p[1] * ky - minY) * scale)];
    d = lines.map((l) => l.map((p, i) => `${i ? 'L' : 'M'}${proj(p).map((v) => v.toFixed(1)).join(' ')}`).join(' ')).join(' ');
    const last = lines[lines.length - 1];
    end = proj(last[last.length - 1]);
  }
  return (
    <View style={[styles.mini, { height }]} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} accessibilityLabel="走ったコース">
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Path d={`M0 ${height * 0.22} L${width} ${height * 0.3} M0 ${height * 0.86} L${width} ${height * 0.78} M${width * 0.24} 0 L${width * 0.3} ${height} M${width * 0.72} 0 L${width * 0.66} ${height}`} stroke="#2E2E2E" strokeWidth={5} />
          <Path d={d} stroke={Colors.brand} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={end[0]} cy={end[1]} r={5.5} fill={Colors.onHero} stroke={Colors.brand} strokeWidth={2} />
        </Svg>
      ) : null}
    </View>
  );
}

/** 色つきのカードの上に重ねる、白い線だけのコース（背景なし） */
export function RouteSketch({ route, width, height, pad = 14, stroke = '#FFFFFF', strokeWidth = 3 }: { route: Geo; width: number; height: number; pad?: number; stroke?: string; strokeWidth?: number }) {
  const lines: number[][][] = !route ? [] : route.type === 'LineString' ? [route.coordinates] : route.coordinates;
  const pts = lines.flat();
  if (pts.length < 2 || width <= 0) return null;
  const lat0 = pts.reduce((sum, p) => sum + p[1], 0) / pts.length;
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111_320;
  const ky = 110_540;
  const xs = pts.map((p) => p[0] * kx);
  const ys = pts.map((p) => p[1] * ky);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min((width - pad * 2) / Math.max(maxX - minX, 1), (height - pad * 2) / Math.max(maxY - minY, 1));
  const ox = (width - (maxX - minX) * scale) / 2;
  const oy = (height - (maxY - minY) * scale) / 2;
  const proj = (p: number[]) => [ox + (p[0] * kx - minX) * scale, height - (oy + (p[1] * ky - minY) * scale)];
  const d = lines.map((l) => l.map((p, i) => `${i ? 'L' : 'M'}${proj(p).map((v) => v.toFixed(1)).join(' ')}`).join(' ')).join(' ');
  const last = lines[lines.length - 1];
  const end = proj(last[last.length - 1]);
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={stroke} strokeWidth={strokeWidth} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={end[0]} cy={end[1]} r={strokeWidth + 1.5} fill={stroke} />
    </Svg>
  );
}

/** カードの地図の下地：うっすらとした道路 */
export function MapLines({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Path
        d={`M0 ${height * 0.25} L${width} ${height * 0.33} M0 ${height * 0.82} L${width} ${height * 0.74} M${width * 0.26} 0 L${width * 0.32} ${height} M${width * 0.7} 0 L${width * 0.64} ${height}`}
        stroke="rgba(0,0,0,0.10)"
        strokeWidth={4}
      />
    </Svg>
  );
}
