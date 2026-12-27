import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { Btn, Face, Hp, Num, Win } from '@/components/gui';
import { Colors } from '@/constants/theme';

type Mode = 'run' | 'off' | 'gps' | 'pause';
const MODES: { k: Mode; t: string }[] = [
  { k: 'run', t: 'ふつう' }, { k: 'off', t: 'コースを外れた' }, { k: 'gps', t: 'GPSが切れた' }, { k: 'pause', t: '一時停止' },
];
const HITS: [string, number][] = [['HIT', 22], ['FAST!', 0], ['HIT', 24], ['CRITICAL!', 31], ['HIT', 23], ['HIT', 22]];
const FULL = 1000;

/**
 * 討伐中の画面（試作 v3 の見本）。自分（青い点）が真ん中にいて、コースの真ん中のボスへ200mごとに光の玉を飛ばす。
 * 視点は「近く／俯瞰」の2つ（いまは簡易の2D）。外れる・GPS切れ・一時停止・1kmごとの演出は上のボタンで確認できる。
 * 外れている間・GPSが切れている間は攻撃が止まる。HITのたびにはバイブを鳴らさない。
 */
export function HuntScreen() {
  const [mode, setMode] = useState<Mode>('run');
  const [far, setFar] = useState(false);
  const [hp, setHp] = useState(612);
  const [km, setKm] = useState(4.82);
  const [hit, setHit] = useState<string | null>(null);
  const [kmFx, setKmFx] = useState<number | null>(null);
  const [sheet, setSheet] = useState(false);
  const i = useRef(0);

  useEffect(() => {
    if (mode !== 'run') return;
    const t = setInterval(() => {
      const [w, d] = HITS[i.current++ % HITS.length];
      setHit(d ? `${w} −${d}` : w);
      if (d) setHp((v) => (v - d <= 200 ? 612 : v - d));
      setKm((v) => +(v + 0.1).toFixed(2));
      setTimeout(() => setHit(null), 1300);
    }, 2200);
    return () => clearInterval(t);
  }, [mode]);

  const banner = mode === 'off' ? 'コースから外れています。点線の先まで戻ると、攻撃が再開します（あと 80m）' : mode === 'gps' ? 'GPSをさがしています' : null;
  const gray = mode === 'gps';

  return (
    <Win title="討伐中（試作）" scroll={false}>
      <View style={s.modes}>
        {MODES.map((m) => (
          <Pressable key={m.k} onPress={() => setMode(m.k)} style={[s.mb, mode === m.k && s.mbOn]} accessibilityRole="button">
            <Text style={{ fontSize: 12, fontWeight: '700', color: mode === m.k ? '#fff' : Colors.text }}>{m.t}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => { setKmFx(Math.floor(km) + 1); setTimeout(() => setKmFx(null), 2400); }} style={s.mb} accessibilityRole="button">
          <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.text }}>1kmごとの演出</Text>
        </Pressable>
      </View>

      <View style={[s.stage, gray && { opacity: 0.55 }]}>
        <View style={s.tag}>
          <Face color="#C98A2B" label="ハム" size={30} />
          <Text style={{ fontSize: 15, fontWeight: '700', color: Colors.text }}>ハムリン</Text>
          <Text style={{ fontSize: 12, color: '#A87B0C' }}>★★★</Text>
          <Text style={{ fontSize: 12, color: Colors.down, fontWeight: '800' }}>LAP 2</Text>
        </View>
        <Pressable onPress={() => setFar((v) => !v)} accessibilityRole="button" accessibilityLabel={far ? '視点：俯瞰（押すと近く）' : '視点：近く（押すと俯瞰）'} style={s.vbtn}>
          <Text style={{ fontSize: 10, fontWeight: '800', color: Colors.textSub }}>{far ? '俯瞰' : '近く'}</Text>
        </Pressable>

        <Svg width="100%" height="100%" viewBox="0 0 340 380" preserveAspectRatio="xMidYMid meet">
          <Path d="M60 190 C60 110 120 80 170 80 C230 80 285 110 285 185 C285 260 230 300 170 300 C110 300 60 270 60 190Z" fill="none" stroke="#E9A33D" strokeWidth={far ? 9 : 14} opacity={0.85} transform={far ? 'scale(1) ' : 'translate(-20 -30) scale(1.12)'} />
          <Ellipse cx={170} cy={far ? 190 : 150} rx={34} ry={12} fill="#9a9aa2" opacity={0.6} />
          <Circle cx={170} cy={far ? 300 : 340} r={9} fill={Colors.me} stroke="#fff" strokeWidth={3} />
        </Svg>
        <View style={[s.boss, { top: far ? 125 : 90 }]}>
          <View style={s.bhp}>
            <Hp ratio={hp / FULL} height={10} />
            <Text style={{ fontSize: 11, color: Colors.text, textAlign: 'center' }}>HP <Num style={{ fontSize: 12 }}>{hp}</Num> / 1,000</Text>
          </View>
          <Face color="#C98A2B" label="ハム" size={far ? 56 : 76} />
        </View>
        {hit ? <Text style={[s.hit, hit.startsWith('CRIT') && { color: '#C98A00' }]}>{hit}</Text> : null}
        {banner ? <View style={[s.ban, mode === 'off' && { backgroundColor: '#7F2F23' }]}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{banner}</Text></View> : null}
        {mode === 'pause' ? (
          <View style={s.pause}>
            <Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>一時停止</Text>
            <Btn pri label="再開" onPress={() => setMode('run')} style={{ minWidth: 160, marginTop: 14 }} />
            <Text style={{ color: '#fff', fontSize: 11, marginTop: 8, opacity: 0.8 }}>終了は長押し</Text>
          </View>
        ) : null}
        {kmFx ? (
          <View style={s.kmfx} pointerEvents="none">
            <Text style={s.kmT}>{kmFx}KM</Text>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800', backgroundColor: 'rgba(30,20,14,.7)', paddingHorizontal: 12, borderRadius: 10 }}>この1km 5'32"</Text>
          </View>
        ) : null}
      </View>

      <Pressable onPress={() => setSheet((v) => !v)} style={s.pill} accessibilityRole="button" accessibilityLabel="くわしい数字を開く">
        <Num style={{ fontSize: 34 }}>{km.toFixed(2)}<Text style={{ fontSize: 14 }}> km</Text></Num>
        <View style={{ alignItems: 'flex-end' }}>
          <Num style={{ fontSize: 14, color: Colors.textSub }}>28:14</Num>
          <Num style={{ fontSize: 14, color: Colors.textSub }}>5'51"/km</Num>
        </View>
      </Pressable>
      {sheet ? (
        <View style={s.sheet}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={s.cell}><Text style={s.cl}>この1km</Text><Num style={{ fontSize: 20 }}>5'32"</Num></View>
            <View style={s.cell}><Text style={s.cl}>与えたダメージ</Text><Num style={{ fontSize: 20 }}>388</Num></View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <Btn label="一時停止" onPress={() => setMode('pause')} style={{ flex: 1 }} />
            <Btn danger label="終了（長押し）" onPress={() => {}} style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}
      <Text style={s.note}>見本の画面です。ロック画面・ほかのアプリの上でも、100mごとにHPが更新されます（iPhoneは黒い部分の左にボスの顔・右にHP、Androidは進み具合のバー）。</Text>
    </Win>
  );
}

const s = StyleSheet.create({
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  mb: { borderWidth: 1.5, borderColor: Colors.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: Colors.card },
  mbOn: { backgroundColor: Colors.text, borderColor: Colors.text },
  stage: { flex: 1, borderRadius: 18, backgroundColor: '#E9F1DF', overflow: 'hidden', minHeight: 300 },
  tag: { position: 'absolute', left: 10, top: 10, zIndex: 3, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.card, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 14, paddingVertical: 3, paddingHorizontal: 8 },
  vbtn: { position: 'absolute', right: 10, top: 10, zIndex: 3, width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.card, borderWidth: 1.5, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  boss: { position: 'absolute', alignSelf: 'center', alignItems: 'center', left: 0, right: 0 },
  bhp: { width: 130, marginBottom: 4 },
  hit: { position: 'absolute', alignSelf: 'center', top: '48%', fontSize: 28, fontWeight: '900', color: '#fff', textShadowColor: '#3E2C20', textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 } },
  ban: { position: 'absolute', left: 10, right: 10, top: 62, backgroundColor: Colors.text, borderRadius: 14, padding: 10, zIndex: 4 },
  pause: { ...StyleSheet.absoluteFill as object, backgroundColor: 'rgba(30,20,14,.62)', alignItems: 'center', justifyContent: 'center', zIndex: 6 },
  kmfx: { ...StyleSheet.absoluteFill as object, alignItems: 'center', justifyContent: 'center', zIndex: 5, backgroundColor: 'rgba(255,210,90,.18)' },
  kmT: { fontSize: 72, fontWeight: '900', color: '#FFE08A', textShadowColor: '#3E2C20', textShadowRadius: 4, textShadowOffset: { width: 0, height: 3 } },
  pill: { marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.card, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 40, paddingHorizontal: 22, paddingVertical: 10 },
  sheet: { marginTop: 8, backgroundColor: Colors.card, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 18, padding: 12 },
  cell: { flex: 1, backgroundColor: '#F0F0EE', borderRadius: 12, padding: 8 },
  cl: { fontSize: 11, color: Colors.textSub },
  note: { fontSize: 10, color: Colors.textSub, marginTop: 8, lineHeight: 15 },
});
