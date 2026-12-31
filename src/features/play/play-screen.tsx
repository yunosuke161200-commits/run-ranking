/**
 * 走っている間の画面（ボスの窓 試作22 で決定）。
 * 上：ボスの顔・名前・★・HP の黒と金の板。下：距離・時間・ペースの帯と、小さな一時停止ボタン。
 * 一時停止は窓を出さず、画面が暗く沈んで「一時停止」と 再開／終了（長押し）だけが出る。
 * 1kmごとの演出、コースから外れたとき・GPSが切れたときの札もここ。
 *
 * 距離はスマホのGPS計測（features/run/tracker）から読み、走った分がそのままボスへのダメージになる（damage.ts）。
 * ボスはまだ見本（ミズハム）だが、走り始めにサーバーへ挑戦を登録し、走り終わりに位置の点列を送って
 * ダメージと報酬をサーバーに決めてもらう（run-api.ts）。管理者の「動かずに試す」は確認用として別に記録し、報酬は出さない。
 * コース判定がないので、コースから外れた札は出さない。
 * 地図も3Dの地図ができるまでは試作の絵を敷いている。
 */
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chamfer, GoldButton, type Layer, Rpg } from '@/components/rpg';
import { clearSession, distanceM, isTracking, loadSession, startTracking, stopTracking } from '@/features/run/tracker';
import { useIsAppAdmin } from '@/lib/app-admin';
import { Fonts, headFont } from '@/constants/theme';
import { Emblem } from '@/features/boss/home-hud';

import { DefeatView } from './defeat-view';
import { damageFromMeters, remainingHp } from './damage';
import { type RunBoss, type RunResult, finishBossRun, runErrorText, startBossRun } from './run-api';

/** サーバーから届くまでの仮の表示（届いたらサーバーの値に置き換わる）。HPは「ふつう」の目安（10km分＝100） */
const PLACEHOLDER_BOSS: RunBoss = { id: 'mizuham', name: 'ミズハム', stars: 3, hp: 100 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** この秒数 位置が届かなければ「GPSをさがしています」を出す */
const GPS_LOST_SEC = 15;
/** 動かずに試すときの速さ（m/秒）。ボスのHP100なら約67秒で倒れる */
const SIM_M_PER_SEC = 150;

/** 黒と金の板（窓より角の切りが小さい） */
const PLATE: Layer[] = [
  { inset: 0, cut: 12, fill: '#000', dy: 4, opacity: 0.4 },
  { inset: 0, cut: 12, fill: Rpg.ink },
  { inset: 2.5, cut: 11, fill: { kind: 'linear', x1: 0.59, y1: 0, x2: 0.41, y2: 1, stops: [[0, '#FBE3A0'], [0.4, '#C08A2C'], [0.6, '#7F5616'], [1, '#E2B550']] } },
  { inset: 5, cut: 10, fill: Rpg.ink },
  { inset: 6.5, cut: 9, fill: { kind: 'radial', cx: 0.5, cy: 0, rx: 0.55, ry: 1, stops: [[0, '#4A3B31'], [0.75, '#231B17'], [1, '#231B17']] } },
];
const WARN: Layer[] = [
  { inset: 0, cut: 8, fill: '#2A0F09' },
  { inset: 2, cut: 7, fill: '#9E3B2C' },
];

const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');
const clock = (sec: number) => (sec >= 3600 ? `${Math.floor(sec / 3600)}:${pad((sec % 3600) / 60)}:${pad(sec % 60)}` : `${pad(sec / 60)}:${pad(sec % 60)}`);
const pace = (secPerKm: number) => `${Math.floor(secPerKm / 60)}'${pad(secPerKm % 60)}"`;

/** 主人公の走る絵（16コマを横に並べた絵を、1コマずつずらして見せる） */
function Hero({ size, paused }: { size: number; paused: boolean }) {
  const [f, setF] = useState(0);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setF((x) => (x + 1) % 16), 40);
    return () => clearInterval(t);
  }, [paused]);
  return (
    <View style={{ width: size, height: size, overflow: 'hidden' }} pointerEvents="none">
      <Image source={require('@/assets/images/rpg/hero-run.webp')} style={{ position: 'absolute', left: -f * size, top: 0, width: size * 16, height: size }} contentFit="fill" />
    </View>
  );
}

