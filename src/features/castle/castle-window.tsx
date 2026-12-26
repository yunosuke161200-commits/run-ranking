import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Btn, Cap, Face, GIcon, Hp, Num, Tile, Win, plate } from '@/components/gui';
import { Colors } from '@/constants/theme';

import { CASTLE, ELEMENT_COLOR, type Mark } from './data';

const ring = (c: string, on: boolean) => ({ borderColor: on ? '#F2C14E' : 'transparent' });

/** 弱点の丸（効くものに金の照準リング） */
function Chip({ t, color, good, bad, onPress }: { t: string; color: string; good?: boolean; bad?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${t}${good ? '、よく効く' : bad ? '、効きにくい' : ''}`} style={[s.chip, ring(color, !!good), { opacity: bad ? 0.45 : 1 }]}>
      <View style={[s.chipIn, { backgroundColor: color }]}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{t}</Text>
      </View>
    </Pressable>
  );
}

function useCountdown() {
  const [sec, setSec] = useState(4 * 3600 + 12 * 60);
  useEffect(() => {
    const t = setInterval(() => setSec((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

/**
 * 城レイドの窓（試作 v2）。ゲージ1本＋目盛り＋宝箱、今日走った人数、今週のチーム、「挑む」で討伐中の画面へ。
 */
export function CastleWindowScreen() {
  const c = CASTLE;
  const ratio = c.damage / c.hp;
  const left = useCountdown();
  const [mark, setMark] = useState<Mark | null>(null);
  const [info, setInfo] = useState<'attack' | 'element' | null>(null);
  const [first, ...rest] = c.teams;

  return (
    <Win title={c.name}>
      <View style={{ alignItems: 'center' }}>
        <View style={s.bview}>
          <Face color="#6B6670" label="石垣" size={120} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.text }}>{c.boss}</Text>
          <Text style={{ fontSize: 13, color: '#A87B0C', letterSpacing: 1 }}>{'★'.repeat(c.stars)}</Text>
        </View>
        <Text style={{ fontSize: 12, color: Colors.textSub, marginTop: 2 }}>
          今日ここを走った人 <Num style={{ fontSize: 12 }}>{c.runnersToday}</Num>人 ・ 復活まで <Num style={{ fontSize: 12 }}>{left}</Num>（毎日{c.resetAt}）
        </Text>
        <Text style={{ fontSize: 10, color: Colors.textFaint, marginTop: 2 }}>ボスの絵は仮です</Text>
      </View>

      <View style={s.weak}>
        <Cap style={{ fontWeight: '700' }}>弱点</Cap>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Chip t="斬" color="#5a5060" bad onPress={() => setInfo('attack')} />
          <Chip t="打" color="#5a5060" good onPress={() => setInfo('attack')} />
          <Chip t="射" color="#5a5060" bad onPress={() => setInfo('attack')} />
          <Chip t="魔" color="#5a5060" onPress={() => setInfo('attack')} />
          <View style={{ width: 1, height: 28, backgroundColor: Colors.rule, marginHorizontal: 4 }} />
          <Chip t={c.weakElement} color={ELEMENT_COLOR[c.weakElement]} good onPress={() => setInfo('element')} />
        </View>
      </View>
      {info ? (
        <View style={s.pop}>
          {info === 'attack' ? (
            <Text style={s.popT}>金の照準が付いた「打」がよく効きます。斬と射は効きにくく、魔はふつう。攻撃タイプは武器で決まり、2つ持つ武器は効く方で判定されます。</Text>
          ) : (
            <Text style={s.popT}>草の武器が効きます。属性は5すくみ（水→炎→草→地→雷→水）。矢印の先の属性に強い。</Text>
          )}
          <Btn sm label="とじる" onPress={() => setInfo(null)} style={{ alignSelf: 'center', marginTop: 8 }} />
        </View>
      ) : null}

      <View style={{ marginTop: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Cap style={{ fontWeight: '700' }}>今日みんなで削ったダメージ</Cap>
          <Text>
            <Num style={{ fontSize: 20 }}>{c.damage.toLocaleString('ja-JP')}</Num>
            <Text style={{ fontSize: 11, color: Colors.textSub }}> / {c.hp.toLocaleString('ja-JP')}</Text>
          </Text>
        </View>
        <View style={{ marginTop: 8, marginHorizontal: 12 }}>
          <Hp ratio={ratio} height={14} />
          <View style={s.track}>
            {c.marks.map((m) => {
              const got = ratio * 100 >= m.pct;
              return (
                <Pressable key={m.pct} onPress={() => setMark(m)} accessibilityRole="button" accessibilityLabel={`${m.label}の宝箱${got ? '、届いた' : ''}`} style={[s.mk, { left: `${m.pct}%` }]} hitSlop={6}>
                  <View style={[s.tick]} />
                  <View style={[s.box, m.pct === 100 && { width: 26, height: 20 }, got && s.boxGot]}>
                    <View style={s.lock} />
                  </View>
                  {m.pct === 50 || m.pct === 100 ? <Text style={s.mkT}>{m.label}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
      {mark ? (
        <View style={s.pop}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: Colors.text, textAlign: 'center' }}>{mark.pct === 100 ? '討伐の宝箱' : `${mark.label}の宝箱`}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
            {mark.rewards.map((r) => (
              <View key={r} style={s.rw}>
                <Text style={{ fontSize: 12, color: Colors.text, fontWeight: '700' }}>{r}</Text>
              </View>
            ))}
          </View>
          <Text style={[s.popT, { textAlign: 'center', marginTop: 8 }]}>
            {ratio * 100 >= mark.pct ? '届いたので、1km以上走るとすぐ受け取れます（あとから走った人も同じ）' : `まだ届いていません（${mark.pct}%）`}
          </Text>
          <Btn sm label="とじる" onPress={() => setMark(null)} style={{ alignSelf: 'center', marginTop: 8 }} />
        </View>
      ) : null}

      <View style={s.rule} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Cap style={{ fontWeight: '700' }}>今週のチーム</Cap>
        <Cap>削ったダメージの合計</Cap>
      </View>
      <View style={s.first}>
        <GIcon.crown size={22} />
        <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: Colors.text }} numberOfLines={1}>{first.name}</Text>
        <Num style={{ fontSize: 15 }}>{first.value.toLocaleString('ja-JP')}</Num>
      </View>
      {rest.map((t, i) => (
        <View key={t.name} style={[s.row, t.me && { backgroundColor: '#F2E7C8' }]}>
          <Num style={{ width: 18, fontSize: 13 }}>{i + 2}</Num>
          <Text style={{ flex: 1, fontSize: 13, color: Colors.text, fontWeight: t.me ? '700' : '500' }} numberOfLines={1}>{t.name}</Text>
          <Num style={{ fontSize: 13 }}>{t.value.toLocaleString('ja-JP')}</Num>
        </View>
      ))}

      <Tile onPress={() => router.push('/boss/hunt')} style={{ marginTop: 16, backgroundColor: Colors.text, borderColor: Colors.text, justifyContent: 'center' }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: '#fff' }}>挑む</Text>
      </Tile>
      <Text style={{ fontSize: 11, color: Colors.textSub, textAlign: 'center', marginTop: 6 }}>1km以上走ると、届いている宝箱をすぐ受け取れます</Text>
    </Win>
  );
}

const s = StyleSheet.create({
  bview: { height: 150, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  weak: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  chip: { width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  chipIn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pop: { ...plate, borderRadius: 14, padding: 12, marginTop: 10 },
  popT: { fontSize: 12, color: Colors.textSub, lineHeight: 18 },
  track: { height: 50, marginTop: 4 },
  mk: { position: 'absolute', top: 0, width: 0, alignItems: 'center', overflow: 'visible' },
  tick: { position: 'absolute', top: -18, width: 2, height: 14, backgroundColor: Colors.card, marginLeft: -1 },
  box: { width: 20, height: 15, borderRadius: 3, borderWidth: 1.5, borderColor: Colors.text, backgroundColor: '#B9A27A', opacity: 0.6, alignItems: 'center' },
  boxGot: { backgroundColor: '#F2C14E', opacity: 1 },
  lock: { width: 4, height: 5, backgroundColor: '#fff', marginTop: 4, borderRadius: 1 },
  mkT: { fontSize: 10, color: Colors.textSub, marginTop: 2, width: 60, textAlign: 'center' },
  rw: { ...plate, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  rule: { height: 1, backgroundColor: Colors.rule, marginVertical: 14 },
  first: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F3E2B4', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
});
