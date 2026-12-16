import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Hero } from '@/components/hero';
import { IconChevronRight } from '@/components/icons';
import { Card, EmptyCard, H2, ProgressBar, Segmented, cardStyle, fmtNum } from '@/components/ui';
import { Colors, FontSize, Space, tabular } from '@/constants/theme';
import { daysLeft, periodRange } from '@/lib/period';
import { useAsync } from '@/lib/use-async';

import { claimMission, loadMissions, type Mission, missionTitle, missionUnit, needXp } from './data';

const DAYS = ['月', '火', '水', '木', '金', '土', '日'];
type Tab = 'daily' | 'weekly' | 'monthly';

function resetText(tab: Tab) {
  const per = tab === 'daily' ? 'day' : tab === 'weekly' ? 'week' : 'month';
  const { end } = periodRange(per);
  const left = daysLeft(per);
  if (tab === 'daily') {
    const now = new Date(Date.now() + 9 * 3600_000);
    return `あと${24 - now.getUTCHours()}時間で入れ替わります`;
  }
  if (tab === 'weekly') return `月曜0時に入れ替わります（残り${left}日）`;
  return `${end.getUTCMonth() === 11 ? '1月1日' : `${end.getUTCMonth() + 2}月1日`}に入れ替わります（残り${left}日）`;
}

