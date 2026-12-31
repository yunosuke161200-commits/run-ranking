import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { type Href, router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { CircleBtn, Face, GIcon, g, Hp, plate } from '@/components/gui';
import { Chamfer, FRAME } from '@/components/rpg';
import { Colors, Fonts, headFont } from '@/constants/theme';
import { useUnreadCount } from '@/features/notifications/data';
import { loadProfile } from '@/features/profile/data';
import { checkLoginBonus, type LoginBonus, useInboxCount } from '@/features/rewards/data';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';

import { BossMap, type BossMapHandle, type MapPin } from './boss-map';
import { loadBossHub } from './data';
import { inMap } from './map-art';
import { BottomNav, Emblem, MapTool, MenuButton, NoticeCards, TopBand, navHeight, topHeight } from './home-hud';
import { BOSSES, type BossMaster, distanceM } from './master';
import { type BossWindow, bossWindow, fmtClock } from './schedule';

/** 見本の現在地（二子玉川あたり） */
const DEMO_ME = { lat: 35.6115, lng: 139.6266 };
const TOKYO = { lat: 35.675, lng: 139.71, zoom: 0.3 };
export const COACH_KEY = 'home-coach-seen';
type LocMode = 'free' | 'center' | 'heading';

const short = (b: BossMaster) => b.name.split('の').pop()!.slice(0, 4);
/** ピンの札：「1.2km ・ 残り1:23:45」（1時間を切ると「あと」） */
function tagOf(w: BossWindow, km: number | null) {
  const d = km == null ? '' : `${km.toFixed(1)}km ・ `;
  if (w.phase === 'lock') return `${d}出現まで ${fmtClock(w.msLeft)}`;
  if (w.phase === 'always') return `${d}いつでも`;
  return `${d}${w.phase === 'hurry' ? 'あと' : '残り'}${fmtClock(w.msLeft)}`;
}

/** 1秒ごとに今の時刻（この画面を見ている間だけ） */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      const t = setInterval(() => setNow(Date.now()), 1000);
      return () => clearInterval(t);
    }, []),
  );
  return now;
}

/**
 * ホーム（動作モックと同じ組み立て）。全画面の地図で、下のタブバーはなし。
 * 左上に自分とコイン、右上にイベント、右に受信箱・ミッション・みんなのラン、
 * 下にランキング・「走る」・チーム、左に現在地ボタン。ほかの画面はウィンドウで開く。
 */
