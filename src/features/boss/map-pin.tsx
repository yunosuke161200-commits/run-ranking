import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Line } from '@/constants/theme';

import type { BossPhase } from './schedule';

/**
 * ボスと主人公の大きさのルール（2026-12-27 決定）。
 * 地図を寄せると大きく、引くと小さくなるが、変化はゆるく（地図の拡大率の平方根）、上限 約2倍・下限 約0.6倍で止める。
 * rel＝ふだんの拡大率を 1 としたときの、地図の拡大率。返り値＝ふだんを 1 としたボスの見かけの大きさ。
 */
export const BOSS_SCALE_MIN = 0.6;
export const BOSS_SCALE_MAX = 2;
export const bossScale = (rel: number) => Math.min(BOSS_SCALE_MAX, Math.max(BOSS_SCALE_MIN, Math.sqrt(rel)));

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
  /** zoom は「地図の絵の拡大率」（0.22〜1.6）。本物の地図ではズームレベルに読み替える */
  centerOn: (p: { lat: number; lng: number }, zoom?: number, animate?: boolean) => void;
  zoomBy: (f: number) => void;
  /** 地図の向きと傾き。bearing＝上に来る方角（0で北が上）、pitch＝傾き（0で真上から） */
  orient: (p: { lat: number; lng: number } | null, bearing: number, pitch?: number) => void;
};

export type BossMapProps = {
  pins: MapPin[];
  me: { lat: number; lng: number } | null;
  selected: string | null;
  onPinPress: (id: string) => void;
  /** 最初に表示する場所と拡大率 */
  home: { lat: number; lng: number; zoom: number };
  /** 指で地図を動かしはじめたとき（現在地ボタンを「ふつう」に戻す） */
  onUserMove?: () => void;
  /** 地図の出典を、下の帯に隠れない高さに出す（画面の下からの距離） */
  attributionBottom?: number;
};

/**
 * 地図のピン（動作モックと同じ）。上にボス（絵はあとで3Dに差し替え）、下に白い札で「距離 ・ 残り時間」。
 * もうすぐ帰るボスは札を赤い線に、まだ出ていないボスは薄く小さく。
 */
export const Pin = memo(function Pin({ pin, selected, onPress }: { pin: MapPin; selected: boolean; onPress: (id: string) => void }) {
  const lock = pin.phase === 'lock';
  const hurry = pin.phase === 'hurry';
  return (
    <Pressable onPress={() => onPress(pin.id)} accessibilityRole="button" accessibilityLabel={`${pin.label}、${pin.tag}`} style={[styles.pin, lock && styles.soon]} hitSlop={4}>
      <View style={[styles.tok, selected && styles.tokSel]}>
        <View style={[styles.body, { backgroundColor: pin.color }]}>
          <Text style={styles.tokText} numberOfLines={2}>
            {pin.short}
          </Text>
        </View>
        {pin.phase === 'done' ? <Text style={styles.star}>★</Text> : null}
      </View>
      <View style={[styles.tag, hurry && { borderColor: Colors.down }, selected && { borderColor: Colors.text }]}>
        <Text style={[styles.tagText, hurry && { color: Colors.down, fontWeight: '600' }]} numberOfLines={1}>
          {pin.tag}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  pin: { alignItems: 'center', gap: 4, padding: 4 },
  soon: { opacity: 0.6, transform: [{ scale: 0.9 }] },
  tok: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDEDED', borderWidth: Line, borderColor: Colors.line },
  tokSel: { borderColor: Colors.text, borderWidth: 2.5 },
  body: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  tokText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', textAlign: 'center', lineHeight: 13 },
  star: { position: 'absolute', right: -4, top: -4, fontSize: 16, color: Colors.text },
  tag: { backgroundColor: '#fff', borderRadius: 8, borderWidth: Line, borderColor: Colors.line, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { fontSize: 11.5, color: Colors.text, fontFamily: Fonts.numMedium, fontVariant: ['tabular-nums'] },
});
