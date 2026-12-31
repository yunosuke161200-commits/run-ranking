import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, EmptyCard, H2, PrimaryButton } from '@/components/ui';
import { Colors, FontSize, Space, tabular, headFont } from '@/constants/theme';
import { syncHealth } from '@/features/import/sync';
import { useAsync } from '@/lib/use-async';

import { distanceM, isTracking, loadSession, startTracking, stopTracking } from '@/features/run/tracker';

import { BattleResult } from './battle-result';
import { type Challenge, cancelChallenge, loadChallenge, resolveChallenges } from './data';
import { STRENGTH_LABEL } from './engine';
import { BossArt } from './parts';

const hm = (iso: string) => {
  const j = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${j.getUTCHours()}:${String(j.getUTCMinutes()).padStart(2, '0')}`;
};

function title(c: Challenge): string {
  switch (c.status) {
    case 'active': return '挑戦中';
    case 'defeated': return `${c.boss_name}を倒した！`;
    case 'failed': return `あと${Math.max(0, ((c.hp ?? 0) - (c.damage ?? 0)) / 10).toFixed(1)}kmでした`;
    case 'done': return `チームに${c.damage}ダメージ`;
    case 'expired': return '時間切れでした';
    case 'cancelled': return '挑戦をやめました';
  }
}

/** スマホのGPS計測（画面を消しても続く）の開始・終了と、いまの距離 */
function GpsRecorder({ id }: { id: string }) {
  const [on, setOn] = useState(false);
  const [m, setM] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const [t, sess] = await Promise.all([isTracking(), loadSession()]);
      if (!alive) return;
      setOn(t && sess?.challengeId === id);
      setM(sess?.challengeId === id ? distanceM(sess.points) : 0);
    };
    tick();
    const h = setInterval(tick, 3000);
    return () => {
      alive = false;
      clearInterval(h);
    };
  }, [id]);

  const toggle = async () => {
    setNote(null);
    if (on) {
      await stopTracking();
      setOn(false);
      return;
    }
    const r = await startTracking(id);
    if (r === 'ok') setOn(true);
    else setNote(r === 'unsupported' ? 'この端末では計測できません。' : '位置情報の許可が必要です。設定アプリから「使用中のみ」以上を選んでください。');
  };

  return (
    <Card style={{ gap: 8 }}>
      <H2>スマホで計測</H2>
      <Text style={styles.body}>「開始」を押すと、終了するまで画面を消していても走りを記録します。</Text>
      <Text style={[styles.title, tabular]}>{(m / 1000).toFixed(2)} km</Text>
      {note ? <Text style={styles.warn}>{note}</Text> : null}
      <PrimaryButton label={on ? '計測を終了する' : '計測を開始する'} onPress={toggle} />
    </Card>
  );
}

/** 挑戦中（走り終わったら記録を確認）と、結果 */
export function ChallengeScreen({ id }: { id: string }) {
  const { data: c, error, refreshing, refresh } = useAsync(() => loadChallenge(id), [id]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!c) {
    return <View style={styles.center}>{error ? <EmptyCard title="読み込めませんでした" /> : <ActivityIndicator color={Colors.brand} />}</View>;
  }

  const check = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await syncHealth().catch(() => 0);
      await resolveChallenges();
      const next = await loadChallenge(id);
      if (next.status === 'active') setMsg('まだ記録が届いていません。時計の記録は、時計とスマホがつながると届きます。');
      refresh();
    } catch {
      setMsg('確認できませんでした。時間をおいてもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await cancelChallenge(id);
      router.back();
    } finally {
      setBusy(false);
    }
  };

  const modeLabel = c.mode === 'solo' ? `ひとりで・${STRENGTH_LABEL[c.strength ?? 'futsuu']}` : c.mode === 'team' ? 'チームで' : '近所から';

  return (
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.brand} />}>
      <View style={styles.head}>
        <BossArt bossId={c.boss_id} size={72} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.sub}>
            {c.spot_name}・{modeLabel}
          </Text>
          <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
            {title(c)}
          </Text>
        </View>
      </View>

      {c.status === 'active' ? (
        <>
          <Card style={{ gap: 8 }}>
            <H2>{c.boss_name}</H2>
            <Text style={styles.body}>
              {hm(c.started_at)} に始めました。{hm(c.expires_at)} までに走り始めた記録が、この挑戦に入ります。
            </Text>
            <Text style={styles.body}>スマホでも時計でも、いつもどおり記録して走ってください。走った距離がそのままダメージになり、コースの上を走った分は+10%です。</Text>
            {c.mode === 'solo' && c.hp ? <Text style={[styles.body, tabular]}>ボスのHP {c.hp}（上乗せなしで{c.hp / 10}km分）</Text> : null}
          </Card>
          <GpsRecorder id={id} />
          {msg ? <Text style={styles.warn}>{msg}</Text> : null}
          <PrimaryButton label={busy ? '確認しています…' : '走り終わった：記録を確認する'} onPress={check} disabled={busy} />
          <PrimaryButton label="走らずにやめる（回数は戻ります）" onPress={cancel} disabled={busy} style={{ backgroundColor: Colors.textFaint }} />
        </>
      ) : (
        <BattleResult c={c} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Space.l },
  content: { padding: Space.l, paddingBottom: Space.xxl, gap: Space.l },
  head: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  sub: { fontSize: FontSize.small, color: Colors.textMuted, fontWeight: '700' },
  title: { ...headFont, fontSize: FontSize.h2, color: Colors.text },
  body: { fontSize: FontSize.small, color: Colors.textSub, lineHeight: 20 },
  warn: { fontSize: FontSize.small, color: Colors.down, fontWeight: '700' },
});
