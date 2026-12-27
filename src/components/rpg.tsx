/**
 * RPG風の窓の部品（ボスの窓 試作14 の「D 黒と金」）。角を切った黒い窓に金の線、金の「挑む」ボタン。
 * 角を切った形は CSS の clip-path にあたるものがないので、react-native-svg の多角形で描く。
 */
import { type ReactNode, useId, useState } from 'react';
import { Pressable, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, RadialGradient, Stop, SvgXml } from 'react-native-svg';

import { headFont } from '@/constants/theme';

/* ---------- 色 ---------- */
export const Rpg = {
  ink: '#120D0A',
  text: '#FFF6E2',
  sub: '#D9C7A6',
  gold: '#E2B550',
  goldLight: '#F3D88E',
  tile: '#4A3D34',
  tileText: '#E6D6B8',
  dark: '#241710',
} as const;

/* ---------- 角を切った多角形 ---------- */
type Grad =
  | { kind: 'linear'; x1: number; y1: number; x2: number; y2: number; stops: Stop_[] }
  | { kind: 'radial'; cx: number; cy: number; rx: number; ry: number; stops: Stop_[] };
/** [位置, 色, 不透明度]。透明は色の #RRGGBBAA ではなく不透明度で書く（iPhone では #RRGGBBAA の透明が効かない） */
type Stop_ = [number, string] | [number, string, number];
export type Layer = { inset: number; cut: number; fill: string | Grad; dy?: number; opacity?: number };

const pts = (x: number, y: number, w: number, h: number, c: number) =>
  [
    [x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c],
    [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c],
  ].map((p) => p.join(',')).join(' ');

/** 重ねた多角形を、親の大きさいっぱいに描く（中身は children） */
export function Chamfer({ layers, style, children, pointerEvents, accessibilityLabel }: { layers: Layer[]; style?: StyleProp<ViewStyle>; children?: ReactNode; pointerEvents?: 'none' | 'auto' | 'box-none'; accessibilityLabel?: string }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  // Web ではグラデーションの id がページ全体で共有されるので、部品ごとに変える
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={style} pointerEvents={pointerEvents} accessibilityLabel={accessibilityLabel} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 ? (
        <Svg style={[StyleSheet.absoluteFill, { overflow: 'visible' }]} width={size.w} height={size.h} pointerEvents="none">
          <Defs>
            {layers.map((l, i) =>
              typeof l.fill === 'string' ? null : l.fill.kind === 'linear' ? (
                <LinearGradient key={i} id={`${uid}g${i}`} x1={l.fill.x1} y1={l.fill.y1} x2={l.fill.x2} y2={l.fill.y2}>
                  {l.fill.stops.map(([o, c, a]) => <Stop key={o} offset={o} stopColor={c} stopOpacity={a ?? 1} />)}
                </LinearGradient>
              ) : (
                <RadialGradient key={i} id={`${uid}g${i}`} cx={l.fill.cx} cy={l.fill.cy} rx={l.fill.rx} ry={l.fill.ry} fx={l.fill.cx} fy={l.fill.cy}>
                  {l.fill.stops.map(([o, c, a]) => <Stop key={o} offset={o} stopColor={c} stopOpacity={a ?? 1} />)}
                </RadialGradient>
              ),
            )}
          </Defs>
          {layers.map((l, i) => (
            <Polygon
              key={i}
              points={pts(l.inset, l.inset + (l.dy ?? 0), size.w - l.inset * 2, size.h - l.inset * 2, l.cut)}
              fill={typeof l.fill === 'string' ? l.fill : `url(#${uid}g${i})`}
              opacity={l.opacity ?? 1}
            />
          ))}
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

/** 金の線（明るい金→金→濃い金→金）。CSS の 170deg にあたる向き */
const GOLD: Grad = { kind: 'linear', x1: 0.59, y1: 0, x2: 0.41, y2: 1, stops: [[0, '#FBE3A0'], [0.4, '#C08A2C'], [0.6, '#7F5616'], [1, '#E2B550']] };

/** 窓の枠：黒・金・黒・こげ茶の面。下に影 */
export const FRAME: Layer[] = [
  { inset: 0, cut: 14, fill: '#000', dy: 5, opacity: 0.35 },
  { inset: 0, cut: 14, fill: Rpg.ink },
  { inset: 3, cut: 13, fill: GOLD },
  { inset: 6, cut: 12, fill: Rpg.ink },
  { inset: 8, cut: 11, fill: { kind: 'radial', cx: 0.5, cy: 0, rx: 0.55, ry: 0.8, stops: [[0, '#4A3B31'], [0.875, '#231B17'], [1, '#231B17']] } },
];

/** 難易度などの札（ふだん／選択中） */
export const TILE: Layer[] = [{ inset: 0, cut: 8, fill: Rpg.tile }];
export const TILE_ON: Layer[] = [{ inset: 0, cut: 8, fill: { kind: 'linear', x1: 0, y1: 0, x2: 0, y2: 1, stops: [[0, '#FBE3A0'], [0.6, '#DDAA3F'], [1, '#B47F24']] } }];

/** 素材の枠（銅・銀・金） */
export type Metal = 'copper' | 'silver' | 'gold' | 'rainbow';
const METAL: Record<Metal, [string, string, string, string]> = {
  copper: ['#F0B08A', '#B8683C', '#7A3A1C', '#C98058'],
  silver: ['#FFFFFF', '#A9B4C4', '#6C7788', '#C9D2DE'],
  gold: ['#FBE58C', '#D2A02C', '#8A5F10', '#EBC552'],
  rainbow: ['#ff5d5d', '#ffe95a', '#4fc4f5', '#f56fd0'],
};
export const metalLayers = (m: Metal): Layer[] => [
  { inset: 0, cut: 8, fill: { kind: 'linear', x1: 0, y1: 0, x2: 1, y2: 1, stops: [[0, METAL[m][0]], [0.45, METAL[m][1]], [0.7, METAL[m][2]], [1, METAL[m][3]]] } },
  { inset: 3, cut: 6, fill: { kind: 'radial', cx: 0.5, cy: 0.5, rx: 0.5, ry: 0.5, stops: [[0, '#4B382B'], [1, '#241A15']] } },
];

/* ---------- 金のボタン（挑む） ---------- */
const GO: Layer[] = [
  { inset: 0, cut: 4, fill: '#5A3807' },
  { inset: 2.5, cut: 3, fill: { kind: 'linear', x1: 0, y1: 0, x2: 0, y2: 1, stops: [[0, '#FFF0A8'], [0.14, '#FFD75E'], [0.48, '#EFB01E'], [0.8, '#D68E08'], [1, '#B06F08']] } },
];
const GO_DOWN: Layer[] = [
  { inset: 0, cut: 4, fill: '#5A3807' },
  { inset: 2.5, cut: 3, fill: { kind: 'linear', x1: 0, y1: 0, x2: 0, y2: 1, stops: [[0, '#D68E08'], [0.6, '#EFB01E'], [1, '#EFB01E']] } },
];
const GO_OFF: Layer[] = [
  { inset: 0, cut: 4, fill: Rpg.ink },
  { inset: 2.5, cut: 3, fill: '#3B3029' },
];

export function GoldButton({ label, onPress, disabled, small }: { label: string; onPress: () => void; disabled?: boolean; small?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}>
      {({ pressed }) => (
        <Chamfer layers={disabled ? GO_OFF : pressed ? GO_DOWN : GO} style={[st.go, pressed && !disabled && { transform: [{ translateY: 2 }] }]}>
          <Text style={[st.goText, small && { fontSize: 19 }, disabled && st.goOff]} numberOfLines={1} adjustsFontSizeToFit>
            {label}
          </Text>
        </Chamfer>
      )}
    </Pressable>
  );
}

/* ---------- 地図の上の四角いボタン（もどる・図鑑） ---------- */
export function MapIconButton({ icon, label, onPress, style }: { icon: ReactNode; label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [st.sq, pressed && { transform: [{ translateY: 1 }] }, style]}>
      <View style={st.sqIn} pointerEvents="none">
        {icon}
      </View>
    </Pressable>
  );
}

