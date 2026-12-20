import * as Location from 'expo-location';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Btn, Cap, Face, GIcon, Hp, Num, Tile, Win, plate } from '@/components/gui';
import { Colors, Line } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';

import { challengeErrorText, loadBossDetail, startChallenge } from './data';
import { BASE_DAMAGE_PER_KM, ON_COURSE_BONUS, type Strength, STRENGTH_LABEL, damagePerKm, itemBonus, starOdds } from './engine';
import { bossById, distanceM } from './master';
import { bossWindow, fmtClock } from './schedule';

type View_ = 'top' | 'solo' | 'team';
const STRENGTHS: Strength[] = ['yururi', 'futsuu', 'honki'];
const STARS: Record<Strength, [number, number]> = { yururi: [1, 3], futsuu: [2, 4], honki: [3, 5] };
const pct = (v: number) => `${Math.round(v * 100)}%`;
/** 見本の現在地（ホームと同じ） */
const DEMO_ME = { lat: 35.6115, lng: 139.6266 };

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** ★の列（持っている数を黒、残りを薄く） */
function Stars({ n, max = 5, size = 12, color = Colors.text }: { n: number; max?: number; size?: number; color?: string }) {
  return (
    <Text style={{ fontSize: size, letterSpacing: 2, color }}>
      {'★'.repeat(n)}
      <Text style={{ color: Colors.line }}>{'★'.repeat(max - n)}</Text>
    </Text>
  );
}

/**
 * ボスのウィンドウ（動作モックと同じ）。上に絵・名前・残り時間・HP・コース、下に今日の残り挑戦回数と
 * ソロ／マルチ／チーム。ソロは強さを3つから選ぶ。マルチは裏の仕組みがまだないので準備中。
 */