/** S-30 ミッション */
export function MissionsScreen() {
  const [tab, setTab] = useState<Tab>('weekly');
  const { data, error, refreshing, refresh, setData } = useAsync(loadMissions, []);
  const [levelUp, setLevelUp] = useState<number | null>(null);

  const claim = async (m: Mission) => {
    if (!data) return;
    try {
      await claimMission(m.id);
      // 画面をすぐ更新（サーバーの値は次の読み込みでそろう）
      let { level, xp } = data;
      xp += m.xp;
      while (xp >= needXp(level)) {
        xp -= needXp(level);
        level += 1;
        setLevelUp(level);
      }
      setData({
        ...data, level, xp, points: data.points + m.points,
        missions: data.missions.map((x) => (x.id === m.id ? { ...x, claimed: true } : x)),
      });
    } catch {
      refresh();
    }
  };

  const todayIdx = (periodRange('day').today.getUTCDay() + 6) % 7;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.brand} />}>
        <Text style={styles.h1} accessibilityRole="header">
          ミッション
        </Text>
        {error ? <EmptyCard title="読み込めませんでした" body="下に引っぱって読み込み直してください。" /> : null}
        {!data ? (
          !error && <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} />
        ) : (
          <>
            <Card style={{ gap: 14, padding: 18 }}>
              <View style={styles.levelRow}>
                <Hero style={styles.lvBadge} glow={false}>
                  <View accessible accessibilityLabel={`レベル${data.level}`} style={{ alignItems: 'center' }}>
                  <Text style={styles.lvSmall}>Lv.</Text>
                  <Text style={[styles.lvNum, tabular]}>{data.level}</Text>
                  </View>
                </Hero>
                <View style={{ flex: 1, gap: 8 }}>
                  <View style={styles.between}>
                    <Text style={styles.levelText}>
                      Lv.{data.level + 1} まであと {fmtNum(needXp(data.level) - data.xp)} XP
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ProgressBar ratio={data.xp / needXp(data.level)} height={10} />
                  </View>
                  <Text style={[styles.xpText, tabular]}>
                    {fmtNum(data.xp)} / {fmtNum(needXp(data.level))} XP
                  </Text>
                </View>
              </View>
              {levelUp ? (
                <Hero style={styles.levelUp}>
                  <Text style={styles.levelUpText} accessibilityLiveRegion="polite">レベルアップ！ Lv.{levelUp} になりました</Text>
                </Hero>
              ) : null}
              <View style={styles.pointsRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.brand} strokeWidth={2}>
                    <Circle cx={12} cy={12} r={9} />
                    <Path d="M12 7v10M9 10h6" strokeLinecap="round" />
                  </Svg>
                  <Text style={[styles.points, tabular]}>{fmtNum(data.points)} pt</Text>
                </View>
                <Pressable onPress={() => router.push('/me')} accessibilityRole="link" hitSlop={8} style={styles.link}>
                  <Text style={styles.linkText}>装飾と交換する</Text>
                  <IconChevronRight size={14} color={Colors.brand} strokeWidth={2.5} />
                </Pressable>
              </View>
            </Card>

            <Pressable onPress={() => router.push('/boss')} accessibilityRole="button" style={({ pressed }) => [cardStyle, styles.bossEntry, pressed && { opacity: 0.8 }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.bossEntryTitle}>今週の小ボスと地図のかけら</Text>
                <Text style={styles.bossEntrySub}>どこを走っても削れる近所のボスと、あなたの強さ</Text>
              </View>
              <IconChevronRight size={16} color={Colors.brand} strokeWidth={2.5} />
            </Pressable>

            <View style={{ gap: 8 }}>
              <H2 right={data.streak > 0 ? `${data.streak}日連続で走っています` : '今日走ると連続記録が始まります'}>今週の連続記録</H2>
              <View style={styles.weekRow}>
                {DAYS.map((d, i) => {
                  const done = data.week[i];
                  const today = i === todayIdx;
                  return (
                    <View key={d} style={styles.dayCol} accessible accessibilityLabel={`${d}曜日 ${done ? '走った' : '走っていない'}`}>
                      <View style={[styles.dayDot, { backgroundColor: done ? Colors.brand : 'transparent', borderColor: done ? Colors.brand : today ? Colors.text : Colors.line }]}>
                        {done ? (
                          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={Colors.onBrand} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M5 12.5l4.5 4.5L19 7.5" />
                          </Svg>
                        ) : null}
                      </View>
                      <Text style={[styles.dayLabel, { color: today ? Colors.text : Colors.textMuted }]}>{d}</Text>
                    </View>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 10 }}>
              <Segmented<Tab>
                items={[{ key: 'daily', label: '日替わり' }, { key: 'weekly', label: '週替わり' }, { key: 'monthly', label: '月替わり' }]}
                value={tab}
                onChange={setTab}
              />
              <Text style={styles.reset}>{resetText(tab)}</Text>
            </View>

            <View style={{ gap: 10 }}>
              {data.missions.filter((m) => m.cadence === tab).map((m) => (
                <MissionCard key={m.id} m={m} onClaim={() => claim(m)} />
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function MissionCard({ m, onClaim }: { m: Mission; onClaim: () => void }) {
  const done = m.progress >= m.target;
  const unit = missionUnit(m.code);
  const shown = Math.min(m.progress, m.target);
  const fmt = (v: number) => (unit === 'km' ? (Math.floor(v * 10) / 10).toFixed(1) : fmtNum(v));
  return (
    <View style={[cardStyle, styles.mCard, done && !m.claimed && { borderColor: Colors.brand }]}>
      <View style={styles.mTop}>
        <View style={{ gap: 4, flex: 1 }}>
          <Text style={styles.mTitle}>{missionTitle(m)}</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Text style={[styles.tagXp, tabular]}>+{m.xp} XP</Text>
            <Text style={[styles.tagPt, tabular]}>+{m.points} pt</Text>
          </View>
        </View>
        {done && !m.claimed ? (
          <Pressable onPress={onClaim} accessibilityRole="button" accessibilityLabel={`${missionTitle(m)}の報酬を受け取る`} style={styles.claim}>
            <Text style={styles.claimText}>受け取る</Text>
          </Pressable>
        ) : m.claimed ? (
          <Text style={styles.claimed}>受け取り済み</Text>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <ProgressBar ratio={shown / m.target} color={done ? Colors.brand : '#7FD1FF'} />
        <Text style={[styles.mProgress, tabular]}>
          {fmt(shown)} / {fmt(m.target)}
          {unit}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bossEntry: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 16 },
  bossEntryTitle: { fontSize: FontSize.body, fontWeight: '900', color: Colors.text },
  bossEntrySub: { fontSize: FontSize.small, color: Colors.textMuted },
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { paddingTop: 20, paddingHorizontal: Space.l, paddingBottom: Space.xl, gap: Space.l },
  h1: { fontSize: FontSize.h1, fontWeight: '800', color: Colors.text },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  lvBadge: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  lvSmall: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.onHero },
  lvNum: { fontSize: 28, fontWeight: '700', color: Colors.onHero, lineHeight: 30 },
  levelText: { fontSize: FontSize.body, fontWeight: '600', color: Colors.text },
  xpText: { fontSize: FontSize.small, color: Colors.textMuted, fontWeight: '600' },
  levelUp: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  levelUpText: { color: Colors.onHero, fontSize: 14, fontWeight: '800' },
  pointsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: Colors.track, paddingTop: 12 },
  points: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.text },
  link: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkText: { fontSize: FontSize.small, fontWeight: '600', color: Colors.brand },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { flex: 1, alignItems: 'center', gap: 6 },
  dayDot: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dayLabel: { fontSize: FontSize.tiny, fontWeight: '600' },
  reset: { fontSize: FontSize.small, color: Colors.textMuted },
  mCard: { borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  mTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  mTitle: { fontSize: FontSize.body, fontWeight: '600', color: Colors.text },
  tagXp: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.brand, backgroundColor: 'rgba(43,196,169,0.16)', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  tagPt: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.textSub, backgroundColor: Colors.track, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  claim: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.brand, justifyContent: 'center' },
  claimText: { color: Colors.onBrand, fontSize: 14, fontWeight: '800' },
  claimed: { height: 40, lineHeight: 40, fontSize: FontSize.small, fontWeight: '600', color: Colors.up },
  mProgress: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textSub, minWidth: 84, textAlign: 'right' },
});
