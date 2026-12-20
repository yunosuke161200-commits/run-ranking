import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Btn, Num, plate, Win } from '@/components/gui';
import { Colors } from '@/constants/theme';
import { SLOT_LABEL } from '@/features/boss/master';
import { condLabel, equipGear, type GearSlot, loadGear, wornItem } from '@/features/profile/gear';
import { useAsync } from '@/lib/use-async';

const SLOTS: GearSlot[] = ['head', 'tops', 'hands', 'pants', 'shoes'];

/** 装備をえらぶ（W-31）。?slot=head。「おまかせ」は持っている中で一番効くものを自動で付ける */
export default function GearWindow() {
  const q = useLocalSearchParams<{ slot?: string }>();
  const slot: GearSlot = SLOTS.includes(q.slot as GearSlot) ? (q.slot as GearSlot) : 'shoes';
  const { data, error } = useAsync(loadGear, []);
  // undefined = まだ読み込み中、null = おまかせ
  const [pick, setPick] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState(false);
  useEffect(() => {
    if (data && pick === undefined) setPick(data.equipped[slot] ?? null);
  }, [data, pick, slot]);

  const save = async () => {
    setBusy(true);
    setFail(false);
    try {
      await equipGear(slot, pick ?? null);
      router.back();
    } catch {
      setFail(true);
      setBusy(false);
    }
  };

  const items = data ? data.items.filter((x) => x.slot === slot).sort((a, b) => Number(b.owned) - Number(a.owned) || (b.bonus ?? 0) - (a.bonus ?? 0)) : [];
  const auto = data ? wornItem({ ...data, equipped: {} }, slot).item : null;
  return (
    <Win title={`${SLOT_LABEL[slot]}をえらぶ`} footer={<Btn pri label={busy ? '保存中…' : '決定'} onPress={save} disabled={busy || pick === undefined} />}>
      {error ? <Text style={s.note}>読み込めませんでした。</Text> : !data ? <ActivityIndicator color={Colors.text} style={{ marginTop: 24 }} /> : null}
      {fail ? <Text style={[s.note, { color: Colors.down }]}>付けかえられませんでした。もう一度ためしてください。</Text> : null}
      {data ? (
        <>
          <Row
            on={pick === null}
            onPress={() => setPick(null)}
            title="おまかせ"
            sub={auto ? `いま：${auto.name}（一番効くものを自動で付けます）` : '装備を手に入れると、一番効くものを自動で付けます'}
          />
          {items.map((it) => (
            <Row
              key={it.id}
              on={pick === it.id}
              disabled={!it.owned}
              onPress={() => setPick(it.id)}
              title={it.name}
              stars={it.owned ? it.stars ?? 0 : null}
              right={it.owned && it.bonus != null ? `ダメージ+${Math.round(it.bonus * 1000) / 10}%` : null}
              sub={it.owned ? `${condLabel(it.cond)} ・ ${it.bossName}では+3%` : `まだ持っていません（${it.bossName}を倒すと手に入る）`}
            />
          ))}
          {items.length === 0 ? <Text style={[s.note, { marginTop: 12 }]}>この部位の装備はまだありません。</Text> : null}
          <Text style={[s.note, { marginTop: 14 }]}>付けた装備は、効く条件を満たしたランでだけダメージが上がります。装備の合計は+30%まで。</Text>
        </>
      ) : null}
    </Win>
  );
}

function Row({ on, onPress, title, sub, right, stars, disabled }: { on: boolean; onPress: () => void; title: string; sub: string; right?: string | null; stars?: number | null; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="radio" accessibilityState={{ selected: on, disabled }} style={[s.row, disabled && { opacity: 0.45 }]}>
      <View style={[s.ic, on && { borderColor: Colors.text, borderWidth: 2 }]}>
        {stars ? <Num style={{ fontSize: 13 }}>★{stars}</Num> : <Text style={{ fontSize: 10, color: Colors.textSub }}>{disabled ? '？' : '自動'}</Text>}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text, flexShrink: 1 }} numberOfLines={1}>
            {title}
          </Text>
          {on ? (
            <View style={s.tag}>
              <Text style={{ fontSize: 10, fontWeight: '700', color: '#fff' }}>装備中</Text>
            </View>
          ) : null}
        </View>
        <Text style={{ fontSize: 11, color: Colors.textSub, marginTop: 2 }} numberOfLines={2}>
          {sub}
        </Text>
      </View>
      {right ? <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.text }}>{right}</Text> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  note: { fontSize: 12, color: Colors.textSub, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.rule },
  ic: { ...plate, width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tag: { backgroundColor: Colors.text, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
});
