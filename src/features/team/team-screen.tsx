import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Hero } from '@/components/hero';
import { Avatar } from '@/components/avatar';
import { IconChevronRight, IconCrown } from '@/components/icons';
import { Term } from '@/components/term';
import { Card, EmptyCard, H2, PrimaryButton, Segmented, cardStyle, fmtNum } from '@/components/ui';
import { Colors, FontSize, MinTouch, Radius, Space, tabular } from '@/constants/theme';
import { daysLeftUntil } from '@/lib/period';
import { useAsync } from '@/lib/use-async';
import { loadTeamRanking, recommendTeams } from '@/features/teams/data';
import { TeamBadges, TeamMark } from '@/features/teams/parts';

import { ContributionView, NationalView } from './contribution-view';
import { EventsSection } from './events';
import { createLeague, fmtSegTime, loadMyLeagues, loadOverview, type Overview } from './data';

const daysLeft = daysLeftUntil;
const ROLE: Record<string, string> = { owner: 'あなたは作成者', admin: 'あなたは管理者', member: 'メンバー' };

/** S-40／S-41 チーム（参加中のリーグ） */
export function TeamScreen() {
  const leagues = useAsync(loadMyLeagues, []);
  const [selected, setSelected] = useState<string | null>(null);
  const id = selected ?? leagues.data?.[0]?.id ?? null;
  const ov = useAsync(() => (id ? loadOverview(id) : Promise.resolve(null)), [id]);

  const refresh = async () => {
    await Promise.all([leagues.refresh(), ov.refresh()]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={leagues.refreshing || ov.refreshing} onRefresh={refresh} tintColor={Colors.brand} />}>
        {leagues.data && leagues.data.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Space.s }}>
            {leagues.data.map((l) => {
              const on = l.id === id;
              return (
                <Pressable key={l.id} onPress={() => setSelected(l.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && { color: Colors.brand }]}>{l.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {leagues.error || ov.error ? <EmptyCard title="読み込めませんでした" body="下に引っぱって読み込み直してください。" /> : null}
        {!leagues.data ? (
          <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} />
        ) : leagues.data.length === 0 ? (
          <NoTeam onCreated={(newId) => { setSelected(newId); leagues.reload(); }} />
        ) : ov.data ? (
          <TeamPage o={ov.data} />
        ) : (
          <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

type TeamTab = 'contrib' | 'act' | 'nat';

function TeamPage({ o }: { o: Overview }) {
  const [tab, setTab] = useState<TeamTab>('contrib');
  const [avg, setAvg] = useState(o.battle?.metric !== 'sum');
  const invite = () => {
    const url = Linking.createURL(`join/${o.league.invite_code}`);
    Share.share({ message: `ランニングチーム「${o.league.name}」に参加しよう。招待コード ${o.league.invite_code}\n${url}` });
  };
  const isAdmin = o.league.my_role !== 'member';

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <View style={styles.teamIcon}>
          <Svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="#7FD1FF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" />
            <Path d="M12 3l3 6H9z" />
          </Svg>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.teamName} accessibilityRole="header">
            {o.league.name}
          </Text>
          <Text style={styles.sub}>{[o.league.area, `メンバー${o.league.member_count}人`, ROLE[o.league.my_role]].filter(Boolean).join('・')}</Text>
        </View>
      </View>
      {o.league.description ? <Text style={styles.desc}>{o.league.description}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={invite} accessibilityRole="button" style={styles.inviteBtn}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={Colors.onBrand} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
            <Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
          </Svg>
          <Text style={styles.inviteText}>招待リンクを送る</Text>
        </Pressable>
        {isAdmin ? (
          <Pressable accessibilityRole="button" accessibilityLabel="管理者メニュー" style={styles.adminBtn} onPress={() => router.push({ pathname: '/admin', params: { league: o.league.id } })}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.text} strokeWidth={2} strokeLinecap="round">
              <Path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
              <Circle cx={16} cy={7} r={2} />
              <Circle cx={10} cy={17} r={2} />
            </Svg>
          </Pressable>
        ) : null}
      </View>

      <Segmented<TeamTab>
        items={[{ key: 'contrib', label: '貢献' }, { key: 'act', label: 'チームの活動' }, { key: 'nat', label: '全国' }]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'contrib' ? <ContributionView leagueId={o.league.id} isAdmin={isAdmin} /> : null}
      {tab === 'nat' ? <NationalView leagueId={o.league.id} /> : null}
      {tab === 'act' ? (
        <>
          <TeamRankLink leagueId={o.league.id} />

          {o.goal ? <GoalCard g={o.goal} /> : null}

          <EventsSection leagueId={o.league.id} />

          {o.battle ? (
            <Card style={{ gap: 12 }}>
              <H2 right={`${o.battle.ends_on.slice(5).replace('-', '/').replace(/^0/, '')}まで・残り${daysLeft(o.battle.ends_on)}日`}>{o.battle.name}</H2>
              <Segmented<boolean> compact items={[{ key: true, label: '1人あたり平均' }, { key: false, label: '合計距離' }]} value={avg} onChange={setAvg} />
              {(() => {
                const vals = o.battle!.teams.map((t) => (avg ? t.total_km / Math.max(t.members, 1) : t.total_km));
                const max = Math.max(...vals, 0.001);
                return o.battle!.teams.map((t, i) => (
                  <View key={t.name} style={{ gap: 6 }}>
                    <View style={styles.between}>
                      <Text style={[styles.teamRowName, { color: t.color }]}>
                        {t.name}
                        <Text style={styles.teamNote}> {t.mine ? `あなたのチーム・${t.members}人` : `${t.members}人`}</Text>
                      </Text>
                      <Text style={[styles.teamVal, tabular]}>{vals[i].toFixed(1)}km</Text>
                    </View>
                    <View style={styles.track}>
                      <View style={{ height: '100%', width: `${(vals[i] / max) * 100}%`, backgroundColor: t.color, borderRadius: 6 }} />
                    </View>
                  </View>
                ));
              })()}
              <Text style={styles.note}>
                {o.battle.metric === 'avg'
                  ? `この対抗戦は「1人あたり平均」で勝敗を決めます。勝ったチームの全員に ${o.battle.win_points}pt`
                  : `この対抗戦は「合計距離」で勝敗を決めます。勝ったチームの全員に ${o.battle.win_points}pt`}
              </Text>
            </Card>
          ) : null}

          <View style={{ gap: 8 }}>
            <H2 right={<Term k="segment" />}>区間と区間王</H2>
            {o.segments.length === 0 ? (
              <EmptyCard title="区間はまだありません" body={isAdmin ? '管理者メニューから、よく走るコースを区間として登録できます。' : '管理者が区間を登録すると、ここで速さを競えます。'} />
            ) : (
              <View style={[cardStyle, { borderRadius: 16, overflow: 'hidden' }]}>
                {o.segments.map((s, i) => (
                  <Pressable
                    key={s.id}
                    onPress={() => router.push({ pathname: '/segment/[id]', params: { id: s.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.name}の順位表を開く`}
                    style={[styles.segRow, i > 0 && { borderTopWidth: 1, borderTopColor: Colors.track }]}>
                    <IconCrown width={22} height={16} color={Colors.gold} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.segName}>{s.name}</Text>
                      <Text style={styles.segSub}>
                        {s.king ? `区間王 ${s.king.name}` : 'まだ誰も走っていません'}
                        {s.mine ? `・あなたは${s.mine.rank}位 ${fmtSegTime(s.mine.time)}` : ''}
                      </Text>
                    </View>
                    <Text style={[styles.segTime, tabular]}>{s.king ? fmtSegTime(s.king.time) : '—'}</Text>
                    <IconChevronRight color={Colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {o.checkpoint ? (
            <View style={[cardStyle, styles.spot]}>
              <View style={styles.spotIcon}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.onBrand} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11z" />
                  <Circle cx={12} cy={10} r={2} />
                </Svg>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.segName}>今月のスポット：{o.checkpoint.name}</Text>
                  <Term k="spot" />
                </View>
                <Text style={styles.note}>
                  通ると +{o.checkpoint.bonus_points}pt・{o.checkpoint.visitors}人が通過済み{o.checkpoint.visited ? '（あなたも済み）' : ''}
                </Text>
              </View>
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            <H2
              right={
                <Pressable onPress={() => router.push('/ranking')} accessibilityRole="link" hitSlop={8}>
                  <Text style={styles.link}>ランキングで見る</Text>
                </Pressable>
              }>
              メンバー
            </H2>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingRight: 8 }} accessible accessibilityLabel={`メンバー ${o.members.map((m) => m.name).join('、')}`}>
              {o.members.map((m) => (
                <View key={m.id} style={{ marginRight: -8 }}>
                  <Avatar name={m.name} size={38} colorIndex={m.avatar_color} url={m.avatar_url} ring={Colors.card} ringWidth={3} />
                </View>
              ))}
            </View>
          </View>
        </>
      ) : null}
    </>
  );
}

/** アプリ全体のチーム順位への入口 */
function TeamRankLink({ leagueId }: { leagueId: string }) {
  const q = useAsync(() => loadTeamRanking('week'), []);
  const me = q.data?.find((r) => r.id === leagueId);
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Pressable onPress={() => router.push({ pathname: '/teams', params: { tab: 'ranking' } })} accessibilityRole="button" style={styles.linkCard}>
        <Text style={styles.linkCaption}>全体のチーム順位</Text>
        <Text style={[styles.linkValue, tabular]}>{me ? `${me.rank}位` : '—'}<Text style={styles.linkUnit}>{me ? ` ／${q.data!.length}` : ''}</Text></Text>
      </Pressable>
      <Pressable onPress={() => router.push('/teams')} accessibilityRole="button" style={styles.linkCard}>
        <Text style={styles.linkCaption}>ほかのチーム</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={styles.linkValueSm}>探す</Text>
          <IconChevronRight color={Colors.text} />
        </View>
      </Pressable>
    </View>
  );
}

/** チーム未所属のとき：おすすめのチームと、探す入口 */
function FindTeams() {
  const q = useAsync(recommendTeams, []);
  return (
    <Card style={{ gap: 12 }}>
      <H2>
        あなたに合いそうなチーム
      </H2>
      {(q.data ?? []).map((t) => (
        <Pressable key={t.id} onPress={() => router.push({ pathname: '/teams/[id]', params: { id: t.id } })} accessibilityRole="button" style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <TeamMark id={t.id} name={t.name} size={44} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.segName} numberOfLines={1}>{t.name}</Text>
            <TeamBadges t={t} showJoin={false} />
          </View>
          <IconChevronRight color={Colors.textMuted} />
        </Pressable>
      ))}
      <PrimaryButton label="チームを探す" onPress={() => router.push('/teams')} />
    </Card>
  );
}

const GOAL_COLORS = ['#FFB4D2', '#7FD1FF', '#FFC48A'];

function GoalCard({ g }: { g: NonNullable<Overview['goal']> }) {
  const unit = g.metric === 'distance' ? 'km' : g.metric === 'elevation' ? 'm' : '回';
  const total = g.contributions.reduce((a, c) => a + Number(c.value), 0);
  // 上位3人（あなたは必ずティール）と「ほか」に分ける
  const top = g.contributions.slice(0, 3);
  const me = g.contributions.find((c) => c.is_me);
  if (me && !top.includes(me)) top.splice(2, 1, me);
  const others = g.contributions.filter((c) => !top.includes(c));
  let ci = 0;
  const parts = [
    ...top.map((c) => ({ label: c.is_me ? 'あなた' : c.name, value: Number(c.value), color: c.is_me ? Colors.brand : GOAL_COLORS[ci++] })),
    ...(others.length ? [{ label: `ほか${others.length}人`, value: others.reduce((a, c) => a + Number(c.value), 0), color: '#535353' }] : []),
  ];
  const denom = Math.max(g.target, total);
  return (
    <Card style={{ gap: 12 }}>
      <H2 right={`残り${daysLeft(g.ends_on)}日`}>{g.title}</H2>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        <Text style={[styles.goalBig, tabular]}>{fmtNum(total)}</Text>
        <Text style={[styles.goalSub, tabular]}>
          / {fmtNum(g.target)} {unit} をチーム全員で
        </Text>
      </View>
      <View style={styles.goalBar} accessible accessibilityLabel={`達成 ${Math.round((total / g.target) * 100)}%`}>
        {parts.map((p) => (
          <View key={p.label} style={{ width: `${(p.value / denom) * 100}%`, backgroundColor: p.color }} />
        ))}
      </View>
      <View style={styles.legend}>
        {parts.map((p) => (
          <View key={p.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: p.color }} />
            <Text style={styles.legendText}>
              {p.label} {fmtNum(p.value)}
              {unit}
            </Text>
          </View>
        ))}
      </View>
      {total >= g.target ? (
        <Text style={[styles.note, { color: Colors.brand, fontWeight: '700' }]}>達成しました。全員に {g.reward_points}pt が入りました</Text>
      ) : total >= g.target * 0.8 ? (
        <Hero style={styles.push} glow={false}>
          <Text style={styles.pushTitle}>
            あと {fmtNum(g.target - total)}
            {unit}で全員に {g.reward_points}pt
          </Text>
          <Text style={styles.pushBody}>
            {daysLeft(g.ends_on) > 0
              ? `メンバー${g.contributions.length}人で、1人1日 ${((g.target - total) / daysLeft(g.ends_on) / Math.max(g.contributions.length, 1)).toFixed(1)}${unit} ずつ。もうひと押しです`
              : '今日が最終日です'}
          </Text>
        </Hero>
      ) : (
        <Text style={styles.note}>
          あと {fmtNum(g.target - total)}
          {unit}・達成すると全員に {g.reward_points}pt
        </Text>
      )}
    </Card>
  );
}

function NoTeam({ onCreated }: { onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      onCreated(await createLeague(name.trim(), area.trim()));
    } catch {
      setErr('作れませんでした。もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Text style={styles.h1} accessibilityRole="header">
        チーム
      </Text>
      <Text style={styles.desc}>一緒に走る仲間が見つかります。走り始めたばかりの人を歓迎しているチームもあります。</Text>
      <FindTeams />
      <Card style={{ gap: 12 }}>
        <H2>招待コードで参加する</H2>
        <TextInput value={code} onChangeText={setCode} placeholder="招待コード（8文字）" placeholderTextColor={Colors.textFaint} autoCapitalize="none" style={styles.input} accessibilityLabel="招待コード" />
        <PrimaryButton label="チームを確認する" onPress={() => code.trim() && router.push({ pathname: '/join/[code]', params: { code: code.trim() } })} />
      </Card>
      <Card style={{ gap: 12 }}>
        <H2>新しくチームを作る</H2>
        <TextInput value={name} onChangeText={setName} placeholder="チームの名前（例：多摩川ランナーズ）" placeholderTextColor={Colors.textFaint} maxLength={30} style={styles.input} accessibilityLabel="チームの名前" />
        <TextInput value={area} onChangeText={setArea} placeholder="活動場所（例：二子玉川〜丸子橋）" placeholderTextColor={Colors.textFaint} style={styles.input} accessibilityLabel="活動場所" />
        {err ? <Text style={{ color: Colors.down, fontSize: FontSize.small }}>{err}</Text> : null}
        <PrimaryButton label={busy ? '作成中…' : 'チームを作る'} onPress={create} disabled={busy || !name.trim()} />
        <Text style={styles.note}>作ったあと、招待リンクを仲間に送れます。1チーム100人まで。</Text>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { paddingTop: 20, paddingHorizontal: Space.l, paddingBottom: Space.xl, gap: Space.l },
  h1: { fontSize: FontSize.h1, fontWeight: '800', color: Colors.text },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.card, justifyContent: 'center' },
  chipOn: { borderColor: Colors.brand, backgroundColor: Colors.brandTint },
  chipText: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textSub },
  teamIcon: { width: 64, height: 64, borderRadius: 18, backgroundColor: '#2A2A2A', alignItems: 'center', justifyContent: 'center' },
  teamName: { fontSize: 22, fontWeight: '800', color: Colors.text },
  sub: { fontSize: FontSize.small, color: Colors.textMuted },
  desc: { fontSize: 14, lineHeight: 22, color: Colors.textSub },
  inviteBtn: { flex: 1, height: 44, borderRadius: Radius.button, backgroundColor: Colors.brand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  inviteText: { color: Colors.onBrand, fontSize: 14, fontWeight: '800' },
  adminBtn: { width: MinTouch, height: 44, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  teamRowName: { fontSize: FontSize.body, fontWeight: '600' },
  teamNote: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '600' },
  teamVal: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.text },
  track: { height: 12, borderRadius: 6, backgroundColor: Colors.track, overflow: 'hidden' },
  note: { fontSize: FontSize.small, color: Colors.textSub, lineHeight: 19 },
  segRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  segName: { fontSize: FontSize.body, fontWeight: '600', color: Colors.text },
  segSub: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '600' },
  segTime: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.text },
  spot: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16 },
  spotIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center' },
  link: { fontSize: FontSize.small, fontWeight: '600', color: Colors.brand },
  goalBig: { fontSize: FontSize.hero, fontWeight: '700', color: Colors.text },
  goalSub: { fontSize: FontSize.body, color: Colors.textMuted, fontWeight: '600' },
  goalBar: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: Colors.track, gap: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  legendText: { fontSize: FontSize.tiny, fontWeight: '600', color: Colors.textSub },
  push: { borderRadius: 14, padding: 12, gap: 2 },
  pushTitle: { fontSize: FontSize.body, fontWeight: '800', color: Colors.onHero },
  pushBody: { fontSize: FontSize.small, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  linkCard: { flex: 1, backgroundColor: Colors.card, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, gap: 2 },
  linkCaption: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  linkValue: { fontSize: 22, color: Colors.text },
  linkValueSm: { fontSize: 17, fontWeight: '700', color: Colors.text, lineHeight: 28 },
  linkUnit: { fontSize: 13, color: Colors.textMuted },
  input: { height: 48, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line, paddingHorizontal: 14, fontSize: FontSize.body, color: Colors.text, backgroundColor: Colors.card },
});
