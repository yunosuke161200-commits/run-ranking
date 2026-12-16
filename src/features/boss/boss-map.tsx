import { Camera, type CameraRef, Images, Map, Marker, type StyleSpecification } from '@maplibre/maplibre-react-native';
import { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import mapStyle from './map-style.json';
import { type BossMapHandle, type BossMapProps, Pin } from './map-pin';

export type { BossMapHandle, MapPin } from './map-pin';

/** 地図の下に出す断り書き（本物の地図なのでなし） */
export const MAP_NOTE: string | null = null;

/**
 * 明るいゲーム風の地図。OpenFreeMap（無料・登録不要。地図データは OpenStreetMap）の
 * liberty を塗り直したもの。作り方は scripts/map-style/README.md。
 */
const STYLE = mapStyle as unknown as StyleSpecification;

/** 地図に置く木と家の絵（公園・森の柄と、お店の場所に置く家） */
const MAP_IMAGES = {
  tree: require('@/assets/map/tree.png'),
  'house-red': require('@/assets/map/house-red.png'),
  'house-blue': require('@/assets/map/house-blue.png'),
  'house-yellow': require('@/assets/map/house-yellow.png'),
  'pat-forest': require('@/assets/map/pat-forest.png'),
  'pat-park': require('@/assets/map/pat-park.png'),
  'pat-houses': require('@/assets/map/pat-houses.png'),
};

/** 画面の下にカードが重なるので、地図の中心を少し上にずらす */
const PADDING = { top: 0, right: 0, bottom: 200, left: 0 };

/** 「地図の絵の拡大率」（0.42 がふだん）を、地図のズームレベルに読み替える */
const toZoom = (z: number) => Math.min(17, Math.max(8, 12 + Math.log2(z / 0.42)));

/**
 * ボスの地図（MapLibre）。ボスのピンと自分の位置を地図の上に置く。
 * Web版の試作は boss-map.web.tsx（仮の絵）を使う。
 */
export const BossMap = forwardRef<BossMapHandle, BossMapProps>(function BossMap({ pins, me, selected, onPinPress, home }, ref) {
  const camera = useRef<CameraRef>(null);
  const zoom = useRef(toZoom(home.zoom));

  useImperativeHandle(ref, () => ({
    centerOn: (p, z, animate = true) => {
      const nz = z == null ? zoom.current : toZoom(z);
      camera.current?.easeTo({ center: [p.lng, p.lat], zoom: nz, padding: PADDING, duration: animate ? 450 : 0 });
    },
    zoomBy: (f) => {
      camera.current?.zoomTo(Math.min(17, Math.max(8, zoom.current + Math.log2(f))), { duration: 200 });
    },
  }), []);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={STYLE}
      logo={false}
      compass={false}
      touchRotate={false}
      touchPitch={false}
      attributionPosition={{ top: 140, left: 8 }}
      onRegionDidChange={(e) => {
        zoom.current = e.nativeEvent.zoom;
      }}
      accessibilityLabel="ボスの地図">
      <Images images={MAP_IMAGES} />
      <Camera ref={camera} initialViewState={{ center: [home.lng, home.lat], zoom: toZoom(home.zoom), padding: PADDING }} />
      {me ? (
        <Marker id="me" lngLat={[me.lng, me.lat]} anchor="center">
          <View style={styles.me} accessibilityLabel="あなたの場所">
            <View style={styles.meHalo} />
            <View style={styles.meDot} />
            <Text style={styles.meLabel}>あなた</Text>
          </View>
        </Marker>
      ) : null}
      {pins.map((p) => (
        <Marker key={p.id} id={p.id} lngLat={[p.lng, p.lat]} anchor="bottom">
          <Pin pin={p} selected={selected === p.id} onPress={onPinPress} />
        </Marker>
      ))}
    </Map>
  );
});

const styles = StyleSheet.create({
  me: { width: 60, height: 60, alignItems: 'center' },
  meHalo: { position: 'absolute', width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(77,163,255,0.22)', top: 7 },
  meDot: { position: 'absolute', top: 21, width: 18, height: 18, borderRadius: 9, backgroundColor: '#4DA3FF', borderWidth: 3, borderColor: '#FFFFFF' },
  meLabel: { position: 'absolute', top: 44, fontSize: 11, color: '#FFFFFF', fontWeight: '800', textShadowColor: '#6B3E1E', textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
});
