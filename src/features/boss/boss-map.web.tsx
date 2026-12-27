import { forwardRef, useImperativeHandle, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { MAP_H, MAP_W, MapArt, PLACES, px, py } from './map-art';
import { type BossMapHandle, type BossMapProps, Pin, bossScale } from './map-pin';

export type { BossMapHandle, MapPin } from './map-pin';

/** 地図の下に出す断り書き（Web版は仮の絵） */
export const MAP_NOTE: string | null = '地図は仮の絵です。アプリでは実際の地図になります';

const MIN_Z = 0.22;
const MAX_Z = 1.6;
/** 地図を寄せたときにボスの位置が来る高さ（画面の上からの割合）。下にカードが重なるので少し上 */
const FOCUS_Y = 0.4;

/** ふだんの拡大率（この大きさを基準 1 とする） */
const HOME_Z = 0.45;
const PIN_W = 168;
const PIN_H = 96;

/**
 * ボスの地図。ドラッグで動かし、ピンチやボタンで拡大する。ピンと主人公は地図に合わせてゆるく大きさが変わり（bossScale）、地名は同じ大きさに見える。
 * Web版（触れる試作）は仮の絵の上に置く。アプリは boss-map.tsx（MapLibre の本物の地図）。
 */
export const BossMap = forwardRef<BossMapHandle, BossMapProps>(function BossMap({ pins, me, selected, onPinPress, home, onUserMove }, ref) {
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
    // 仮の絵の地図は回せないので、場所だけ合わせる
    orient: (p) => {
      if (!p) return;
      tx.value = withTiming(size.w / 2 - px(p.lng) * z.value, { duration: 350 });
      ty.value = withTiming(size.h * FOCUS_Y - py(p.lat) * z.value, { duration: 350 });
    },
  }), [size, tx, ty, z]);

  const pan = usePanGesture({
    minDistance: 6,
    runOnJS: true,
    onBegin: () => onUserMove?.(),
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
            <Floating z={z} grow x={px(me.lng)} y={py(me.lat)} w={60} h={60} anchor="center">
              <View style={styles.meDot} />
            </Floating>
          ) : null}
          {pins.map((p) => (
            <Floating key={p.id} z={z} grow x={px(p.lng)} y={py(p.lat)} w={PIN_W} h={PIN_H} anchor="bottom" lift={selected === p.id}>
              <Pin pin={p} selected={selected === p.id} onPress={onPinPress} />
            </Floating>
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  );
});

/** 地図の上に置く、拡大しても同じ大きさに見えるもの */
function Floating({ z, x, y, w, h, anchor, lift, grow, children }: {
  z: SharedValue<number>; grow?: boolean; x: number; y: number; w: number; h: number; anchor: 'center' | 'bottom'; lift?: boolean; children: React.ReactNode;
}) {
  const s = useAnimatedStyle(() => ({ transform: [{ scale: (0.95 * (grow ? bossScale(z.value / HOME_Z) : 1)) / z.value }] }));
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

const styles = StyleSheet.create({
  box: { ...StyleSheet.absoluteFill, overflow: 'hidden', backgroundColor: '#F8F4F0' },
  world: { position: 'absolute', left: 0, top: 0, width: MAP_W, height: MAP_H, transformOrigin: 'left top' },
  floating: { position: 'absolute', alignItems: 'center', justifyContent: 'flex-end' },
  place: { fontSize: 12, color: '#666666', fontWeight: '600' },
  meHalo: { position: 'absolute', width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(77,163,255,0.22)', top: 7, left: 7 },
  meDot: { position: 'absolute', top: 21, left: 21, width: 18, height: 18, borderRadius: 9, backgroundColor: '#2F7EF6', borderWidth: 3, borderColor: '#FFFFFF' },
  meLabel: { position: 'absolute', top: 44, width: 60, textAlign: 'center', fontSize: 11, color: '#9CC9FF', fontWeight: '700' },});