/** 終了ボタン：長押し（1.2秒）で終わる。押している間、明るい色が左から満ちる */
function HoldEnd({ onDone }: { onDone: () => void }) {
  const fill = useRef(new Animated.Value(0)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const [w, setW] = useState(0);
  const start = () => {
    anim.current = Animated.timing(fill, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: false });
    anim.current.start(({ finished }) => finished && onDone());
  };
  const stop = () => {
    anim.current?.stop();
    Animated.timing(fill, { toValue: 0, duration: 150, useNativeDriver: false }).start();
  };
  return (
    <Pressable onPressIn={start} onPressOut={stop} accessibilityRole="button" accessibilityLabel="終了（長押し）" accessibilityHint="1秒ほど押したままにすると終わります">
      <Chamfer layers={[{ inset: 0, cut: 4, fill: '#2A0F09' }, { inset: 2.5, cut: 3, fill: { kind: 'linear', x1: 0, y1: 0, x2: 0, y2: 1, stops: [[0, '#CF705C'], [0.14, '#B34B39'], [0.5, '#9E3B2C'], [0.85, '#842D20'], [1, '#64200F']] } }]} style={s.end}>
        <View style={[StyleSheet.absoluteFill, { margin: 2.5, overflow: 'hidden', borderRadius: 3 }]} onLayout={(e) => setW(e.nativeEvent.layout.width)} pointerEvents="none">
          <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: fill.interpolate({ inputRange: [0, 1], outputRange: [0, w] }), backgroundColor: 'rgba(224,122,95,0.85)' }} />
        </View>
        <Text style={s.endT}>
          終了 <Text style={s.endS}>長押し</Text>
        </Text>
      </Chamfer>
    </Pressable>
  );
}

