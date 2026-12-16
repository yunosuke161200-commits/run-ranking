import { forwardRef, memo, useImperativeHandle, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';

import { MAP_H, MAP_W, MapArt, PLACES, px, py } from './map-art';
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
  centerOn: (p: { lat: number; lng: number }, zoom?: number, animate?: boolean) => void;
  zoomBy: (f: number) => void;
};

const MIN_Z = 0.22;
const MAX_Z = 1.6;
/** 地図を寄せたときにボスの位置が来る高さ（画面の上からの割合）。下にカードが重なるので少し上 */
const FOCUS_Y = 0.4;

const PIN_W = 168;
const PIN_H = 96;

/**
 * ボスの地図。ドラッグで動かし、ピンチやボタンで拡大する。ピンと地名は拡大しても同じ大きさに見える。
 * 今は仮の絵の上に置く。本番の地図に替えるときは、この部品の中だけを差し替える。
 */
export const BossMap = forwardRef<BossMapHandle, {
  pins: MapPin[];
  me: { lat: number; lng: number } | null;
  selected: string | null;
  onPinPress: (id: string) => void;
  /** 最初に表示する場所と拡大率 */
  home: { lat: number; lng: number; zoom: number };
}>(function BossMap({ pins, me, selected, onPinPress, home }, ref) {
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const z = useSharedValue(0.45);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const zoomAt = (f: number, cx: number, cy: number) => {
    'worklet';
    const nz = Math.min(MAX_Z, Math.max(MIN_Z, z.value * f));
    const k = nz / z.value;
    tx.value = cx - (cx - tx.value) * k;
    ty.value = cy - (cy - ty.value) * k;
    z.value = nz;
  };

  useImperativeHandle(ref, () => ({
    centerOn: (p, zoom, animate = true) => {
      const nz = Math.min(MAX_Z, Math.max(MIN_Z, zoom ?? z.value));
      const nx = size.w / 2 - px(p.lng) * nz;
      const ny = size.h * FOCUS_Y - py(p.lat) * nz;
      const go = (v: SharedValue<number>, to: number) => (v.value = animate ? withTiming(to, { duration: 350 }) : to);
      go(z, nz);
      go(tx, nx);
      go(ty, ny);
    },
    zoomBy: (f) => {
      const nz = Math.min(MAX_Z, Math.max(MIN_Z, z.value * f));
      const k = nz / z.value;
      const cx = size.w / 2;
      const cy = size.h / 2;
      tx.value = withTiming(cx - (cx - tx.value) * k, { duration: 200 });
      ty.value = withTiming(cy - (cy - ty.value) * k, { duration: 200 });
      z.value = withTiming(nz, { duration: 200 });
    },
  }), [size, tx, ty, z]);

  const pan = usePanGesture({
    minDistance: 6,
    onUpdate: (e) => {
      'worklet';
      tx.value += e.changeX;
      ty.value += e.changeY;
    },
  });
  const pinch = usePinchGesture({
    onUpdate: (e) => {
      'worklet';
      zoomAt(e.scaleChange, e.focalX, e.focalY);
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch);

  const world = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: z.value }],
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (size.w === 0) {
      z.value = home.zoom;
      tx.value = w / 2 - px(home.lng) * home.zoom;
      ty.value = h * FOCUS_Y - py(home.lat) * home.zoom;
    }
    setSize({ w, h });
  };

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.box} onLayout={onLayout} accessibilityLabel="ボスの地図。ドラッグで動かせます">
        <Animated.View style={[styles.world, world]}>
          <MapArt spots={pins} />
          {PLACES.map(([t, la, lo]) => (
            <Floating key={t} z={z} x={px(lo)} y={py(la)} w={90} h={20} anchor="center">
              <Text style={styles.place}>{t}</Text>
            </Floating>
          ))}
          {me ? (
            <Floating z={z} x={px(me.lng)} y={py(me.lat)} w={60} h={60} anchor="center">
              <View style={styles.meHalo} />
              <View style={styles.meDot} />
              <Text style={styles.meLabel}>あなた</Text>
            </Floating>
          ) : null}
          {pins.map((p) => (
            <Floating key={p.id} z={z} x={px(p.lng)} y={py(p.lat)} w={PIN_W} h={PIN_H} anchor="bottom" lift={selected === p.id}>
              <Pin pin={p} selected={selected === p.id} onPress={onPinPress} />
            </Floating>
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  );
});

/** 地図の上に置く、拡大しても同じ大きさに見えるもの */
function Floating({ z, x, y, w, h, anchor, lift, children }: {
  z: SharedValue<number>; x: number; y: number; w: number; h: number; anchor: 'center' | 'bottom'; lift?: boolean; children: React.ReactNode;
}) {
  const s = useAnimatedStyle(() => ({ transform: [{ scale: 0.95 / z.value }] }));
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.floating,
        { left: x - w / 2, top: anchor === 'center' ? y - h / 2 : y - h, width: w, height: h, transformOrigin: anchor === 'center' ? 'center' : 'bottom', zIndex: lift ? 2 : 1 },
        s,
      ]}>
      {children}
    </Animated.View>
  );
}

const TAG: Record<MapPin['phase'], { bg: string; fg: string; border: string }> = {
  live: { bg: Colors.brand, fg: '#000', border: Colors.brand },
  always: { bg: Colors.brand, fg: '#000', border: Colors.brand },
  hurry: { bg: Colors.down, fg: '#fff', border: Colors.down },
  lock: { bg: 'rgba(18,18,18,0.92)', fg: Colors.textSub, border: Colors.line },
  done: { bg: Colors.gold, fg: '#000', border: Colors.gold },
};

const Pin = memo(function Pin({ pin, selected, onPress }: { pin: MapPin; selected: boolean; onPress: (id: string) => void }) {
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
  box: { ...StyleSheet.absoluteFill, overflow: 'hidden', backgroundColor: '#15191A' },
  world: { position: 'absolute', left: 0, top: 0, width: MAP_W, height: MAP_H, transformOrigin: 'left top' },
  floating: { position: 'absolute', alignItems: 'center', justifyContent: 'flex-end' },
  place: { fontSize: 12, color: '#7D8B88', fontWeight: '600' },
  meHalo: { position: 'absolute', width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(77,163,255,0.22)', top: 7, left: 7 },
  meDot: { position: 'absolute', top: 21, left: 21, width: 18, height: 18, borderRadius: 9, backgroundColor: '#4DA3FF', borderWidth: 3, borderColor: '#FFFFFF' },
  meLabel: { position: 'absolute', top: 44, width: 60, textAlign: 'center', fontSize: 11, color: '#9CC9FF', fontWeight: '700' },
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