/* ---------- アイコン（金の紋章。試作の emb.js から書き出したもの） ---------- */
const XML = {
  back: '<svg viewBox="0 0 100 100"><path d="M64 16L30 50L64 84" fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  timer: '<svg viewBox="0 0 100 100"><path d="M16 56a34 34 0 1 0 68 0a34 34 0 1 0 -68 0Z" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 38V56L62 64M40 8H60M50 8V20" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chest:
    '<svg viewBox="-4 -4 108 108"><path fill="#D3A548" d="M10 48C10 26 22 14 36 14H64C78 14 90 26 90 48Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/><path fill="#D3A548" d="M10 48H90V86H10Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/><path fill="#F3D88E" d="M24 16H36V86H24ZM64 16H76V86H64Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/><path fill="#8E6424" d="M6 44H94V54H6Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/><path fill="#F3D88E" d="M44 38h12a4 4 0 0 1 4 4v16a4 4 0 0 1 -4 4h-12a4 4 0 0 1 -4 -4v-16a4 4 0 0 1 4 -4Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/><path fill="#3A2814" d="M46 49a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z"/></svg>',
  book:
    '<svg viewBox="-4 -4 108 108"><path fill="#8E6424" d="M6 24H94V88H6Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/><path fill="#F3D88E" d="M50 26C38 14 22 13 12 16V78C24 75 38 77 50 87Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/><path fill="#F3D88E" d="M50 26C62 14 78 13 88 16V78C76 75 62 77 50 87Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/><path fill="#D3A548" d="M31 33L34.5 41.1L43.4 42L36.7 47.9L38.6 56.5L31 52L23.4 56.5L25.3 47.9L18.6 42L27.5 41.1Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/><path fill="#D3A548" d="M60 38L78 34V40L60 44ZM60 52L78 48V54L60 58Z" stroke="#38261A" stroke-width="3.6" stroke-linejoin="round"/></svg>',
};
export function RpgIcon({ name, size = 20, color = Rpg.goldLight }: { name: keyof typeof XML; size?: number; color?: string }) {
  return <SvgXml xml={XML[name]} width={size} height={size} color={color} />;
}

const st = StyleSheet.create({
  go: { height: 62, alignItems: 'center', justifyContent: 'center', paddingBottom: 3 },
  goText: { ...headFont, fontSize: 29, color: '#fff', textShadowColor: '#7A4A08', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 1 },
  goOff: { color: '#A8977C', textShadowColor: 'transparent', fontSize: 19 },
  sq: { width: 44, height: 44, borderRadius: 5, borderWidth: 2.5, borderColor: '#241A15', backgroundColor: '#43372F', shadowColor: '#2a1a10', shadowOpacity: 0.4, shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  sqIn: { flex: 1, borderRadius: 3, borderWidth: 1.5, borderColor: '#D3A548', alignItems: 'center', justifyContent: 'center' },
});
