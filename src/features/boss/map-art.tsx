/**
 * 仮の地図の絵（都内を暗い色で簡単に描いたもの）。本番の地図に差し替えるまでのつなぎ。
 * 緯度経度 → 絵の上の点（px）への変換もここに置く。
 */
import { memo } from 'react';
import Svg, { Ellipse, G, Path, Polygon, Polyline, Rect } from 'react-native-svg';

const K = 9000;
const LNG0 = 139.56;
const LAT0 = 35.81;
export const px = (lng: number) => (lng - LNG0) * K;
export const py = (lat: number) => (LAT0 - lat) * K * 1.23;
export const MAP_W = px(139.92);
export const MAP_H = py(35.55);
/** 地図の範囲に入っているか */
export const inMap = (p: { lat: number; lng: number }) => p.lat > 35.55 && p.lat < 35.81 && p.lng > 139.56 && p.lng < 139.92;

type LL = [number, number];
const P = ([la, lo]: LL) => `${px(lo).toFixed(0)},${py(la).toFixed(0)}`;
const line = (pts: LL[]) => pts.map(P).join(' ');
const ring = (cla: number, clo: number, rla: number, rlo: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i): LL => {
    const a = (i / n) * Math.PI * 2;
    return [cla + Math.sin(a) * rla, clo + Math.cos(a) * rlo];
  });

const BAY = line([[35.665, 139.92], [35.64, 139.84], [35.655, 139.8], [35.645, 139.775], [35.62, 139.77], [35.6, 139.75], [35.575, 139.745], [35.55, 139.74], [35.55, 139.92]]);
const RIVERS: [string, number][] = [
  [line([[35.81, 139.79], [35.76, 139.805], [35.73, 139.8], [35.7, 139.795], [35.68, 139.79], [35.655, 139.78]]), 10],
  [line([[35.81, 139.73], [35.78, 139.78], [35.75, 139.83], [35.71, 139.845], [35.66, 139.85]]), 16],
  [line([[35.65, 139.56], [35.625, 139.6], [35.607, 139.63], [35.59, 139.66], [35.575, 139.69], [35.555, 139.73]]), 18],
  [line([[35.81, 139.88], [35.76, 139.885], [35.7, 139.895], [35.66, 139.89]]), 12],
];
const RAILS = [
  [[35.6895, 139.7005], [35.7, 139.64], [35.705, 139.56]],
  [[35.658, 139.7016], [35.64, 139.67], [35.6115, 139.6266], [35.6, 139.57]],
  [[35.658, 139.7016], [35.62, 139.69], [35.6076, 139.6688], [35.57, 139.68]],
  [[35.7295, 139.7109], [35.74, 139.65], [35.77, 139.6]],
  [[35.6812, 139.7671], [35.71, 139.8], [35.75, 139.86]],
].map((r) => line(r as LL[]));
const RADIALS = [[35.62, 139.6], [35.76, 139.62], [35.8, 139.75], [35.73, 139.9], [35.6, 139.7], [35.68, 139.56]].map((e) => line([[35.685, 139.752], e as LL]));
const ROADS = [line(ring(35.675, 139.73, 0.095, 0.105, 64)), line(ring(35.678, 139.735, 0.07, 0.075, 64))];
const LOOP = line(ring(35.688, 139.735, 0.043, 0.037, 48));
const GRID: string[] = [];
for (let la = 35.56; la < 35.81; la += 0.012) GRID.push(`M0,${py(la).toFixed(0)}H${MAP_W.toFixed(0)}`);
for (let lo = 139.56; lo < 139.92; lo += 0.014) GRID.push(`M${px(lo).toFixed(0)},0V${MAP_H.toFixed(0)}`);
const PARKS: [number, number, number, number][] = [
  [35.6655, 139.7303, 40, 26], [35.6496, 139.7369, 18, 14], [35.7148, 139.7734, 46, 30], [35.7286, 139.719, 20, 16], [35.6585, 139.7454, 16, 12],
  [35.646, 139.699, 22, 16], [35.663, 139.65, 24, 18], [35.69, 139.64, 30, 20], [35.738, 139.6, 40, 28], [35.608, 139.645, 26, 18],
  [35.628, 139.7, 18, 14], [35.688, 139.805, 22, 16], [35.77, 139.74, 30, 20], [35.699, 139.687, 20, 14],
];

/** 地名（絵の上に小さく出す） */
export const PLACES: [string, number, number][] = [
  ['渋谷', 35.658, 139.7016], ['新宿', 35.6896, 139.7006], ['池袋', 35.7295, 139.7109], ['東京', 35.6812, 139.7671], ['品川', 35.6285, 139.7387],
  ['上野', 35.7138, 139.7773], ['自由が丘', 35.6076, 139.6688], ['練馬', 35.7356, 139.6517], ['東京湾', 35.6, 139.83], ['三軒茶屋', 35.6436, 139.671],
  ['中目黒', 35.644, 139.699], ['下北沢', 35.6616, 139.6668], ['吉祥寺', 35.703, 139.58], ['中野', 35.706, 139.6658], ['錦糸町', 35.6969, 139.814],
  ['北千住', 35.7497, 139.8049], ['豊洲', 35.655, 139.796], ['大井町', 35.607, 139.735], ['多摩川', 35.592, 139.655],
];

export const MapArt = memo(function MapArt({ spots }: { spots: { lat: number; lng: number }[] }) {
  return (
    <Svg width={MAP_W} height={MAP_H} viewBox={`0 0 ${MAP_W} ${MAP_H}`} pointerEvents="none">
      <Rect width={MAP_W} height={MAP_H} fill="#F8F4F0" />
      <Path d={GRID.join('')} stroke="#EFEAE4" strokeWidth={1} />
      {PARKS.map(([la, lo, rx, ry], i) => (
        <Ellipse key={`p${i}`} cx={px(lo)} cy={py(la)} rx={rx} ry={ry} fill="#D8E8C8" />
      ))}
      {spots.map((s, i) => (
        <Ellipse key={`s${i}`} cx={px(s.lng)} cy={py(s.lat)} rx={40} ry={24} fill="#D8E8C8" />
      ))}
      <Polygon points={BAY} fill="#A9D3EE" />
      <G fill="none" stroke="#A9D3EE" strokeLinecap="round" strokeLinejoin="round">
        {RIVERS.map(([pts, w], i) => (
          <Polyline key={i} points={pts} strokeWidth={w} />
        ))}
      </G>
      <G fill="none" stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round">
        {RADIALS.map((pts, i) => (
          <Polyline key={i} points={pts} />
        ))}
      </G>
      <G fill="none" stroke="#FCE9A8" strokeWidth={7}>
        {ROADS.map((pts, i) => (
          <Polyline key={i} points={pts} />
        ))}
      </G>
      <G fill="none" stroke="#B8B8B8" strokeWidth={3} strokeDasharray="14 6">
        {RAILS.map((pts, i) => (
          <Polyline key={i} points={pts} />
        ))}
      </G>
      <Polyline points={LOOP} fill="none" stroke="#C9DDB4" strokeWidth={5} strokeDasharray="12 8" />
    </Svg>
  );
});
