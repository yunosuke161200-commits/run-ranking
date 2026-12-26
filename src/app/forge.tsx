import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Btn, Cap, GIcon, Num, plate, Win } from '@/components/gui';
import { Colors } from '@/constants/theme';
import { BRANCH_STARS, KIND_LABEL, type Branch, type WeaponKind, WEAPONS, type Weapon } from '@/features/forge/master';

/** 工房（武器）。ハムリンの剣を開くと、属性ハムの剣へ枝分かれする派生ツリーが出る */
export default function ForgeWindow() {
  const [open, setOpen] = useState<Weapon | null>(null);
  const kinds = (Object.keys(KIND_LABEL) as WeaponKind[]).filter((k) => WEAPONS.some((w) => w.kind === k));
  if (open) return <Tree weapon={open} onBack={() => setOpen(null)} />;
  return (
    <Win title="工房">
      {kinds.map((k) => (
        <View key={k}>
          <Cap>{KIND_LABEL[k]}</Cap>
          {WEAPONS.filter((w) => w.kind === k).map((w) => (
            <Pressable key={w.id} onPress={() => (w.branches ? setOpen(w) : undefined)} disabled={!w.branches} accessibilityRole="button" style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={s.t}>{w.name}</Text>
                <Text style={s.sub}>{w.branches ? `強化 ★${w.stars}／${w.maxStars}・ここから派生できる` : `${w.from}の素材で作る`}</Text>
              </View>
              {w.branches ? <Text style={s.badge}>派生 {w.branches.length}</Text> : null}
            </Pressable>
          ))}
        </View>
      ))}
      <Text style={s.note}>ほかの武器（ハンマー・槍・弓・杖）と防具は、準備ができしだい追加します。</Text>
    </Win>
  );
}

function Tree({ weapon, onBack }: { weapon: Weapon; onBack: () => void }) {
  const branches = weapon.branches ?? [];
  const [sel, setSel] = useState<Branch>(branches[0]);
  const ok = sel.costs.every((c) => c.have >= c.need);
  return (
    <Win
      title={weapon.name}
      onBack={onBack}
      footer={<Btn pri label="この剣に派生させる" disabled={!ok} onPress={() => undefined} />}>
      <View style={[plate, s.tree]}>
        <View style={s.root}>
          <Text style={s.t}>{weapon.name}</Text>
          <View style={s.stars}>
            {Array.from({ length: weapon.maxStars ?? 5 }, (_, i) => (
              <View key={i} style={[s.dot, i < (weapon.stars ?? 0) && { backgroundColor: Colors.text }]} />
            ))}
          </View>
        </View>
        <View style={s.stem} />
        <View style={s.rail} />
        <View style={s.branches}>
          {branches.map((b) => {
            const on = b.id === sel.id;
            return (
              <Pressable key={b.id} onPress={() => setSel(b)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.node, on && s.nodeOn]}>
                <Text style={{ fontSize: 20 }}>{b.icon}</Text>
                <Text style={s.nodeT}>{b.element}の剣</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={s.note}>★{BRANCH_STARS}まで強化すると派生できます</Text>
      </View>
      <View style={[plate, s.det]}>
        <Text style={s.t}>{sel.icon} {sel.name}</Text>
        <Text style={s.sub}>ハムリンの剣を ★{BRANCH_STARS} にして、{sel.element}のハムの素材を集めると派生できます。派生すると、元のハムリンの剣は使われてなくなります。もう1本ほしいときは、ハムリンの剣をまた作ってください（ハムリン系の共通素材はボスを倒すと落ちます）。</Text>
        {sel.costs.map((c) => (
          <View key={c.label} style={s.mat}>
            <Text style={{ fontSize: 13, color: Colors.text }}>{c.label}</Text>
            <Num style={[{ fontSize: 13 }, c.have < c.need && { color: Colors.down }]}>{c.have} / {c.need}</Num>
          </View>
        ))}
        <Text style={s.note}>数は仮です。素材の持ち数は見本です。</Text>
      </View>
    </Win>
  );
}

const s = StyleSheet.create({
  row: { ...plate, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  t: { fontSize: 15, fontWeight: '700', color: Colors.text },
  sub: { fontSize: 11, color: Colors.textSub, marginTop: 2, lineHeight: 16 },
  badge: { fontSize: 10, color: Colors.text, borderWidth: 1.5, borderColor: Colors.text, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  note: { fontSize: 10, color: Colors.textFaint, textAlign: 'center', marginTop: 8 },
  tree: { borderRadius: 14, padding: 12, marginBottom: 10 },
  root: { alignSelf: 'center', alignItems: 'center', ...plate, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 8 },
  stars: { flexDirection: 'row', gap: 3, marginTop: 4 },
  dot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: Colors.text },
  stem: { width: 1.5, height: 14, backgroundColor: Colors.line, alignSelf: 'center' },
  rail: { height: 1.5, backgroundColor: Colors.line, marginHorizontal: 34 },
  branches: { flexDirection: 'row', gap: 4, marginTop: 10 },
  node: { ...plate, flex: 1, borderRadius: 12, paddingVertical: 8, alignItems: 'center' },
  nodeOn: { borderColor: Colors.text, borderWidth: 2.5 },
  nodeT: { fontSize: 10, fontWeight: '700', color: Colors.text, marginTop: 2 },
  det: { borderRadius: 14, padding: 12, borderColor: Colors.text },
  mat: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.rule },
});
