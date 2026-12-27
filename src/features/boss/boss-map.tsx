import { Camera, type CameraRef, Images, Map, Marker, type StyleSpecification } from '@maplibre/maplibre-react-native';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';

import mapStyle from './map-style-plain.json';
import { type BossMapHandle, type BossMapProps, Pin, bossScale } from './map-pin';

export type { BossMapHandle, MapPin } from './map-pin';

/** 地図の下に出す断り書き（本物の地図なのでなし） */
export const MAP_NOTE: string | null = null;

/**
 * 色塗りなしの標準の地図（ui-gui.md）。OpenFreeMap（無料・登録不要。地図データは OpenStreetMap）の
 * liberty から、3Dの建物を抜いたもの。動作モックの地図と同じ。
 */
const STYLE = mapStyle as unknown as StyleSpecification;

/** 前のゲーム風の地図で使っていた絵（今の地図では使わないが、残しておいても害はない） */
const MAP_IMAGES = {
  tree: require('@/assets/map/tree.png'),
  'house-red': require('@/assets/map/house-red.png'),
  'house-blue': require('@/assets/map/house-blue.png'),
  'house-yellow': require('@/assets/map/house-yellow.png'),
  'pat-forest': require('@/assets/map/pat-forest.png'),
  'pat-park': require('@/assets/map/pat-park.png'),
  'pat-houses': require('@/assets/map/pat-houses.png'),
};

/** 下に「走る」などのボタンがあるので、地図の中心を少し上にずらす */
const PADDING = { top: 0, right: 0, bottom: 120, left: 0 };

/** 「地図の絵の拡大率」（0.42 がふだん）を、地図のズームレベルに読み替える */
const toZoom = (z: number) => Math.min(17, Math.max(8, 12 + Math.log2(z / 0.42)));

/**
 * ボスの地図（MapLibre）。ボスのピンと自分の位置を地図の上に置く。
 * Web版の試作は boss-map.web.tsx（仮の絵）を使う。
 */
export const BossMap = forwardRef<BossMapHandle, BossMapProps>(function BossMap({ pins, me, selected, onPinPress, home, onUserMove, attributionBottom = 4 }, ref) {
  const camera = useRef<CameraRef>(null);
  const zoom = useRef(toZoom(home.zoom));
  /** ボスと主人公の見かけの倍率（ふだん＝1。bossScale のルール） */
  const [grow, setGrow] = useState(() => bossScale(home.zoom / 0.42));

  useImperativeHandle(ref, () => ({
    centerOn: (p, z, animate = true) => {
      const nz = z == null ? zoom.current : toZoom(z);
      camera.current?.easeTo({ center: [p.lng, p.lat], zoom: nz, padding: PADDING, duration: animate ? 450 : 0 });
    },
    zoomBy: (f) => {
      camera.current?.zoomTo(Math.min(17, Math.max(8, zoom.current + Math.log2(f))), { duration: 200 });
    },
    orient: (p, bearing, pitch) => {
      const opt = { bearing, ...(pitch == null ? {} : { pitch }), padding: PADDING, duration: 500 };
      if (p) camera.current?.easeTo({ ...opt, center: [p.lng, p.lat] });
      else camera.current?.easeTo(opt as Parameters<CameraRef['easeTo']>[0]);
    },
  }), []);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={STYLE}
      logo={false}
      compass={false}
      touchRotate
      touchPitch
      attributionPosition={{ bottom: attributionBottom, left: 8 }}
      onRegionWillChange={(e) => {
        if (e.nativeEvent.userInteraction) onUserMove?.();
      }}
      onRegionDidChange={(e) => {
        zoom.current = e.nativeEvent.zoom;
        const g = Math.round(bossScale(2 ** (e.nativeEvent.zoom - 12)) * 20) / 20;
        setGrow((old) => (old === g ? old : g));
      }}
      accessibilityLabel="ボスの地図">
      <Images images={MAP_IMAGES} />
      <Camera ref={camera} initialViewState={{ center: [home.lng, home.lat], zoom: toZoom(home.zoom), padding: PADDING }} />
      {me ? (
        <Marker id="me" lngLat={[me.lng, me.lat]} anchor="center">
          <View style={[styles.meDot, { transform: [{ scale: grow }] }]} accessibilityLabel="あなたの場所" />
        </Marker>
      ) : null}
      {pins.map((p) => (
        <Marker key={p.id} id={p.id} lngLat={[p.lng, p.lat]} anchor="bottom">
          <View style={{ transform: [{ scale: grow }], transformOrigin: 'bottom' }}>
            <Pin pin={p} selected={selected === p.id} onPress={onPinPress} />
          </View>
        </Marker>
      ))}
    </Map>
  );
});

const styles = StyleSheet.create({
  meDot: { width: 18, height: 18, borderRadius: 9, backgroundColor: Colors.me, borderWidth: 3, borderColor: '#FFFFFF' },
});
