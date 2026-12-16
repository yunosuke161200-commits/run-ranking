import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, EmptyCard, H2, PrimaryButton } from '@/components/ui';
import { Colors, FontSize, Space, tabular } from '@/constants/theme';
import { syncHealth } from '@/features/import/sync';
import { useAsync } from '@/lib/use-async';

import { type Challenge, cancelChallenge, loadChallenge, resolveChallenges } from './data';
import { STRENGTH_LABEL } from './engine';
import { BossArt, Pill, Stars } from './parts';

const hm = (iso: string) => {
  const j = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${j.getUTCHours()}:${String(j.getUTCMinutes()).padStart(2, '0')}`;
};
const pct = (v: number) => `+${Math.round(v * 1000) / 10}%`;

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
  const b = c.breakdown;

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
          {msg ? <Text style={styles.warn}>{msg}</Text> : null}
          <PrimaryButton label={busy ? '確認しています…' : '走り終わった：記録を確認する'} onPress={check} disabled={busy} />
          <PrimaryButton label="走らずにやめる（回数は戻ります）" onPress={cancel} disabled={busy} style={{ backgroundColor: Colors.textFaint }} />
        </>
      ) : (
        <>
          {c.reward?.medal ? (
            <Card style={{ gap: 4, borderColor: Colors.gold }}>
              <H2>ソロ討伐メダル</H2>
              <Text style={styles.body}>{c.spot_name}を「本気」でひとりで倒しました。</Text>
            </Card>
          ) : null}
          {c.reward ? (
            <Card style={{ alignItems: 'center', gap: 6 }}>
              <Text style={styles.sub}>{c.reward.medal ? '★を2回引いて、良い方' : '手に入ったアイテム'}</Text>
              <Text style={styles.itemName}>{c.item_name}</Text>
              <Stars value={c.reward.stars} size={24} />
              <Text style={styles.body}>
                {c.reward.shard ? `持っている★${c.reward.owned_stars}の方が上なので、かけらになりました` : '新しく手に入れました'}
              </Text>
            </Card>
          ) : null}
          {c.damage != null && b ? (
            <Card style={{ gap: 6 }}>
              <H2 right={`${c.damage}`}>与えたダメージ</H2>
              <Row label="走った距離" value={`${((c.distance_m ?? 0) / 1000).toFixed(2)}km（${b.base}）`} />
              <Row label="コースの上" value={`${((c.on_course_m ?? 0) / 1000).toFixed(2)}km（+${b.on_course}）`} />
              <Row label="レベル・ステータス" value={pct(b.level_and_stats)} />
              <Row label="装備" value={pct(b.gear)} />
              {b.multiplier !== 1 ? <Row label="弱点・ルーキー・近所から" value={`×${b.multiplier}`} /> : null}
            </Card>
          ) : null}
          {c.raid ? (
            <Card style={{ gap: 4 }}>
              <H2>チームの今週</H2>
              <Text style={[styles.body, tabular]}>
                合計 {c.raid.damage} ダメージ{c.raid.defeated_at ? '・撃破済み。参加した全員に宝箱が届きました' : ''}
              </Text>
            </Card>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
            {c.status === 'defeated' || c.status === 'done' ? <Pill label="チームに知らせました" tone="brand" /> : null}
          </View>
          <PrimaryButton label="遠征に戻る" onPress={() => router.replace('/boss')} />
        </>
      )}
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.body}>{label}</Text>
      <Text style={[styles.rowValue, tabular]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Space.l },
  content: { padding: Space.l, paddingBottom: Space.xxl, gap: Space.l },
  head: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  sub: { fontSize: FontSize.small, color: Colors.textMuted, fontWeight: '700' },
  title: { fontSize: FontSize.h2, fontWeight: '900', color: Colors.text },
  body: { fontSize: FontSize.small, color: Colors.textSub, lineHeight: 20 },
  warn: { fontSize: FontSize.small, color: Colors.down, fontWeight: '700' },
  itemName: { fontSize: FontSize.h3, fontWeight: '900', color: Colors.text },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  rowValue: { fontSize: FontSize.small, fontWeight: '800', color: Colors.text },
});
