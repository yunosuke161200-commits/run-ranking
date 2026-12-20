import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Btn, GIcon, Hp, Num, plate } from '@/components/gui';
import { fmtNum } from '@/components/ui';
import { Colors, Line } from '@/constants/theme';
import { daysLeft, periodRange } from '@/lib/period';
import { useAsync } from '@/lib/use-async';

import { claimMission, loadMissions, type Mission, missionTitle, missionUnit, needXp } from './data';

const DAYS = ['月', '火', '水', '木', '金', '土', '日'];
type Cad = Mission['cadence'];
const SECTION: Record<Cad, string> = { daily: '今日のミッション', weekly: '今週のミッション', monthly: '今月のミッション' };

function resetText(c: Cad) {
  if (c === 'daily') {
    const now = new Date(Date.now() + 9 * 3600_000);
    return `あと${24 - now.getUTCHours()}時間で更新`;
  }
  if (c === 'weekly') return '月曜リセット';
  return `残り${daysLeft('month')}日`;
}

function Check({ on, size = 26 }: { on: boolean; size?: number }) {
  return (
    <View style={[s.check, { width: size, height: size, borderRadius: size / 2 }, on && { backgroundColor: Colors.text, borderColor: Colors.text }]}>
      {on ? (
        <Svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M5 12.5l4.5 4.5L19 7.5" />
        </Svg>
      ) : null}
    </View>
  );
}

/** ミッション（地図の上のウィンドウ）。ログインボーナスと、今日・今週・今月のミッション */
export function MissionsScreen() {
  const { data, error, refreshing, refresh, setData } = useAsync(loadMissions, []);
  const [levelUp, setLevelUp] = useState<number | null>(null);

  const claim = async (m: Mission) => {
    if (!data) return;
    try {
      await claimMission(m.id);
      let { level, xp } = data;
      xp += m.xp;
      while (xp >= needXp(level)) {
        xp -= needXp(level);
        level += 1;
        setLevelUp(level);
      }
      setData({ ...data, level, xp, points: data.points + m.points, missions: data.missions.map((x) => (x.id === m.id ? { ...x, claimed: true } : x)) });
    } catch {
      refresh();
    }
  };
  const todayIdx = (periodRange('day').today.getUTCDay() + 6) % 7;

  return (
    <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text} />}>
      {error ? <Text style={s.note}>読み込めませんでした。下に引っぱって読み込み直してください。</Text> : null}
      {!data ? (
        !error && <ActivityIndicator color={Colors.text} style={{ marginTop: 32 }} />
      ) : (
        <>
          <View style={[plate, s.bonus]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: Colors.text, flex: 1 }}>今週のログインボーナス</Text>
              <View style={s.soonTag}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: Colors.text }}>準備中</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
              {DAYS.map((d, i) => (
                <View key={d} style={{ alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: 11, color: i === todayIdx ? Colors.text : Colors.textSub, fontWeight: i === todayIdx ? '700' : '400' }}>{d}</Text>
                  <View style={[s.stamp, i === todayIdx && { borderColor: Colors.text, borderWidth: 2 }]}>
                    {i === 6 ? <GIcon.box size={16} color={Colors.textSub} /> : <Text style={{ fontSize: 11, color: Colors.textSub }}>{i % 3 === 2 ? 10 : 5}</Text>}
                  </View>
                </View>
              ))}
            </View>
            <Text style={[s.note, { marginTop: 8 }]}>休んでも日数は貯まります。7日目は宝箱。（いま作っているところです）</Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 16 }}>
            <Text style={{ fontSize: 12, color: Colors.textSub }}>Lv</Text>
            <Num style={{ fontSize: 20 }}>{data.level}</Num>
            <View style={{ flex: 1 }} />
            <Text style={{ fontSize: 11, color: Colors.textSub }}>
              次のLvまで <Num style={{ fontSize: 13 }}>{fmtNum(needXp(data.level) - data.xp)}</Num> XP ・ コイン <Num style={{ fontSize: 13 }}>{fmtNum(data.points)}</Num>
            </Text>
          </View>
          <Hp ratio={data.xp / needXp(data.level)} style={{ marginTop: 6 }} />
          {levelUp ? <Text style={[s.note, { color: Colors.text, fontWeight: '700', marginTop: 6 }]} accessibilityLiveRegion="polite">レベルアップ！ Lv.{levelUp} になりました</Text> : null}

          {(['daily', 'weekly', 'monthly'] as Cad[]).map((c) => {
            const ms = data.missions.filter((m) => m.cadence === c);
            if (!ms.length) return null;
            return (
              <View key={c} style={{ marginTop: 18 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.textSub }}>{SECTION[c]}</Text>
                  <Text style={{ fontSize: 11, color: Colors.textSub }}>{resetText(c)}</Text>
                </View>
                {ms.map((m) => (
                  <Row key={m.id} m={m} onClaim={() => claim(m)} />
                ))}
              </View>
            );
          })}
          <Text style={[s.note, { textAlign: 'center', marginTop: 16 }]}>達成したら「受け取る」で、XPとコインが入ります。</Text>
        </>
      )}
    </ScrollView>
  );
}

function Row({ m, onClaim }: { m: Mission; onClaim: () => void }) {
  const done = m.progress >= m.target;
  const unit = missionUnit(m.code);
  const shown = Math.min(m.progress, m.target);
  const fmt = (v: number) => (unit === 'km' ? (Math.floor(v * 10) / 10).toFixed(1) : fmtNum(v));
  return (
    <View style={s.row}>
      <Check on={m.claimed} />
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: m.claimed ? Colors.textSub : Colors.text }}>{missionTitle(m)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Hp ratio={shown / m.target} height={4} style={{ flex: 1 }} />
          <Text style={{ fontSize: 11, color: Colors.textSub }}>
            {fmt(shown)} / {fmt(m.target)} {unit}
          </Text>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', minWidth: 64 }}>
        {done && !m.claimed ? (
          <Btn sm pri label="受け取る" onPress={onClaim} style={{ minHeight: 34, paddingHorizontal: 12 }} />
        ) : (
          <Text>
            <Num style={{ fontSize: 15 }}>+{m.points}</Num>
            <Text style={{ fontSize: 10, color: Colors.text }}>pt</Text>
          </Text>
        )}
        <Text style={{ fontSize: 10, color: Colors.textSub }}>+{m.xp} XP</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  content: { padding: 18, paddingBottom: 28 },
  note: { fontSize: 12, color: Colors.textSub, lineHeight: 18 },
  bonus: { borderRadius: 16, padding: 14 },
  soonTag: { borderWidth: 1, borderColor: Colors.text, borderRadius: 4, paddingHorizontal: 5 },
  stamp: { width: 34, height: 34, borderRadius: 17, borderWidth: Line, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  check: { borderWidth: Line, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, borderBottomWidth: 1, borderBottomColor: Colors.rule, paddingVertical: 8 },
});