export function BossWindowScreen({ id }: { id: string }) {
  const b = bossById(id);
  const { data, error } = useAsync(() => loadBossDetail(id), [id]);
  const now = useNow();
  const [view, setView] = useState<View_>('top');
  const [pick, setPick] = useState<Strength | null>(null);
  const [onCourse, setOnCourse] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(supabase ? null : DEMO_ME);

  useEffect(() => {
    if (!supabase) return;
    Location.getForegroundPermissionsAsync()
      .then(async (p) => {
        if (!p.granted) return;
        const pos = await Location.getLastKnownPositionAsync();
        if (pos) setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      })
      .catch(() => {});
  }, []);

  if (!b) return <Win title="ボス" short><Text style={{ color: Colors.textSub }}>ボスが見つかりませんでした</Text></Win>;

  const w = bossWindow(b.id, now, !!b.intro);
  const out = w.phase !== 'lock';
  const km = me ? distanceM(me, b.center) / 1000 : null;
  const raid = data?.raids[0] ?? null;
  const left = data ? Math.max(0, data.daily_limit - data.challenges_today) : 0;
  const gear = data?.my_item ? itemBonus(data.item.rarity, data.my_item.stars, true) : 0;
  // 1kmあたりのダメージ（コースの上なら +10%）
  const perKm = (course: boolean) => (data ? damagePerKm(data.level, data.stats, gear) - (course ? 0 : BASE_DAMAGE_PER_KM * ON_COURSE_BONUS) : 0);
  const kmToKill = (hp: number, course: boolean) => (perKm(course) > 0 ? Math.ceil((hp / perKm(course)) * 10) / 10 : 0);
  const fullHp = data ? data.solo_hp.futsuu : 0;
  const timeText = w.phase === 'lock' ? `出現まで ${fmtClock(w.msLeft)}` : w.phase === 'always' ? 'いつでも' : `残り ${fmtClock(w.msLeft)}`;

  const start = async (mode: 'solo' | 'team') => {
    setMsg(null);
    setBusy(true);
    try {
      let lat: number | null = null;
      let lng: number | null = null;
      if (onCourse) {
        if (!supabase) {
          lat = b.center.lat; // 見本では、現地にいることにする
          lng = b.center.lng;
        } else {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (!perm.granted) throw new Error('location_required');
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          lat = pos.coords.latitude;
          lng = pos.coords.longitude;
        }
      }
      const c = await startChallenge({
        bossId: b.id, mode, strength: mode === 'team' ? null : pick, leagueId: mode === 'team' ? raid?.league_id ?? null : null, lat, lng,
      });
      router.replace({ pathname: '/boss/challenge/[id]', params: { id: c.id } });
    } catch (e) {
      setMsg(challengeErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const courseToggle = (
    <Pressable onPress={() => setOnCourse((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: onCourse }} style={s.toggle}>
      <View style={[s.ck, onCourse && s.ckOn]}>{onCourse ? <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>✓</Text> : null}</View>
      <Text style={{ flex: 1, fontSize: 14, color: Colors.text }}>ボスのコースを走る</Text>
      <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.text }}>ダメージ +{Math.round(ON_COURSE_BONUS * 100)}%</Text>
    </Pressable>
  );
  const head = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Face color={b.color} label={b.name.split('の').pop()!} size={32} />
      <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }}>{b.name}</Text>
      {data ? (
        <Text style={{ fontSize: 11, color: Colors.textSub }}>
          HP <Num style={{ fontSize: 11, fontFamily: undefined }}>{fullHp.toLocaleString('ja-JP')}</Num>
        </Text>
      ) : null}
    </View>
  );

  let title = 'ボス';
  let body: ReactNode;
  if (!data) {
    body = error ? <Text style={{ color: Colors.textSub }}>読み込めませんでした。閉じてもう一度開いてください。</Text> : <ActivityIndicator color={Colors.text} style={{ marginVertical: 40 }} />;
  } else if (view === 'top') {
    const off = !out || left <= 0;
    body = (
      <>
        <View style={{ alignItems: 'center' }}>
          {/* 3Dのボスは、あとで差し替える（今は仮の丸） */}
          <View style={s.bview}>
            <Face color={b.color} label={b.name.split('の').pop()!} size={120} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.text }}>{b.name}</Text>
            {b.intro ? <Text style={s.bdg}>入門</Text> : null}
            {data.in_season ? <Text style={s.bdg}>{b.season?.label ?? '季節で強化'}</Text> : null}
          </View>
          <Text style={{ fontSize: 12, color: w.phase === 'hurry' ? Colors.down : Colors.textSub, marginTop: 2 }}>
            {b.spotName}
            {km != null ? ` ・ ${km.toFixed(1)} km` : ''} ・ {timeText}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
          <Text style={{ fontSize: 10, color: Colors.textSub, fontWeight: '700' }}>HP</Text>
          <Hp ratio={1} style={{ flex: 1 }} />
          <Num style={{ fontSize: 13 }}>{fullHp.toLocaleString('ja-JP')}</Num>
        </View>
        <Text style={{ fontSize: 13, color: Colors.text, marginTop: 10, lineHeight: 20 }}>{data.blurb || b.blurb}</Text>
        <View style={s.rule} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={s.mini}>
            <GIcon.map size={22} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.text }} numberOfLines={1}>
              {b.spotName}の{b.course === 'oneway' ? '片道' : '周回'}コース
            </Text>
            <Text style={{ fontSize: 12, color: Colors.textSub }}>
              {b.course === 'oneway' ? '片道' : '1周'} <Num style={{ fontSize: 12, fontFamily: undefined, color: Colors.textSub }}>{b.lapKm.toFixed(1)}</Num> km
            </Text>
          </View>
          <Btn sm label="地図で見る" icon={<GIcon.map size={16} />} onPress={() => router.back()} />
        </View>
        {!out ? (
          <View style={{ marginTop: 18 }}>
            <Btn label={`出現まで ${fmtClock(w.msLeft)}`} disabled onPress={() => {}} />
            <Text style={s.note}>出ているあいだに挑めます。</Text>
          </View>
        ) : (
          <>
            <View style={s.tries}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.text }}>今日の残り挑戦回数</Text>
                <Text style={{ fontSize: 11, color: Colors.textSub, marginTop: 2 }}>{left ? 'ソロ・マルチ・チームで1回使います' : '明日 0:00 にもどります'}</Text>
              </View>
              <Num style={{ fontSize: 26 }}>
                {left}
                <Text style={{ fontSize: 12, color: Colors.textSub }}> / {data.daily_limit} 回</Text>
              </Num>
            </View>
            {left <= 0 ? <Btn sm label="追加挑戦パス（120円）で +1回" style={{ alignSelf: 'stretch', marginTop: 8 }} onPress={() => router.push({ pathname: '/soon', params: { title: '追加挑戦パス', what: '追加挑戦パス' } })} /> : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <Mode icon={<GIcon.person />} t="ソロ" sub="ひとりで挑む" disabled={off} onPress={() => setView('solo')} />
              <Mode icon={<GIcon.people />} t="マルチ" sub="友だちと最大4人" disabled={off} onPress={() => router.push({ pathname: '/soon', params: { title: 'マルチ', what: 'マルチ（暗証番号で部屋を作る）' } })} />
            </View>
            <Tile onPress={() => setView('team')} disabled={off || !raid} style={{ marginTop: 8 }}>
              <GIcon.team size={24} />
              <Text style={{ fontSize: 17, fontWeight: '700', color: Colors.text }}>チーム</Text>
              <Text style={{ fontSize: 11, color: Colors.textSub, flex: 1 }}>{raid ? '今週いっぱい、みんなで削る' : 'チームに入ると挑めます'}</Text>
            </Tile>
          </>
        )}
      </>
    );
  } else if (view === 'solo') {
    title = 'ソロ：強さをえらぶ';
    body = (
      <>
        {head}
        <View style={{ marginTop: 10 }}>{courseToggle}</View>
        {STRENGTHS.map((k) => {
          const on = pick === k;
          const hp = data.solo_hp[k];
          const fg = on ? '#fff' : Colors.text;
          const sub = on ? '#E0E0E0' : Colors.textSub;
          return (
            <Tile key={k} selected={on} onPress={() => setPick(k)} style={{ marginTop: 10, paddingVertical: 16, paddingHorizontal: 18 }}>
              <View style={[s.pk, on && { backgroundColor: '#fff', borderColor: '#fff' }]}>{on ? <Text style={{ fontWeight: '800', color: Colors.text }}>✓</Text> : null}</View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 20, fontWeight: '700', color: fg }}>{STRENGTH_LABEL[k]}</Text>
                <Text style={{ fontSize: 11, color: sub }}>
                  <Stars n={STARS[k][1]} color={fg} /> ★3以上 {pct(threeUp(data.defeats, k === 'honki'))}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text>
                  <Num style={{ fontSize: 26, color: fg }}>{kmToKill(hp, onCourse).toFixed(1)}</Num>
                  <Text style={{ fontSize: 11, color: sub }}> kmで撃破</Text>
                </Text>
                <Text style={{ fontSize: 11, color: sub }}>HP {hp.toLocaleString('ja-JP')}</Text>
              </View>
            </Tile>
          );
        })}
        {msg ? <Text style={s.warn}>{msg}</Text> : null}
        <Btn pri label={busy ? '確認しています…' : pick ? `${STRENGTH_LABEL[pick]}で挑戦をはじめる` : '強さをえらんでください'} disabled={!pick || busy} onPress={() => start('solo')} style={{ marginTop: 14, minHeight: 56 }} />
        <Text style={s.note}>{pick ? '今日の挑戦を1回使います。6時間以内に走りはじめた記録が、自動でダメージになります' : '上の3つから1つえらぶと押せます'}</Text>
      </>
    );
  } else {
    title = 'チームのボス';
    const hpLeft = raid ? Math.max(0, Math.round(raid.hp - raid.damage)) : 0;
    body = raid ? (
      <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Face color={b.color} label={b.name.split('の').pop()!} size={60} />
          <View>
            <Text style={{ fontSize: 11, color: Colors.textSub }}>{raid.league_name}で</Text>
            <Text style={{ fontSize: 20, fontWeight: '700', color: Colors.text }}>{b.name}</Text>
            <Text style={{ fontSize: 11, color: Colors.textSub }}>今週いっぱい ・ 参加 {raid.participants}人</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 16 }}>
          <Cap style={{ fontWeight: '700' }}>チームのボスの残りHP</Cap>
          <Text>
            <Num style={{ fontSize: 24 }}>{hpLeft.toLocaleString('ja-JP')}</Num>
            <Text style={{ fontSize: 12, color: Colors.textSub }}> / {raid.hp.toLocaleString('ja-JP')}</Text>
          </Text>
        </View>
        <Hp ratio={raid.hp ? hpLeft / raid.hp : 0} style={{ marginTop: 6 }} />
        <Text style={{ fontSize: 12, color: Colors.textSub, marginVertical: 14 }}>何日かかけてみんなで削ります。走った距離がそのままダメージになります。</Text>
        {courseToggle}
        {msg ? <Text style={s.warn}>{msg}</Text> : null}
        <Btn pri label={busy ? '確認しています…' : raid.defeated ? '今週はもう撃破しました' : '走ってチームで削る'} disabled={busy || raid.defeated} onPress={() => start('team')} style={{ marginTop: 10 }} />
      </>
    ) : (
      <Text style={{ color: Colors.textSub }}>チームに入ると挑めます。</Text>
    );
  }

  return (
    <Win
      title={title}
      short={view === 'top'}
      onBack={
        view === 'top'
          ? undefined
          : () => {
              setView('top');
              setPick(null);
              setMsg(null);
            }
      }>
      {body}
    </Win>
  );
}

