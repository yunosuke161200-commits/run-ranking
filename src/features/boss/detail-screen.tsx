import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, EmptyCard, H2, PrimaryButton, ProgressBar, Segmented } from '@/components/ui';
import { Colors, FontSize, Space, tabular, headFont } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';

import { challengeErrorText, loadBossDetail, spendMapPieces, startChallenge, upgradeItem } from './data';
import { type Mode, type Strength, STRENGTH_LABEL, damagePerKm, itemBonus, kmToDefeat, starOdds } from './engine';
import { SLOT_LABEL, bossById, type ItemSlot } from './master';
import { BossArt, Pill, Stars } from './parts';

const STRENGTHS: Strength[] = ['yururi', 'futsuu', 'honki'];

/** ボス詳細：ひとりで／チームで／近所から を選んで挑戦を始める */
export function BossDetailScreen({ id }: { id: string }) {
  const { data, error, refreshing, refresh } = useAsync(() => loadBossDetail(id), [id]);
  const [mode, setMode] = useState<Mode>('solo');
  const [strength, setStrength] = useState<Strength>('honki');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const master = bossById(id);

  if (!data) {
    return (
      <View style={styles.center}>
        {error ? <EmptyCard title="読み込めませんでした" body="下に引っぱって読み込み直してください。" /> : <ActivityIndicator color={Colors.brand} />}
      </View>
    );
  }

  const raid = data.raids[0] ?? null;
  const gear = data.my_item ? itemBonus(data.item.rarity, data.my_item.stars, true) : 0;
  const perKm = damagePerKm(data.level, data.stats, gear);
  const hp = mode === 'solo' ? data.solo_hp[strength] : raid ? Math.max(0, raid.hp - raid.damage) : 0;
  const perKmMode = mode === 'remote' ? perKm / 3 : perKm;
  const odds = starOdds(data.defeats);
  const left = data.daily_limit - data.challenges_today;

  const start = async () => {
    setMsg(null);
    setBusy(true);
    try {
      let lat: number | null = null;
      let lng: number | null = null;
      if (mode !== 'remote') {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) throw new Error('location_required');
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      }
      const c = await startChallenge({
        bossId: id, mode, strength: mode === 'solo' ? strength : null, leagueId: mode === 'solo' ? null : raid?.league_id ?? null, lat, lng,
      });
      router.replace(`/boss/challenge/${c.id}`);
    } catch (e) {
      setMsg(challengeErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<void>, fail: string) => {
    setMsg(null);
    try {
      await fn();
      refresh();
    } catch {
      setMsg(fail);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.brand} />}>
      <View style={styles.head}>
        <BossArt bossId={id} size={88} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.sub}>
            {data.spot_name}・{data.course_kind === 'oneway' ? '片道' : '1周'} 約{(data.lap_m / 1000).toFixed(1)}km
          </Text>
          <Text style={styles.name} accessibilityRole="header">
            {data.name}
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {data.intro ? <Pill label="入門" tone="brand" /> : null}
            {data.in_season ? <Pill label={`${master?.season?.label ?? '季節で強化'}（HP1.2倍）`} tone="gold" /> : null}
            {data.weakness ? <Pill label="弱点が分かっている（+10%）" tone="brand" /> : null}
          </View>
        </View>
      </View>
      <Text style={styles.blurb}>{data.blurb}</Text>

      <Segmented
        items={[{ key: 'solo', label: 'ひとりで' }, { key: 'team', label: 'チームで' }, { key: 'remote', label: '近所から' }]}
        value={mode}
        onChange={setMode}
      />

      {mode === 'solo' ? (
        <View style={styles.chips}>
          {STRENGTHS.map((s) => {
            const on = s === strength;
            return (
              <Pressable key={s} onPress={() => setStrength(s)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipTitle, on && { color: Colors.brand }]}>{STRENGTH_LABEL[s]}</Text>
                <Text style={[styles.chipSub, tabular]}>HP {data.solo_hp[s]}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : raid ? (
        <Card style={{ gap: 8 }}>
          <H2 right={`${raid.participants}人が参加`}>{raid.league_name} の今週</H2>
          <View style={{ flexDirection: 'row' }}><ProgressBar ratio={raid.hp > 0 ? 1 - raid.damage / raid.hp : 0} color={Colors.down} height={12} /></View>
          <Text style={[styles.note, tabular]}>
            {raid.defeated ? '今週はもう倒しました（月曜にHPが戻ります）' : `残りHP ${Math.max(0, Math.round(raid.hp - raid.damage))} / ${raid.hp}`}
          </Text>
          {mode === 'remote' && !raid.team_started ? <Text style={styles.warn}>近所から参加できるのは、仲間が現地で挑戦している週だけです。</Text> : null}
        </Card>
      ) : (
        <EmptyCard title="チームに入ると、チームで挑めます" />
      )}

      <Card style={{ gap: 6 }}>
        <Text style={styles.note}>あなたの1kmあたりのダメージ（コースの上を走ったとき）</Text>
        <Text style={[styles.big, tabular]}>
          {perKmMode.toFixed(1)}
          <Text style={styles.note}>　→ 約{Math.ceil(kmToDefeat(hp, perKmMode) * 10) / 10}kmで{mode === 'solo' ? '倒せる' : '残りを削れる'}</Text>
        </Text>
        {mode === 'solo' ? <Text style={styles.note}>ソロは1回のランで倒しきります。「本気」で倒すとソロ討伐メダルと、★を2回引けます。</Text> : null}
      </Card>

      <Card style={{ gap: 8 }}>
        <H2 right={data.my_item ? undefined : 'まだ持っていない'}>倒すと出るアイテム</H2>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.itemName}>{data.item.name}</Text>
            <Text style={styles.note}>
              {SLOT_LABEL[data.item.slot as ItemSlot] ?? data.item.slot}・{data.item.rarity === 'epic' ? 'エピック' : 'レア'}・条件：{master?.item.conditionLabel ?? ''}
            </Text>
            <Text style={styles.note}>
              ★1 +{Math.round(itemBonus(data.item.rarity, 1, false) * 1000) / 10}% 〜 ★5 +{Math.round(itemBonus(data.item.rarity, 5, false) * 1000) / 10}%（ここではさらに+3%）
            </Text>
          </View>
          {data.my_item ? <Stars value={data.my_item.stars} /> : null}
        </View>
        {data.my_item && data.my_item.shards >= 5 && data.my_item.stars < 5 ? (
          <PrimaryButton label="かけら5つで★を1つ上げる" onPress={() => act(() => upgradeItem(data.item.id), '★を上げられませんでした')} />
        ) : data.my_item ? (
          <Text style={styles.note}>かけら {data.my_item.shards}/5</Text>
        ) : null}
        <Text style={[styles.note, tabular]}>
          ★の出やすさ（倒した回数 {data.defeats}回）：★5 {Math.round(odds[4] * 1000) / 10}%・★4 {Math.round(odds[3] * 1000) / 10}%
        </Text>
      </Card>

      {!data.weakness ? (
        <Pressable onPress={() => act(() => spendMapPieces(id), '地図のかけらが5つそろっていません')} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.link}>地図のかけら5つで、このボスの弱点を調べる</Text>
        </Pressable>
      ) : null}

      {msg ? <Text style={styles.warn}>{msg}</Text> : null}
      <PrimaryButton
        label={busy ? '確認しています…' : left > 0 ? (mode === 'remote' ? '近所から参加する' : 'ここで挑戦を始める') : '今日の挑戦は使いました'}
        onPress={start}
        disabled={busy || left <= 0 || (mode !== 'solo' && !raid)}
      />
      <Text style={[styles.note, { textAlign: 'center' }]}>
        {mode === 'remote' ? 'どこを走っても参加できます（ダメージは1/3）' : 'コースの近くで押してください。時計で走った記録もあとで反映されます'}
      </Text>
      <Text style={[styles.note, { textAlign: 'center' }]}>ソロ討伐した人 {data.solo_medal_holders}人</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Space.l },
  content: { padding: Space.l, paddingBottom: Space.xxl, gap: Space.l },
  head: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  sub: { fontSize: FontSize.small, color: Colors.textMuted, fontWeight: '700' },
  name: { ...headFont, fontSize: FontSize.h1, color: Colors.text },
  blurb: { fontSize: FontSize.body, color: Colors.textSub, lineHeight: 22 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 2, backgroundColor: Colors.card },
  chipOn: { borderColor: Colors.brand, backgroundColor: Colors.brandTint },
  chipTitle: { fontSize: FontSize.body, fontWeight: '900', color: Colors.text },
  chipSub: { fontSize: FontSize.small, color: Colors.textMuted },
  note: { fontSize: FontSize.small, color: Colors.textMuted, lineHeight: 19 },
  warn: { fontSize: FontSize.small, color: Colors.down, fontWeight: '700' },
  big: { fontSize: 28, fontWeight: '900', color: Colors.text },
  itemName: { fontSize: FontSize.body, fontWeight: '800', color: Colors.text },
  link: { fontSize: FontSize.small, color: Colors.brand, fontWeight: '800', textAlign: 'center' },
});