export function BossHomeScreen() {
  const insets = useSafeAreaInsets();
  const { data, reload } = useAsync(loadBossHub, []);
  const prof = useAsync(() => loadProfile(null), []);
  const unread = useUnreadCount() + useInboxCount();
  const now = useNow();
  const map = useRef<BossMapHandle>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(supabase ? null : DEMO_ME);
  const [sel, setSel] = useState<string | null>(null);
  const [loc, setLoc] = useState<LocMode>('free');
  const [coach, setCoach] = useState(false);
  const [near, setNear] = useState(false);
  // ウィンドウを開いている間は、地図の上のボタンを隠す（モックと同じ）
  const focused = useIsFocused();

  // 挑戦やウィンドウから戻ってきたら読み直す
  useFocusEffect(
    useCallback(() => {
      reload();
      setSel(null);
    }, [reload]),
  );

  // すでに許可されていれば今の場所を読む（ここでは許可を求めない）
  useEffect(() => {
    if (!supabase) return;
    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) return;
      const pos = await Location.getLastKnownPositionAsync();
      if (pos) setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    })().catch(() => {});
  }, []);

  // ボタンの説明は最初の1回だけ（設定の「もう一度見る」で消されたら、戻ったときにまた出す）
  const [coachChecked, setCoachChecked] = useState(false);
  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem(COACH_KEY)
        .then((v) => !v && setCoach(true))
        .catch(() => {})
        .finally(() => setCoachChecked(true));
    }, []),
  );
  // ログインボーナス：その日はじめて開いたときに1回だけ出す（ボタンの説明が出ているときは、閉じてから）
  const [bonus, setBonus] = useState<LoginBonus | null>(null);
  useEffect(() => {
    checkLoginBonus()
      .then((b) => b.is_new && setBonus(b))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!bonus || !coachChecked || coach || !focused) return;
    setBonus(null);
    router.push({ pathname: '/bonus', params: { wd: String(bonus.weekday), count: String(bonus.count), days: bonus.days.join(',') } });
  }, [bonus, coachChecked, coach, focused]);

  const closeCoach = () => {
    setCoach(false);
    AsyncStorage.setItem(COACH_KEY, '1').catch(() => {});
  };

  const h = data?.home;
  const p = prof.data;

  const pins: (MapPin & { km: number | null; msLeft: number })[] = useMemo(
    () =>
      BOSSES.map((b) => {
        const w = bossWindow(b.id, now, !!b.intro);
        const km = me ? distanceM(me, b.center) / 1000 : null;
        return { id: b.id, lat: b.center.lat, lng: b.center.lng, color: b.color, short: short(b), tag: tagOf(w, km), phase: w.phase, label: b.name, km, msLeft: w.msLeft };
      }),
    [now, me],
  );

  const open = useCallback((id: string) => {
    const b = BOSSES.find((x) => x.id === id);
    // ボスが窓の上に大きく見えるように寄る（ボスの窓 試作14 と同じ考え）
    if (b) map.current?.centerOn({ lat: b.center.lat - 0.007, lng: b.center.lng }, 1);
    setSel(id);
    router.push({ pathname: '/boss/w/[id]', params: { id } });
  }, []);

  // 現在地ボタン：1回目＝現在地へ、2回目＝向いている方向が上、3回目＝北が上に戻す
  const locate = async () => {
    let here = me;
    if (!here) {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMe(here);
      } catch {
        return; // 場所が取れないときは何もしない
      }
    }
    if (!inMap(here)) return;
    if (loc === 'free') {
      setLoc('center');
      map.current?.centerOn(here, 0.6);
    } else if (loc === 'center') {
      const hd = await Location.getHeadingAsync().catch(() => null);
      setLoc('heading');
      map.current?.orient(here, hd ? (hd.trueHeading >= 0 ? hd.trueHeading : hd.magHeading) : 0, 45);
    } else {
      setLoc('center');
      map.current?.orient(here, 0, 0);
    }
  };

  const home = useMemo(() => (me && inMap(me) ? { lat: me.lat + 0.03, lng: me.lng + 0.028, zoom: 0.42 } : TOKYO), [me]);
  const go = (href: Href) => router.push(href);
  const active = h?.active;
  const activeB = active ? BOSSES.find((b) => b.id === active.boss_id) : null;

  const topH = topHeight(insets.top);
  const navH = navHeight(insets.bottom);
  const nearCount = pins.filter((x) => x.phase !== 'lock' && x.km != null && x.km <= 3).length;

  return (
    <View style={styles.root}>
      <BossMap
        ref={map}
        pins={pins}
        me={me && inMap(me) ? me : null}
        selected={sel}
        onPinPress={open}
        home={home}
        key={me ? 'me' : 'tokyo'}
        onUserMove={() => setLoc((m) => (m === 'free' ? m : 'free'))}
        attributionBottom={navH + 4}
      />

      <View style={[StyleSheet.absoluteFill, !focused && { opacity: 0 }]} pointerEvents={focused ? 'box-none' : 'none'}>
        {/* 上の帯：顔とレベル、名前と経験値、コイン */}
        <View style={styles.topWrap} pointerEvents="box-none">
          <TopBand insetTop={insets.top} name={p?.name ?? '　'} level={h?.level ?? null} coins={p?.points ?? 0} exp={supabase ? 0 : 0.62} onMe={() => go('/me')} />
        </View>

        {/* 左：お知らせの札（横にめくる） */}
        <NoticeCards
          style={[styles.notice, { top: topH + 8 }]}
          items={[
            { key: 'ev', title: 'イベント', sub: 'もうすぐはじまります', color: '#2F4A78', icon: 'boss', label: 'イベント（準備中）', onPress: () => go({ pathname: '/soon', params: { title: 'イベント', what: '期間限定のイベント' } }) },
            { key: 'rk', title: '今週のランキング', sub: 'なかまと距離をくらべる', color: '#7F2F23', icon: 'friends', label: '今週のランキング', onPress: () => go('/ranking') },
          ]}
        />

        {/* 右上：メニュー（ミッション・受信箱・ショップ） */}
        <MenuButton
          style={[styles.menu, { top: topH + 8 }]}
          items={[
            { key: 'mission', label: 'ミッション', icon: 'mission', onPress: () => go('/missions') },
            { key: 'mail', label: '受信箱', icon: 'mail', badge: unread, onPress: () => go('/inbox') },
            { key: 'shop', label: 'ショップ', icon: 'shop', onPress: () => go({ pathname: '/soon', params: { title: 'ショップ', what: 'ショップ' } }) },
          ]}
        />

        {/* 左下：天気と現在地 */}
        <View style={[styles.tools, { bottom: navH + 16 }]} pointerEvents="box-none">
          <MapTool icon="sun" label="天気" onPress={() => go({ pathname: '/soon', params: { title: '天気', what: '天気と朝のスキル' } })} />
          <MapTool
            icon="compass"
            on={loc !== 'free'}
            onPress={locate}
            label={loc === 'center' ? '向いている方向を上にする' : loc === 'heading' ? '北を上にする' : '現在地に戻る'}
          />
        </View>

        {/* 挑戦中の帯 */}
        {active && activeB ? (
          <View style={[plate, styles.banner, { bottom: navH + 70 }]} accessibilityRole="summary">
            <Face color={activeB.color} label={short(activeB)} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.text }} numberOfLines={1}>
                {active.boss_name ?? activeB.name}に挑戦中
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
                <Hp ratio={active.hp != null && active.damage != null ? Math.max(0, 1 - active.damage / Math.max(1, active.hp)) : 1} style={{ flex: 1 }} />
                <Text style={{ fontSize: 11, color: Colors.textSub }}>走り終わったら確認</Text>
              </View>
            </View>
            <CircleBtn dark size={48} onPress={() => go({ pathname: '/boss/challenge/[id]', params: { id: active.id } })} accessibilityLabel="挑戦のようすを見る">
              <GIcon.run size={20} color="#fff" />
            </CircleBtn>
          </View>
        ) : null}

        {/* 下の帯：なかま・工房・走る・チーム・近くのボス */}
        <View style={styles.navWrap} pointerEvents="box-none">
          <BottomNav
            insetBottom={insets.bottom}
            onRun={() => go('/run')}
            left={[
              { key: 'friends', label: 'なかま', icon: 'friends', onPress: () => go('/feed') },
              { key: 'anvil', label: '工房', icon: 'anvil', onPress: () => go('/gear') },
            ]}
            right={[
              { key: 'team', label: 'チーム', icon: 'team', onPress: () => go('/team') },
              { key: 'near', label: '近くのボス', icon: 'boss', badge: nearCount, wide: true, onPress: () => setNear(true) },
            ]}
          />
        </View>
      </View>

      {near ? <NearBosses pins={pins} onPick={(id) => { setNear(false); open(id); }} onClose={() => setNear(false)} bottom={navH + 52} /> : null}

      {coach ? <Coach top={topH} navH={navH} onClose={closeCoach} /> : null}
    </View>
  );
}

