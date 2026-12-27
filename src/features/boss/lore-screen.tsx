import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Cap, Win, plate } from '@/components/gui';
import { Colors } from '@/constants/theme';

import { GROUPS, LORE, WEAPON_TYPES } from './lore';

const ART = [null, require('../../../assets/images/weapons/galgo.jpg'), require('../../../assets/images/weapons/kel.jpg'), require('../../../assets/images/weapons/pofon.jpg'), require('../../../assets/images/weapons/valz.jpg')];

/** ボスの名前と設定、武器の一覧（試作）。工房（作る・派生）は別画面 */
export function LoreScreen() {
  return (
    <Win title="ボスと武器（試作）">
      <Text style={s.lead}>12-26 に決まった名前と設定の見本です。絵がまだ無いボスは名前だけ。</Text>
      {GROUPS.map((gname) => (
        <View key={gname} style={{ marginTop: 14 }}>
          <Cap style={{ fontWeight: '700' }}>{gname}</Cap>
          {LORE.filter((l) => l.group === gname).map((l) => (
            <View key={l.name} style={s.card}>
              {l.art ? <Image source={ART[l.art]} style={s.art} contentFit="cover" /> : null}
              <View style={{ flex: 1 }}>
                <Text style={s.name}>
                  {l.title ? <Text style={s.title}>{l.title} </Text> : null}
                  {l.name}
                </Text>
                <Text style={s.meta}>{[l.element && `属性：${l.element}`, l.rarity].filter(Boolean).join(' ・ ')}</Text>
                {l.note ? <Text style={s.note}>{l.note}</Text> : null}
                {l.weapons ? <Text style={s.wp}>作れる装備：{l.weapons.join('、')}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      ))}
      <View style={{ marginTop: 18 }}>
        <Cap style={{ fontWeight: '700' }}>武器の種類（6種）</Cap>
        <View style={s.wgrid}>
          {WEAPON_TYPES.map((w) => (
            <View key={w.t} style={s.w}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: Colors.text }}>{w.t}</Text>
              <Text style={{ fontSize: 11, color: Colors.textSub }}>{w.a}</Text>
            </View>
          ))}
        </View>
        <Text style={s.note}>攻撃タイプは武器で決まり、2つ持つ武器は効く方で判定されます。防具は5部位そろいでシリーズスキル。武器の派生（枝分かれ）は工房の画面で見られます。</Text>
      </View>
    </Win>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 12, color: Colors.textSub },
  card: { ...plate, borderRadius: 14, padding: 10, marginTop: 8, flexDirection: 'row', gap: 10 },
  art: { width: 64, height: 64, borderRadius: 12 },
  name: { fontSize: 15, fontWeight: '700', color: Colors.text },
  title: { fontSize: 11, color: Colors.textSub, fontWeight: '600' },
  meta: { fontSize: 11, color: Colors.textSub },
  note: { fontSize: 12, color: Colors.text, marginTop: 3, lineHeight: 18 },
  wp: { fontSize: 11, color: Colors.textSub, marginTop: 3 },
  wgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  w: { ...plate, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, alignItems: 'center', minWidth: 80 },
});