/** 1kmごと：金色に光る縁、大きな「5KM」、この1kmのペース、紙ふぶき */
function KmFx({ km, lap }: { km: number; lap: number }) {
  const a = useRef(new Animated.Value(0)).current;
  const big = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([Animated.timing(a, { toValue: 1, duration: 150, useNativeDriver: true }), Animated.delay(2200), Animated.timing(a, { toValue: 0, duration: 500, useNativeDriver: true })]).start();
    Animated.spring(big, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
  }, [a, big]);
  const bits = useRef(Array.from({ length: 26 }, (_, i) => ({ x: (i * 37) % 100, d: 900 + ((i * 53) % 900), c: ['#FFDF8E', '#F06A5A', '#5FB6F0', '#7AD07A', '#fff'][i % 5], v: new Animated.Value(0) }))).current;
  useEffect(() => {
    bits.forEach((b) => Animated.timing(b.v, { toValue: 1, duration: b.d + 1200, easing: Easing.in(Easing.quad), useNativeDriver: true }).start());
  }, [bits]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: a }]} pointerEvents="none">
      <View style={s.glow} />
      <View style={[s.glow, { borderWidth: 26, borderColor: 'rgba(255,179,46,0.22)' }]} />
      {bits.map((b, i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: `${b.x}%`, top: 120, width: 8, height: 11, backgroundColor: b.c, transform: [{ translateY: b.v.interpolate({ inputRange: [0, 1], outputRange: [0, 620] }) }, { rotate: b.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(i % 2 ? 1 : -1) * 540}deg`] }) }] }} />
      ))}
      <Animated.Text style={[s.kmBig, { transform: [{ scale: big.interpolate({ inputRange: [0, 1], outputRange: [1.9, 1] }) }] }]}>
        {km}
        <Text style={{ fontSize: 58 }}>KM</Text>
      </Animated.Text>
      <View style={s.kmPill}>
        <Text style={s.kmPillT}>
          この1km <Text style={s.kmPillN}>{pace(lap)}</Text>
        </Text>
      </View>
    </Animated.View>
  );
}

export function PlayScreen() {
  const insets = useSafeAreaInsets();
  // ?legend=1 で虹の演出を必ず出す（見本の確認用）
  const { legend, sim: simParam } = useLocalSearchParams<{ legend?: string; sim?: string }>();
  // ?sim=1：動かずに試す確認用。計測は使わず、1秒に150m進んだことにする（本番の記録には何も残さない）
  const isAdmin = useIsAppAdmin();
  const sim = simParam === '1' && isAdmin;
  const [status, setStatus] = useState<'starting' | 'running' | 'error'>('starting');
  const [errText, setErrText] = useState('');
  const [meters, setMeters] = useState(0);
  const [sec, setSec] = useState(0);
  const [paused, setPaused] = useState(false);
  const [gpsLost, setGpsLost] = useState(false);
  const [fx, setFx] = useState<{ n: number; lap: number } | null>(null);
  const [done, setDone] = useState(false);
  const [boss, setBoss] = useState<RunBoss | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState<string | null>(null);
  const sent = useRef(false);
  const sessionId = useRef('');
  const startedAt = useRef(Date.now());
  const pausedMs = useRef(0);
  const pausedSince = useRef<number | null>(null);
  const meterRef = useRef(0);
  const lastKm = useRef(0);
  const lastKmSec = useRef(0);

  const BOSS = boss ?? PLACEHOLDER_BOSS;
  const damage = damageFromMeters(meters);
  const hp = remainingHp(BOSS.hp, damage);
  const km = meters / 1000;
  const lagHp = useRef(new Animated.Value(1)).current;

  // 挑戦をサーバーに登録して、計測を始める（前の走りが残っていて、サーバーでもまだ続いていれば続きから）
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const sess = sim ? null : await loadSession();
        const resume = sess && UUID.test(sess.challengeId) ? sess.challengeId : null;
        const run = await startBossRun({ test: sim, resume });
        if (!alive) return;
        sessionId.current = run.id;
        setBoss(run.boss);
        if (sim) {
          setStatus('running');
          return;
        }
        startedAt.current = sess && sess.challengeId === run.id ? sess.startedAt : Date.now();
        const r = await startTracking(run.id);
        if (!alive) return;
        if (r === 'ok') setStatus('running');
        else {
          setErrText(r === 'unsupported' ? 'この端末では計測できません。スマホのアプリで開いてください。' : '位置情報の許可が必要です。設定アプリで、WAKKA の位置情報を「使用中のみ」以上にしてください。');
          setStatus('error');
        }
      } catch (e) {
        if (!alive) return;
        setErrText(runErrorText(e));
        setStatus('error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [sim]);

  // 1秒ごとに、計測した点から距離と時間を読み直す（一時停止中は進めない）
  useEffect(() => {
    if (status !== 'running' || done) return;
    const t = setInterval(async () => {
      if (sim) {
        if (pausedSince.current) return;
        const m = meterRef.current + SIM_M_PER_SEC;
        meterRef.current = m;
        const elapsed = Math.round((Date.now() - startedAt.current - pausedMs.current) / 1000);
        setMeters(m);
        setSec(elapsed);
        const k = Math.floor(m / 1000);
        if (k > lastKm.current) {
          lastKm.current = k;
          setFx({ n: k, lap: Math.max(1, elapsed - lastKmSec.current) });
          lastKmSec.current = elapsed;
          setTimeout(() => setFx(null), 2900);
        }
        return;
      }
      const sess = await loadSession();
      if (!sess || sess.challengeId !== sessionId.current) return;
      const now = Date.now();
      const m = distanceM(sess.points);
      const elapsed = Math.max(0, Math.round((now - startedAt.current - pausedMs.current - (pausedSince.current ? now - pausedSince.current : 0)) / 1000));
      setMeters(m);
      setSec(elapsed);
      const last = sess.points[sess.points.length - 1];
      setGpsLost(!pausedSince.current && (!last || now - last.t > GPS_LOST_SEC * 1000));
      const k = Math.floor(m / 1000);
      if (k > lastKm.current) {
        lastKm.current = k;
        setFx({ n: k, lap: Math.max(1, elapsed - lastKmSec.current) });
        lastKmSec.current = elapsed;
        setTimeout(() => setFx(null), 2900);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [status, done, sim]);

  const setPause = async (p: boolean) => {
    if (p) {
      pausedSince.current = Date.now();
      setPaused(true);
      if (!sim) await stopTracking();
    } else {
      if (pausedSince.current) pausedMs.current += Date.now() - pausedSince.current;
      pausedSince.current = null;
      setPaused(false);
      if (!sim) await startTracking(sessionId.current);
    }
  };

  /** 結果をサーバーに送る。倒していれば報酬つきで返ってくる。送れなかったときは点列を残して、やり直せるようにする */
  const submit = async () => {
    if (sent.current || !sessionId.current) return;
    sent.current = true;
    setSending(true);
    setSendErr(null);
    try {
      if (!sim) await stopTracking();
      const sess = sim ? null : await loadSession();
      const res = await finishBossRun({
        id: sessionId.current,
        points: sess?.challengeId === sessionId.current ? sess.points : [],
        durationSec: sec,
        testDistanceM: sim ? meterRef.current : undefined,
      });
      if (!sim) await clearSession();
      setResult(res);
      if (res.status === 'defeated') setDone(true);
      else router.back();
    } catch {
      sent.current = false;
      setSendErr('結果を送れませんでした。通信を確かめて、もう一度お試しください。走った記録は端末に残っています。');
    } finally {
      setSending(false);
    }
  };

  const leave = () => router.back();

  // ボスのHPが0になったら止めて、倒した画面へ
  useEffect(() => {
    Animated.timing(lagHp, { toValue: hp / BOSS.hp, duration: 550, delay: 450, useNativeDriver: false }).start();
    if (hp <= 0 && !done && status === 'running') {
      const t = setTimeout(submit, 600);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hp, done, status, lagHp, sim]);

  const off = false; // コース判定はまだない（コースを走る を作るときに入れる）
  const gps = gpsLost;
  const avgPace = km > 0.05 ? Math.round(sec / km) : 0;

  if (done) return <DefeatView km={km} sec={sec} onNext={leave} result={result} forceLegend={legend === '1' && (sim || result?.test === true)} />;

  const top = insets.top + 8;
  return (
    <View style={s.root}>
      {/* 地図（3Dの地図ができるまでは試作の絵） */}
      <Image source={require('@/assets/images/rpg/play-bg.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={s.topShade} pointerEvents="none" />

      {/* ボスと主人公 */}
      <View style={s.boss} pointerEvents="none">
        <Image source={require('@/assets/images/rpg/boss-mizuham.webp')} style={s.bossImg} contentFit="contain" autoplay={!paused} />
        <Image source={require('@/assets/images/rpg/tower.png')} style={s.tower} contentFit="contain" />
      </View>
      <View style={s.hero} pointerEvents="none">
        <View style={s.heroShadow} />
        <Hero size={130} paused={paused} />
      </View>

      {fx ? <KmFx key={fx.n} km={fx.n} lap={fx.lap} /> : null}

      {/* 一時停止：画面が暗く沈む（下の帯は明るいまま） */}
      {paused ? <View style={[StyleSheet.absoluteFill, s.dim]} pointerEvents="none" /> : null}

      {/* 上：ボスの板 */}
      <Chamfer layers={PLATE} style={[s.hp, { top }, paused && { opacity: 0.45 }]} accessibilityLabel={`${BOSS.name} 残りHP ${Math.ceil(hp)}`}>
        <View style={s.face}>
          <Image source={require('@/assets/images/rpg/boss-mizuham.webp')} style={s.faceImg} contentFit="cover" autoplay={false} />
        </View>
        <View style={s.hpRow}>
          <Text style={s.hpName}>{BOSS.name}</Text>
          <View style={{ flexDirection: 'row' }}>
            {Array.from({ length: BOSS.stars }, (_, i) => (
              <Emblem key={i} name="star3" size={17} />
            ))}
          </View>
          <Text style={s.hpNum}>{Math.ceil(hp)}</Text>
        </View>
        <View style={s.bar}>
          <Animated.View style={[s.barLag, { width: lagHp.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
          <View style={[s.barFill, { width: `${(hp / BOSS.hp) * 100}%` }]}>
            <View style={s.barHi} />
          </View>
        </View>
      </Chamfer>

      {off && !paused ? (
        <Chamfer layers={WARN} style={[s.warn, { top: top + 82 }]}>
          <View style={s.warnIco}>
            <Text style={s.warnIcoT}>!</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.warnT}>コースから外れています</Text>
            <Text style={s.warnS}>点線の先へ戻ると攻撃が再開（あと 80m）</Text>
          </View>
        </Chamfer>
      ) : null}
      {gps && !paused ? (
        <Chamfer layers={PLATE} style={[s.warn, { top: top + 82, paddingLeft: 20 }]}>
          <Emblem name="gps" size={24} />
          <View style={{ flex: 1 }}>
            <Text style={s.warnT}>GPSの電波をさがしています</Text>
            <Text style={[s.warnS, { color: Rpg.sub }]}>見つかるまでの距離は、あとで足します</Text>
          </View>
        </Chamfer>
      ) : null}

      {status === 'error' ? (
        <View style={s.pause}>
          <Text style={[s.warnT, { textAlign: 'center', paddingHorizontal: 30, marginBottom: 20, ...shadow(4) }]}>{errText}</Text>
          <View style={{ width: 224 }}>
            <GoldButton label="もどる" onPress={() => router.back()} />
          </View>
        </View>
      ) : null}

      {sending || sendErr ? (
        <View style={[StyleSheet.absoluteFill, s.dim, s.pause, { top: 0, justifyContent: 'center' }]}>
          <Text style={[s.warnT, { textAlign: 'center', paddingHorizontal: 30, marginBottom: 20, ...shadow(4) }]}>{sendErr ?? '結果を送っています…'}</Text>
          {sendErr ? (
            <View style={{ width: 224, gap: 14 }}>
              <GoldButton label="もう一度送る" onPress={submit} />
              <GoldButton label="あとで（もどる）" onPress={leave} />
            </View>
          ) : null}
        </View>
      ) : null}

      {paused ? (
        <View style={s.pause}>
          <Text style={s.pauseT} accessibilityRole="header">一時停止</Text>
          <View style={{ width: 224, gap: 14, marginTop: 22 }}>
            <GoldButton label="▶ 再開" onPress={() => setPause(false)} />
            <HoldEnd onDone={submit} />
          </View>
        </View>
      ) : null}

      {/* 下：走りながら読む数字 */}
      <Chamfer layers={PLATE} style={[s.band, { bottom: Math.max(insets.bottom - 12, 10) }]}>
        <Text style={s.km} accessibilityLabel={`${km.toFixed(2)}キロ`}>
          {km.toFixed(2)}
          <Text style={s.kmUnit}> km</Text>
        </Text>
        <View style={s.tp}>
          <Text style={s.time}>{clock(sec)}</Text>
          <Text style={s.pace}>
            {avgPace > 0 ? pace(avgPace) : '--'}
            <Text style={s.paceUnit}> /km</Text>
          </Text>
        </View>
        {!paused ? (
          <Pressable onPress={() => setPause(true)} accessibilityRole="button" accessibilityLabel="一時停止" hitSlop={10} style={({ pressed }) => [s.pz, pressed && { opacity: 0.8 }]}>
            <View style={s.pzBar} />
            <View style={s.pzBar} />
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </Chamfer>

    </View>
  );
}

const shadow = (r: number) => ({ textShadowColor: Rpg.dark, textShadowOffset: { width: 0, height: 3 }, textShadowRadius: r });

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#94c456' },
  topShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 130, backgroundColor: 'rgba(26,18,12,0.35)' },
  boss: { position: 'absolute', left: '62%', top: '20%', width: 0, height: 0, alignItems: 'center' },
  bossImg: { position: 'absolute', top: 0, width: 240, height: 180, left: -120 },
  tower: { position: 'absolute', top: 150, width: 156, height: 156, left: -78 },
  hero: { position: 'absolute', left: '50%', top: '58%', marginLeft: -65 },
  heroShadow: { position: 'absolute', left: 39, bottom: -4, width: 52, height: 16, borderRadius: 26, backgroundColor: 'rgba(26,42,10,0.38)' },
  dim: { backgroundColor: 'rgba(30,30,30,0.62)' },

  hp: { position: 'absolute', left: 10, right: 10, height: 68, paddingTop: 11, paddingRight: 16, paddingLeft: 72 },
  face: { position: 'absolute', left: 8, top: 4, width: 60, height: 60, overflow: 'hidden', borderTopLeftRadius: 9, borderBottomLeftRadius: 9 },
  faceImg: { position: 'absolute', width: 112, height: 84, left: -26, top: 0 },
  hpRow: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 21 },
  hpName: { ...headFont, fontSize: 18, color: Rpg.text },
  hpNum: { marginLeft: 'auto', fontFamily: Fonts.num, fontSize: 19, color: Rpg.text },
  bar: { marginTop: 5, height: 17, borderWidth: 2, borderColor: '#0b0705', borderRadius: 3, backgroundColor: '#0b0705', overflow: 'hidden' },
  barLag: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#FFE9A8' },
  barFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#C9402C' },
  barHi: { height: '45%', backgroundColor: '#F0806A' },

  warn: { position: 'absolute', left: 10, right: 10, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9 },
  warnIco: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFE3D2', alignItems: 'center', justifyContent: 'center' },
  warnIcoT: { fontFamily: Fonts.num, fontSize: 16, color: '#9E3B2C' },
  warnT: { fontSize: 14, fontWeight: '700', color: '#fff' },
  warnS: { fontSize: 12, fontWeight: '700', color: '#FFE3D2', marginTop: 1 },

  pause: { position: 'absolute', left: 0, right: 0, top: '36%', alignItems: 'center' },
  pauseT: { ...headFont, fontSize: 46, color: '#fff', ...shadow(6) },
  end: { height: 52, alignItems: 'center', justifyContent: 'center' },
  endT: { ...headFont, fontSize: 20, color: '#FFF6E2', textShadowColor: '#2A0F09', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  endS: { fontSize: 13, fontWeight: '700', color: '#FFE3D2', fontFamily: undefined },

  glow: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderWidth: 10, borderColor: 'rgba(255,224,138,0.75)' },
  kmBig: { position: 'absolute', left: 0, right: 0, top: '23%', textAlign: 'center', fontFamily: Fonts.num, fontSize: 128, lineHeight: 140, color: '#FFDF8E', ...shadow(8) },
  kmPill: { position: 'absolute', alignSelf: 'center', top: '40%', backgroundColor: 'rgba(35,27,23,0.9)', borderRadius: 5, paddingVertical: 9, paddingHorizontal: 20 },
  kmPillT: { fontSize: 16, fontWeight: '700', color: Rpg.text },
  kmPillN: { fontFamily: Fonts.num, fontSize: 27, color: Rpg.text },

  band: { position: 'absolute', left: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, paddingLeft: 22, paddingRight: 16 },
  km: { fontFamily: Fonts.num, fontSize: 54, lineHeight: 58, color: '#fff', fontVariant: ['tabular-nums'] },
  kmUnit: { fontSize: 19, color: Rpg.sub },
  tp: { marginLeft: 'auto', alignItems: 'flex-end', gap: 7 },
  time: { fontFamily: Fonts.num, fontSize: 22, color: Rpg.text, fontVariant: ['tabular-nums'] },
  pace: { fontFamily: Fonts.num, fontSize: 22, color: Rpg.text },
  paceUnit: { fontSize: 13, color: Rpg.sub },
  pz: { width: 40, height: 40, borderRadius: 5, backgroundColor: 'rgba(18,13,10,0.5)', borderWidth: 1.5, borderColor: '#75604c', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  pzBar: { width: 5, height: 16, backgroundColor: Rpg.sub },

});