/** 近くのボスの一覧（出ているボスを近い順に）。押すとそのボスに寄って窓が出る */
function NearBosses({ pins, onPick, onClose, bottom }: { pins: (MapPin & { km: number | null; msLeft: number })[]; onPick: (id: string) => void; onClose: () => void; bottom: number }) {
  const list = pins
    .filter((p) => p.phase !== 'lock')
    .sort((a, b) => (a.km ?? 999) - (b.km ?? 999))
    .slice(0, 5);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,12,8,0.35)' }]} onPress={onClose} accessibilityLabel="とじる" />
      <Chamfer layers={FRAME} style={[styles.near, { bottom }]}>
        <View style={styles.nearHead}>
          <Text style={styles.nearTitle} accessibilityRole="header">近くのボス</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="とじる" hitSlop={8} style={styles.nearX}>
            <Emblem name="x" size={18} />
          </Pressable>
        </View>
        {list.length ? (
          list.map((b) => (
            <Pressable key={b.id} onPress={() => onPick(b.id)} accessibilityRole="button" accessibilityLabel={`${b.label}、${b.tag}`} style={({ pressed }) => [styles.nearRow, pressed && { opacity: 0.75 }]}>
              <Face color={b.color} label={b.short} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nearName} numberOfLines={1}>{b.label}</Text>
                <Text style={styles.nearSub} numberOfLines={1}>{b.phase === 'always' ? 'いつでも挑める' : `消滅まで ${fmtClock(b.msLeft)}`}</Text>
              </View>
              {b.km != null ? (
                <Text style={styles.nearKm}>
                  {b.km.toFixed(1)}
                  <Text style={{ fontSize: 12 }}> km</Text>
                </Text>
              ) : null}
            </Pressable>
          ))
        ) : (
          <Text style={[styles.nearSub, { textAlign: 'center', marginVertical: 20 }]}>いま出ているボスはいません</Text>
        )}
      </Chamfer>
    </View>
  );
}

