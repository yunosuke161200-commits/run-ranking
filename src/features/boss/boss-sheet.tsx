import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { IconChevronRight, IconStar, IconTrend } from '@/components/icons';
import { Colors, FontSize, Fonts, tabular } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';

import { challengeErrorText, loadBossDetail, startChallenge } from './data';
import { BASE_DAMAGE_PER_KM, ON_COURSE_BONUS, type Strength, STRENGTH_LABEL, damagePerKm, itemBonus, starOdds } from './engine';
import { SLOT_LABEL, bossById, distanceM, type ItemSlot } from './master';
import { type BossWindow, fmtClock, fmtShort } from './schedule';

type SheetMode = 'anywhere' | 'here' | 'team';
const STRENGTHS: Strength[] = ['yururi', 'futsuu', 'honki'];
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** ★3以上が出る確率（本気は2回引いて良い方） */
function threeUp(defeats: number, twice: boolean) {
  const o = starOdds(defeats);
  const p = o[2] + o[3] + o[4];
  return twice ? 1 - (1 - p) ** 2 : p;
}

/** ボスの詳細シートの中身：残り時間、ねらい方、倒せる距離、出るアイテム、ねらうボタン */
export function BossSheetBody({ bossId, win, me, busyElsewhere, onClose }: {
  bossId: string;
  win: BossWindow;
  me: { lat: number; lng: number } | null;
  busyElsewhere: boolean;
  onClose: () => void;
}) {
  const { data, error } = useAsync(() => loadBossDetail(bossId), [bossId]);
  const [mode, setMode] = useState<SheetMode>('anywhere');
  const [strength, setStrength] = useState<Strength>('yururi');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const b = bossById(bossId);
  if (!b) return null;

  const out = win.phase !== 'lock';
  const dist = me ? distanceM(me, b.center) / 1000 : null;
  const tone = win.phase === 'lock' ? styles.tLock : win.phase === 'hurry' ? styles.tHurry : styles.tLive;
  const head = win.phase === 'lock' ? 'まもなく出現' : win.phase === 'hurry' ? 'もうすぐ消えます' : win.phase === 'always' ? '入門ボス・毎日いつでもいます' : '出現中';

  const raid = data?.raids[0] ?? null;
  const gear = data?.my_item ? itemBonus(data.item.rarity, data.my_item.stars, true) : 0;
  const perKmHere = data ? damagePerKm(data.level, data.stats, gear) : 0;
  const perKm = mode === 'anywhere' ? perKmHere - BASE_DAMAGE_PER_KM * ON_COURSE_BONUS : perKmHere;
  const hp = !data ? 0 : mode === 'team' ? (raid ? Math.max(0, raid.hp - raid.damage) : 0) : data.solo_hp[strength];
  const km = perKm > 0 ? Math.ceil((hp / perKm) * 10) / 10 : 0;
  const left = data ? data.daily_limit - data.challenges_today : 0;

  const start = async () => {
    setMsg(null);
    setBusy(true);
    try {
      let lat: number | null = null;
      let lng: number | null = null;
      if (mode !== 'anywhere') {
        if (!supabase) {
          // 見本では、現地にいることにする
          lat = b.center.lat;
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
        bossId, mode: mode === 'team' ? 'team' : 'solo', strength: mode === 'team' ? null : strength,
        leagueId: mode === 'team' ? raid?.league_id ?? null : null, lat, lng,
      });
      onClose();
      router.push({ pathname: '/boss/challenge/[id]', params: { id: c.id } });
    } catch (e) {
      setMsg(challengeErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const modes: { key: SheetMode; label: string }[] = [
    { key: 'anywhere', label: 'どこでも' },
    { key: 'here', label: '現地で +10%' },
    ...(raid ? [{ key: 'team' as const, label: 'チームで' }] : []),
  ];

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.head}>
        <View style={[styles.art, { backgroundColor: b.color }]}>
          <Text style={styles.artText}>{b.name.split('の')[0]}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.spot}>
            {b.spotName}
            {dist != null ? `・ここから ${dist.toFixed(1)}km` : ''}
          </Text>
          <Text style={styles.name} accessibilityRole="header">
            {b.name}
          </Text>
          <View style={styles.pills}>
            {b.intro ? <Text style={[styles.pill, styles.pillBrand]}>入門</Text> : null}
            {data?.in_season ? <Text style={[styles.pill, styles.pillGold]}>{b.season?.label ?? '季節で強化'}</Text> : null}
            {data && data.defeats > 0 ? <Text style={styles.pill}>{data.defeats}回倒した</Text> : null}
            {raid?.defeated ? <Text style={[styles.pill, styles.pillGold]}>今週チームで撃破</Text> : null}
          </View>
        </View>
      </View>

      <View style={[styles.timer, tone]} accessibilityLabel={`${head}。${out ? '消えるまで' : '出現まで'}${fmtShort(win.msLeft)}`}>
        <View>
          <Text style={styles.timerL}>{head}</Text>
          <Text style={[styles.timerL, { opacity: 0.7 }]}>{out ? (win.phase === 'always' ? '時間を気にせず挑めます' : '消えるまで') : '出現まで'}</Text>
        </View>
        <Text style={[styles.timerV, (win.msLeft >= 86400_000 || win.phase === 'always') && { fontSize: 24 }]}>
          {win.phase === 'always' ? 'いつでも' : fmtClock(win.msLeft)}
        </Text>
      </View>

      {!data ? (
        error ? <Text style={styles.warn}>読み込めませんでした。閉じてもう一度開いてください。</Text> : <ActivityIndicator color={Colors.brand} style={{ marginVertical: 24 }} />
      ) : (
        <>
          <View style={styles.seg} accessibilityRole="radiogroup">
            {modes.map((m) => {
              const on = m.key === mode;
              return (
                <Pressable key={m.key} onPress={() => setMode(m.key)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.segBtn, on && styles.segOn]}>
                  <Text style={[styles.segText, on && { color: Colors.text }]}>{m.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {mode !== 'team' ? (
            <View style={{ gap: 6 }}>
              <View style={styles.strs} accessibilityRole="radiogroup">
                {STRENGTHS.map((s) => {
                  const on = s === strength;
                  return (
                    <Pressable key={s} onPress={() => setStrength(s)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.str, on && styles.strOn]}>
                      <Text style={[styles.strTitle, on && { color: Colors.brand }]}>{STRENGTH_LABEL[s]}</Text>
                      <Text style={[styles.strSub, tabular]}>HP {data.solo_hp[s]}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.odds}>
                {STRENGTHS.map((s) => (
                  <Text key={s} style={[styles.oddsCell, s === strength && styles.oddsOn]}>
                    ★3以上 {pct(threeUp(data.defeats, s === 'honki'))}
                    {s === 'honki' ? '・メダル' : ''}
                  </Text>
                ))}
              </View>
            </View>
          ) : raid ? (
            <View style={styles.grid3}>
              <Stat k="残りHP" v={`${Math.max(0, Math.round(raid.hp - raid.damage))}`} sub={`/${raid.hp}`} />
              <Stat k="チームで与えた" v={`${Math.round(raid.damage)}`} />
              <Stat k="参加" v={`${raid.participants}人`} />
            </View>
          ) : null}

          <View style={[styles.timer, styles.tLive, { paddingVertical: 12 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.timerL}>{mode === 'team' ? 'チームの残りを削るまで' : 'あなたが倒すまで'}</Text>
              <Text style={[styles.timerL, { opacity: 0.8, fontSize: 12 }]}>
                {mode === 'anywhere' ? 'どこを走ってもOK' : mode === 'here' ? 'コースの上を走ったとき' : 'コースの上を走ったとき'}・今の強さで
              </Text>
            </View>
            <Text style={styles.timerV}>
              {km.toFixed(1)}
              <Text style={{ fontSize: 14 }}>km</Text>
            </Text>
          </View>

          <View style={styles.item}>
            <View style={styles.ic}>
              <IconStar color={Colors.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemN}>倒すと：{data.item.name}</Text>
              <Text style={styles.itemD}>
                {SLOT_LABEL[data.item.slot as ItemSlot] ?? data.item.slot}・{data.item.rarity === 'epic' ? 'エピック' : 'レア'}。条件（{b.item.conditionLabel}）を満たすとダメージ+
                {Math.round(itemBonus(data.item.rarity, 1, false) * 100)}〜{Math.round(itemBonus(data.item.rarity, 5, false) * 100)}%
              </Text>
            </View>
          </View>
          <View style={styles.item}>
            <View style={styles.ic}>
              <IconTrend color={Colors.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemN}>レベルとステータスで最大+30%</Text>
              <Text style={styles.itemD}>よく走る日が多いほど、長く走るほど、いつもより速いほどダメージが増えます</Text>
            </View>
          </View>

          {msg ? <Text style={styles.warn}>{msg}</Text> : null}
          {out ? (
            <>
              <Pressable
                onPress={start}
                disabled={busy || left <= 0 || busyElsewhere}
                accessibilityRole="button"
                style={({ pressed }) => [styles.go, (busy || left <= 0 || busyElsewhere) && styles.goOff, pressed && { opacity: 0.85 }]}>
                <Text style={[styles.goText, (busy || left <= 0 || busyElsewhere) && { color: Colors.textSub }]}>
                  {busy ? '確認しています…' : busyElsewhere ? 'ほかのボスをねらっています' : left <= 0 ? '今日の挑戦は使いました' : mode === 'team' ? 'チームのボスと戦う' : 'このボスをねらう'}
                </Text>
              </Pressable>
              <Text style={styles.note}>
                ねらってから6時間以内に走りはじめた記録が、自動でダメージになります。時計だけで走ってもOK
              </Text>
            </>
          ) : (
            <>
              <View style={[styles.go, styles.goOff]}>
                <Text style={[styles.goText, { color: Colors.textSub }]}>出現まで {fmtShort(win.msLeft)}</Text>
              </View>
              <Text style={styles.note}>出現している間に「ねらう」を押して走りはじめればOK</Text>
            </>
          )}
          <Pressable
            onPress={() => {
              onClose();
              router.push({ pathname: '/boss/[id]', params: { id: bossId } });
            }}
            accessibilityRole="link"
            style={styles.more}
            hitSlop={6}>
            <Text style={styles.moreText}>くわしく見る（近所から参加・かけら・★上げ）</Text>
            <IconChevronRight size={14} color={Colors.textMuted} />
          </Pressable>
        </>
      )}
    </View>
  );
}

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statK}>{k}</Text>
      <Text style={[styles.statV, tabular]}>
        {v}
        {sub ? <Text style={{ fontSize: 11 }}>{sub}</Text> : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  art: { width: 84, height: 84, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.15)' },
  artText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15, textAlign: 'center' },
  spot: { fontSize: FontSize.small, color: Colors.textMuted },
  name: { fontSize: 21, fontWeight: '800', color: Colors.text, lineHeight: 26 },
  pills: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 4 },
  pill: { fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: Colors.line, color: Colors.textSub, overflow: 'hidden' },
  pillBrand: { borderColor: Colors.brand, color: Colors.brand },
  pillGold: { borderColor: Colors.gold, color: Colors.gold },
  timer: { borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  tLive: { backgroundColor: Colors.hero },
  tHurry: { backgroundColor: '#5A2522' },
  tLock: { backgroundColor: Colors.card },
  timerL: { fontSize: 13, color: Colors.text, opacity: 0.85 },
  timerV: { fontFamily: Fonts.num, fontVariant: ['tabular-nums'], fontSize: 30, color: Colors.text, fontWeight: '800' },
  seg: { flexDirection: 'row', backgroundColor: Colors.card, borderRadius: 12, padding: 3 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#3A3A3A' },
  segText: { fontSize: 13, color: Colors.textMuted, fontWeight: '700' },
  strs: { flexDirection: 'row', gap: 8 },
  str: { flex: 1, borderWidth: 1, borderColor: Colors.line, borderRadius: 12, paddingVertical: 8, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  strOn: { borderColor: Colors.brand, backgroundColor: Colors.brandTint },
  strTitle: { fontSize: 14, fontWeight: '800', color: Colors.text },
  strSub: { fontSize: 11, color: Colors.textMuted },
  odds: { flexDirection: 'row', gap: 4 },
  oddsCell: { flex: 1, textAlign: 'center', fontSize: 11, borderRadius: 8, paddingVertical: 4, backgroundColor: '#262626', color: Colors.textSub, overflow: 'hidden' },
  oddsOn: { backgroundColor: '#3D3214', color: Colors.gold },
  grid3: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: Colors.card, borderRadius: 14, padding: 10 },
  statK: { fontSize: 11, color: Colors.textMuted },
  statV: { fontSize: 18, color: Colors.text },
  item: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: Colors.card, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  ic: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#2A2A2A', alignItems: 'center', justifyContent: 'center' },
  itemN: { fontSize: 14, color: Colors.text, fontWeight: '700' },
  itemD: { fontSize: 12, color: Colors.textMuted, lineHeight: 17 },
  go: { minHeight: 54, borderRadius: 14, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  goOff: { backgroundColor: '#2F2F2F' },
  goText: { fontSize: 16, fontWeight: '800', color: Colors.onBrand },
  note: { fontSize: 12, color: Colors.textMuted, textAlign: 'center', lineHeight: 18 },
  warn: { fontSize: FontSize.small, color: Colors.down, fontWeight: '700', textAlign: 'center' },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 40 },
  moreText: { fontSize: 13, color: Colors.textMuted },
});