/** ★3以上が出る確率（本気は2回引いて良い方） */
function threeUp(defeats: number, twice: boolean) {
  const o = starOdds(defeats);
  const p = o[2] + o[3] + o[4];
  return twice ? 1 - (1 - p) ** 2 : p;
}

function Mode({ icon, t, sub, disabled, onPress }: { icon: ReactNode; t: string; sub: string; disabled: boolean; onPress: () => void }) {
  return (
    <Tile onPress={onPress} disabled={disabled} style={{ flex: 1 }}>
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: Colors.text }}>{t}</Text>
        <Text style={{ fontSize: 11, color: Colors.textSub }} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Tile>
  );
}

const s = StyleSheet.create({
  bview: { height: 180, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  bdg: { borderWidth: Line, borderColor: Colors.text, borderRadius: 6, paddingHorizontal: 5, fontSize: 10, fontWeight: '700', color: Colors.text, lineHeight: 16 },
  rule: { height: 1, backgroundColor: Colors.rule, marginVertical: 14 },
  mini: { ...plate, width: 52, height: 52, borderRadius: 10, backgroundColor: '#F0F0EE', alignItems: 'center', justifyContent: 'center' },
  tries: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderColor: Colors.rule },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  ck: { width: 22, height: 22, borderRadius: 5, borderWidth: Line, borderColor: Colors.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  ckOn: { backgroundColor: Colors.text, borderColor: Colors.text },
  pk: { width: 22, height: 22, borderRadius: 11, borderWidth: Line, borderColor: Colors.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 11, color: Colors.textSub, textAlign: 'center', marginTop: 6 },
  warn: { fontSize: 13, color: Colors.down, marginTop: 10 },
});