/** 最初の1回だけ出るボタンの説明 */
function Coach({ top, navH, onClose }: { top: number; navH: number; onClose: () => void }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.coach]} accessibilityViewIsModal accessibilityLabel="ボタンの使い方">
      <View style={[styles.tip, { right: 78, top: top + 14 }]}>
        <Text style={styles.tipT}>メニュー</Text>
        <Text style={styles.tipS}>ミッション・受信箱・ショップ</Text>
      </View>
      <View style={[styles.tip, { left: 12, top: top - 60 }]}>
        <Text style={styles.tipT}>自分</Text>
        <Text style={styles.tipS}>顔を押すと、装備・ボス図鑑・設定</Text>
      </View>
      <View style={[styles.tip, { left: 64, bottom: navH + 20 }]}>
        <Text style={styles.tipT}>天気と現在地</Text>
        <Text style={styles.tipS}>現在地は押すたびに向きが変わる</Text>
      </View>
      <View style={styles.coachMid}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: '#fff' }}>ボタンの使い方</Text>
        <Text style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 4 }}>この説明は最初の1回だけ出ます</Text>
        <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => [g.btn, styles.coachOk, pressed && { opacity: 0.8 }]}>
          <Text style={g.btnText}>わかった</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F2F2F0' },
  topWrap: { position: 'absolute', left: 0, right: 0, top: 0 },
  navWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  notice: { position: 'absolute', left: 10 },
  menu: { position: 'absolute', right: 10 },
  tools: { position: 'absolute', left: 10, gap: 10 },
  banner: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingVertical: 10, paddingLeft: 12, paddingRight: 10 },
  near: { position: 'absolute', left: 10, right: 10, paddingTop: 18, paddingHorizontal: 18, paddingBottom: 16, gap: 6 },
  nearHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  nearTitle: { ...headFont, fontSize: 22, color: '#fff', textShadowColor: '#000', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  nearX: { position: 'absolute', right: 0, width: 36, height: 36, borderRadius: 5, borderWidth: 2, borderColor: '#241A15', backgroundColor: '#43372F', alignItems: 'center', justifyContent: 'center' },
  nearRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#4A3D34' },
  nearName: { ...headFont, fontSize: 16, color: '#FFF6E2' },
  nearSub: { fontSize: 12, fontWeight: '700', color: '#D9C7A6', marginTop: 2 },
  nearKm: { fontFamily: Fonts.num, fontSize: 20, color: '#FFF6E2' },
  coach: { backgroundColor: 'rgba(0,0,0,0.55)' },
  tip: { position: 'absolute', backgroundColor: '#fff', borderRadius: 10, paddingVertical: 6, paddingHorizontal: 11 },
  tipT: { fontSize: 12, fontWeight: '700', color: Colors.text },
  tipS: { fontSize: 10, color: '#555' },
  coachMid: { position: 'absolute', left: 24, right: 24, top: '38%', alignItems: 'center' },
  coachOk: { width: 180, marginTop: 14, backgroundColor: '#fff', borderColor: '#fff' },
});
