import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { type Href, router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { CircleBtn, Coin, Face, GIcon, g, Hp, LocIcon, Num, plate } from '@/components/gui';
import { Colors } from '@/constants/theme';
import { useUnreadCount } from '@/features/notifications/data';
import { loadProfile } from '@/features/profile/data';
import { checkLoginBonus, type LoginBonus, useInboxCount } from '@/features/rewards/data';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';

import { BossMap, type BossMapHandle, type MapPin } from './boss-map';
import { loadBossHub } from './data';
import { inMap } from './map-art';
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

  const pins: MapPin[] = useMemo(
    () =>
      BOSSES.map((b) => {
        const w = bossWindow(b.id, now, !!b.intro);
        const km = me ? distanceM(me, b.center) / 1000 : null;
        return { id: b.id, lat: b.center.lat, lng: b.center.lng, color: b.color, short: short(b), tag: tagOf(w, km), phase: w.phase, label: b.name };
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

  const top = insets.top + 14;
  const bottom = Math.max(insets.bottom, 0) + 30;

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
      />

      <View style={[StyleSheet.absoluteFill, !focused && { opacity: 0 }]} pointerEvents={focused ? 'box-none' : 'none'}>
      {/* 左上：自分（ステータスへ）とコイン */}
      <View style={[styles.hud, { top }]} pointerEvents="box-none">
        <Pressable
          onPress={() => go('/me')}
          accessibilityRole="button"
          accessibilityLabel={`自分（ステータス） ${p?.name ?? ''} Lv${h?.level ?? ''}`}
          style={({ pressed }) => [plate, styles.mepill, pressed && { backgroundColor: Colors.pressed }]}>
          <Avatar name={p?.name ?? '？'} size={34} colorIndex={p?.avatar_color ?? 0} url={p?.avatar_url} ringWidth={0} />
          <View>
            <Text style={styles.meName} numberOfLines={1}>
              {p?.name ?? '　'}
            </Text>
            <Text style={styles.meLv}>
              Lv <Num style={{ fontSize: 15 }}>{h?.level ?? '–'}</Num>
            </Text>
          </View>
        </Pressable>
        <View style={[plate, styles.coin]} accessibilityRole="text" accessibilityLabel={`持っているコイン ${p?.points ?? 0}`}>
          <Coin size={15} />
          <Num style={{ fontSize: 15 }}>{(p?.points ?? 0).toLocaleString('ja-JP')}</Num>
        </View>
      </View>

      {/* 右上：イベントの看板 */}
      <Pressable
        onPress={() => go({ pathname: '/soon', params: { title: 'イベント', what: '期間限定のイベント' } })}
        accessibilityRole="button"
        accessibilityLabel="イベント（準備中）"
        style={({ pressed }) => [plate, styles.fest, { top }, pressed && { backgroundColor: Colors.pressed }]}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.text }}>イベント</Text>
        <Text style={{ fontSize: 10.5, color: Colors.textSub }}>準備中</Text>
      </Pressable>

      {/* 右：受信箱・ミッション・みんなのラン */}
      <View style={[styles.side, { top: top + 68 }]} pointerEvents="box-none">
        <CircleBtn label="受信箱" onPress={() => go('/inbox')} badge={unread || null} accessibilityLabel={unread ? `受信箱（${unread}件）` : '受信箱'}>
          <GIcon.box />
        </CircleBtn>
        <CircleBtn label="ミッション" onPress={() => go('/missions')}>
          <GIcon.mission />
        </CircleBtn>
        <CircleBtn label="みんなのラン" onPress={() => go('/feed')}>
          <GIcon.feed />
        </CircleBtn>
      </View>

      {/* 左：現在地 */}
      <View style={[styles.loc, { bottom: bottom + 232 }]} pointerEvents="box-none">
        <CircleBtn
          size={44}
          onPress={locate}
          style={loc !== 'free' ? styles.locOn : undefined}
          accessibilityLabel={loc === 'center' ? '向いている方向を上にする' : loc === 'heading' ? '北を上にする' : '現在地に戻る'}>
          <LocIcon mode={loc} />
        </CircleBtn>
      </View>

      {/* 挑戦中の帯 */}
      {active && activeB ? (
        <View style={[plate, styles.banner, { bottom: bottom + 122 }]} accessibilityRole="summary">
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

      {/* 下：ランキング・走る・チーム */}
      <View style={[styles.bot, { bottom }]} pointerEvents="box-none">
        <CircleBtn label="ランキング" onPress={() => go('/ranking')}>
          <GIcon.crown size={24} />
        </CircleBtn>
        <CircleBtn dark size={104} label="走る" onPress={() => go('/run')}>
          <GIcon.run size={30} color="#fff" />
        </CircleBtn>
        <CircleBtn label="チーム" onPress={() => go('/team')}>
          <GIcon.people size={24} />
        </CircleBtn>
      </View>

      </View>


      {coach ? <Coach top={top} bottom={bottom} onClose={closeCoach} /> : null}
    </View>
  );
}

/** 最初の1回だけ出るボタンの説明（動作モックと同じ） */
function Coach({ top, bottom, onClose }: { top: number; bottom: number; onClose: () => void }) {
  const side: [string, string][] = [
    ['受信箱', 'もらったアイテムとお知らせ'],
    ['ミッション', 'ログボと今日・今週の目標'],
    ['みんなのラン', 'チームとフレンドのランの記録'],
  ];
  return (
    <View style={[StyleSheet.absoluteFill, styles.coach]} accessibilityViewIsModal accessibilityLabel="ボタンの使い方">
      {side.map(([t, s], i) => (
        <View key={`h${t}`} style={[g.cb, styles.hole, { top: top + 68 + i * 72 }]}>
          {i === 0 ? <GIcon.box /> : i === 1 ? <GIcon.mission /> : <GIcon.feed />}
        </View>
      ))}
      <View style={[g.cb, styles.hole, { left: 12, right: undefined, width: 44, height: 44, bottom: bottom + 232 }]}>
        <LocIcon mode="free" />
      </View>
      {side.map(([t, s], i) => (
        <View key={t} style={[styles.tip, { right: 12 + 60 + 12, top: top + 68 + i * 72 + 10 }]}>
          <Text style={styles.tipT}>{t}</Text>
          <Text style={styles.tipS}>{s}</Text>
        </View>
      ))}
      <View style={[styles.tip, { left: 12, top: top + 58 }]}>
        <Text style={styles.tipT}>自分</Text>
        <Text style={styles.tipS}>装備・ボス図鑑・設定</Text>
      </View>
      <View style={[styles.tip, { left: 12, bottom: bottom + 232 + 52 }]}>
        <Text style={styles.tipT}>現在地</Text>
        <Text style={styles.tipS}>押すたびに向きが変わる</Text>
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
  hud: { position: 'absolute', left: 12, flexDirection: 'row', gap: 6, alignItems: 'center' },
  mepill: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 999, paddingLeft: 5, paddingRight: 14, maxWidth: 170 },
  meName: { fontSize: 11, fontWeight: '700', color: Colors.text },
  meLv: { fontSize: 10, color: Colors.textSub, lineHeight: 18 },
  coin: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 46, borderRadius: 999, paddingLeft: 12, paddingRight: 14 },
  fest: { position: 'absolute', right: 12, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  side: { position: 'absolute', right: 12, gap: 12, alignItems: 'center' },
  loc: { position: 'absolute', left: 12 },
  locOn: { borderRadius: 22, borderWidth: 1.5, borderColor: Colors.me },
  banner: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingVertical: 10, paddingLeft: 12, paddingRight: 10 },
  bot: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 22 },
  coach: { backgroundColor: 'rgba(0,0,0,0.55)' },
  hole: { position: 'absolute', right: 12, width: 60, height: 60, borderRadius: 30 },
  tip: { position: 'absolute', backgroundColor: '#fff', borderRadius: 10, paddingVertical: 6, paddingHorizontal: 11 },
  tipT: { fontSize: 12, fontWeight: '700', color: Colors.text },
  tipS: { fontSize: 10, color: '#555' },
  coachMid: { position: 'absolute', left: 24, right: 24, top: '38%', alignItems: 'center' },
  coachOk: { width: 180, marginTop: 14, backgroundColor: '#fff', borderColor: '#fff' },
});
