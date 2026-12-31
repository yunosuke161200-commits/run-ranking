import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Btn, Cap, GIcon, Num, Soon, Win, plate, useCloseWindows } from '@/components/gui';
import { Hero } from '@/components/hero';
import { IconChevronRight, IconCrown } from '@/components/icons';
import { Term } from '@/components/term';
import { Card, EmptyCard, H2, Segmented, cardStyle, fmtNum } from '@/components/ui';
import { Colors, FontSize, Line, MinTouch, Radius, Space, tabular, headFont } from '@/constants/theme';
import { daysLeftUntil } from '@/lib/period';
import { useAsync } from '@/lib/use-async';
import { loadBossHub } from '@/features/boss/data';
import { loadTeamRanking, recommendTeams } from '@/features/teams/data';
import { TeamMark } from '@/features/teams/parts';

import { ContributionView, NationalView } from './contribution-view';
import { EventsSection } from './events';
import { createLeague, fmtSegTime, loadContribution, loadMyLeagues, loadNational, loadOverview, type Overview } from './data';

const daysLeft = daysLeftUntil;
const ROLE: Record<string, string> = { owner: '作成者', admin: '管理者', member: 'メンバー' };

type TeamView = 'hub' | 'mem' | 'league' | 'meet' | 'rec' | 'set';
const TITLE: Record<TeamView, string> = { hub: 'チーム', mem: 'メンバー', league: 'リーグ', meet: '練習会', rec: 'チームの記録', set: '設定' };

/** チーム（地図の上のウィンドウ）。真ん中に6つの入口があり、押すと中身が入れ替わる */
export function TeamScreen() {
  const leagues = useAsync(loadMyLeagues, []);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<TeamView>('hub');
  const id = selected ?? leagues.data?.[0]?.id ?? null;
  const ov = useAsync(() => (id ? loadOverview(id) : Promise.resolve(null)), [id]);

  const refresh = async () => {
    await Promise.all([leagues.refresh(), ov.refresh()]);
  };
  const none = leagues.data && leagues.data.length === 0;

  return (
    <Win title={none ? 'チーム' : TITLE[view]} scroll={false} onBack={view !== 'hub' ? () => setView('hub') : undefined}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={leagues.refreshing || ov.refreshing} onRefresh={refresh} tintColor={Colors.text} />}>
        {view === 'hub' && leagues.data && leagues.data.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Space.s }}>
            {leagues.data.map((l) => {
              const on = l.id === id;
              return (
                <Pressable key={l.id} onPress={() => setSelected(l.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && { color: Colors.onBrand }]}>{l.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {leagues.error || ov.error ? <EmptyCard title="読み込めませんでした" body="下に引っぱって読み込み直してください。" /> : null}
        {!leagues.data ? (
          <ActivityIndicator color={Colors.text} style={{ marginTop: Space.xxl }} />
        ) : none ? (
          <NoTeam onCreated={(newId) => { setSelected(newId); leagues.reload(); }} />
        ) : ov.data ? (
          <TeamPage o={ov.data} view={view} setView={setView} />
        ) : (
          <ActivityIndicator color={Colors.text} style={{ marginTop: Space.xxl }} />
        )}
      </ScrollView>
    </Win>
  );
}

function TeamPage({ o, view, setView }: { o: Overview; view: TeamView; setView: (v: TeamView) => void }) {
  const isAdmin = o.league.my_role !== 'member';
  if (view === 'mem') return <ContributionView leagueId={o.league.id} isAdmin={isAdmin} />;
  if (view === 'league') return <NationalView leagueId={o.league.id} />;
  if (view === 'meet') return <EventsSection leagueId={o.league.id} />;
  if (view === 'rec') return <TeamRecords o={o} />;
  if (view === 'set') return <TeamSettings o={o} />;
  return <TeamHub o={o} setView={setView} />;
}

/** チームのいちばん上：名前・チームのボス・6つの入口 */
function TeamHub({ o, setView }: { o: Overview; setView: (v: TeamView) => void }) {
  const contrib = useAsync(() => loadContribution(o.league.id), [o.league.id]);
  const nat = useAsync(() => loadNational(o.league.id), [o.league.id]);
  const hub = useAsync(loadBossHub, []);
  const closeAll = useCloseWindows();
  const week = contrib.data ? contrib.data.members.reduce((a, m) => a + m.points.total, 0) : null;
  const myNat = nat.data?.rows.find((r) => r.mine);
  const raidsDone = hub.data ? hub.data.list.filter((b) => b.team_defeated).length : null;

  const tiles: { k: TeamView | 'chat'; icon: ReactNode; t: string; sub: string }[] = [
    { k: 'mem', icon: <GIcon.people size={24} />, t: 'メンバー', sub: `${o.league.member_count}人` },
    { k: 'league', icon: <GIcon.crown size={24} />, t: 'リーグ', sub: myNat ? `全国 ${myNat.rank}位` : '全国の順位' },
    { k: 'chat', icon: <GIcon.chat size={24} />, t: 'チャット', sub: 'スタンプとひとこと' },
    { k: 'meet', icon: <GIcon.cal size={24} />, t: '練習会', sub: '予定と参加' },
    { k: 'rec', icon: <GIcon.chart size={24} />, t: 'チームの記録', sub: o.goal ? '今月の目標' : '区間と対抗戦' },
    { k: 'set', icon: <GIcon.gear size={24} />, t: '設定', sub: '招待コードなど' },
  ];

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <TeamMark id={o.league.id} name={o.league.name} size={60} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.teamName} numberOfLines={1} accessibilityRole="header">
            {o.league.name}
          </Text>
          <Text style={styles.sub}>
            {o.league.member_count}人 ・ 今週 <Num style={{ fontSize: 12, color: Colors.textSub }}>{week == null ? '—' : week.toLocaleString('ja-JP')}</Num>点
          </Text>
        </View>
      </View>

      <Pressable onPress={closeAll} accessibilityRole="button" accessibilityLabel="チームのボス。地図でボスをえらぶ" style={styles.bossCard}>
        <View style={[styles.bossFace]}>
          <GIcon.flag size={26} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 11, color: Colors.textSub, fontWeight: '700' }}>チームボス</Text>
            <View style={styles.live}>
              <View style={styles.liveDot} />
              <Text style={{ fontSize: 10, fontWeight: '700', color: Colors.text }}>出現中</Text>
            </View>
            <View style={{ flex: 1 }} />
            <Text style={{ fontSize: 11, color: Colors.textSub }}>残り{daysLeft(weekEnd())}日</Text>
          </View>
          <Text style={{ fontSize: 16, fontWeight: '700', color: Colors.text, marginTop: 2 }} numberOfLines={1}>
            地図のボスにみんなで挑む
          </Text>
          <Text style={{ fontSize: 11, color: Colors.textSub, marginTop: 4 }}>
            今週チームで倒したボス <Num style={{ fontSize: 14 }}>{raidsDone ?? '—'}</Num> 体
          </Text>
        </View>
        <GIcon.chev size={18} />
      </Pressable>

      <View style={styles.grid}>
        {tiles.map((t) => (
          <Pressable
            key={t.k}
            onPress={() => (t.k === 'chat' ? router.push({ pathname: '/soon', params: { title: 'チャット', what: 'チームのチャット' } }) : setView(t.k))}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tile, pressed && { backgroundColor: Colors.pressed }]}>
            <View style={{ height: 28, justifyContent: 'center' }}>{t.icon}</View>
            <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.text }}>{t.t}</Text>
            <Text style={{ fontSize: 10, color: Colors.textSub }} numberOfLines={1}>
              {t.sub}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** 今週の日曜（YYYY-MM-DD） */
function weekEnd() {
  const j = new Date(Date.now() + 9 * 3600_000);
  const add = (7 - j.getUTCDay()) % 7;
  return new Date(j.getTime() + add * 86400_000).toISOString().slice(0, 10);
}

/** チームの記録：今月の目標・対抗戦・区間・スポット */
function TeamRecords({ o }: { o: Overview }) {
  const [avg, setAvg] = useState(o.battle?.metric !== 'sum');
  const isAdmin = o.league.my_role !== 'member';
  return (
    <>
      <TeamRankLink leagueId={o.league.id} />
      {o.goal ? <GoalCard g={o.goal} /> : null}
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

    </>
  );
}

/** 設定：招待・管理者メニュー・ほかのチーム */
function TeamSettings({ o }: { o: Overview }) {
  const isAdmin = o.league.my_role !== 'member';
  const invite = () => {
    const url = Linking.createURL(`join/${o.league.invite_code}`);
    Share.share({ message: `ランニングチーム「${o.league.name}」に参加しよう。招待コード ${o.league.invite_code}\n${url}` });
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={[plate, { borderRadius: 16, padding: 14, gap: 4 }]}>
        <Cap>招待コード</Cap>
        <Num style={{ fontSize: 26, letterSpacing: 3 }}>{o.league.invite_code}</Num>
        <Text style={styles.note}>このコードかリンクを送ると、仲間がチームに入れます。</Text>
      </View>
      <Btn pri label="仲間を誘う" icon={<GIcon.link size={18} color={Colors.onBrand} />} onPress={invite} />
      <View style={[plate, { borderRadius: 16, paddingHorizontal: 14 }]}>
        <Row label="チーム名" value={o.league.name} />
        <Row label="活動場所" value={o.league.area ?? '—'} />
        <Row label="あなたの役割" value={ROLE[o.league.my_role]} last />
      </View>
      {isAdmin ? <Btn label="管理者メニュー" icon={<GIcon.gear size={18} />} onPress={() => router.push({ pathname: '/admin', params: { league: o.league.id } })} /> : null}
      <Btn label="ほかのチームを探す" onPress={() => router.push('/teams')} />
    </View>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', minHeight: 46, gap: 10 }, !last && { borderBottomWidth: 1, borderBottomColor: Colors.rule }]}>
      <Text style={{ fontSize: 13, color: Colors.textSub, flex: 1 }}>{label}</Text>
      <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }} numberOfLines={1}>
        {value}
      </Text>
    </View>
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

/** チームに入っていないとき（モックの「チームに入ろう」） */
function NoTeam({ onCreated }: { onCreated: (id: string) => void }) {
  const near = useAsync(recommendTeams, []);
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState('');
  const [make, setMake] = useState(false);
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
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
  const go = () => code.trim() && router.push({ pathname: '/join/[code]', params: { code: code.trim() } });
  return (
    <View>
      <View style={{ alignItems: 'center', paddingTop: 6 }}>
        <View style={[plate, { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' }]}>
          <GIcon.team size={34} />
        </View>
        <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.text, marginTop: 14 }}>チームに入ろう</Text>
        <Text style={{ fontSize: 13, color: Colors.text, marginTop: 8, lineHeight: 22, textAlign: 'center' }}>
          仲間と走った距離を合わせて、全国のチームと{'\n'}毎週競います。チームのボスにも挑めます。
        </Text>
      </View>
      {codeOpen ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 18 }}>
          <TextInput value={code} onChangeText={setCode} placeholder="招待コード" placeholderTextColor={Colors.textFaint} autoCapitalize="none" autoFocus onSubmitEditing={go} style={[styles.input, { flex: 1 }]} accessibilityLabel="招待コード" />
          <Btn pri sm label="入る" onPress={go} disabled={!code.trim()} style={{ minHeight: 52, alignSelf: 'auto' }} />
        </View>
      ) : (
        <Btn pri label="招待コードで入る" onPress={() => setCodeOpen(true)} style={{ marginTop: 18, minHeight: 56 }} />
      )}
      <Cap style={{ marginTop: 20 }}>近くのチーム</Cap>
      {(near.data ?? []).slice(0, 5).map((t) => (
        <View key={t.id} style={styles.nearRow}>
          <TeamMark id={t.id} name={t.name} size={38} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }} numberOfLines={1}>
              {t.name}
            </Text>
            <Text style={{ fontSize: 11, color: Colors.textSub }} numberOfLines={1}>
              {[t.area, `${t.member_count}人`].filter(Boolean).join(' ・ ')}
            </Text>
          </View>
          <Btn sm label="見る" onPress={() => router.push({ pathname: '/teams/[id]', params: { id: t.id } })} />
        </View>
      ))}
      {near.data && near.data.length === 0 ? <Text style={[styles.note, { marginTop: 8 }]}>近くのチームは見つかりませんでした。</Text> : null}
      {make ? (
        <View style={{ gap: 10, marginTop: 18 }}>
          <Cap>新しくチームを作る</Cap>
          <TextInput value={name} onChangeText={setName} placeholder="チームの名前（例：多摩川ランナーズ）" placeholderTextColor={Colors.textFaint} maxLength={30} style={styles.input} accessibilityLabel="チームの名前" />
          <TextInput value={area} onChangeText={setArea} placeholder="活動場所（例：二子玉川〜丸子橋）" placeholderTextColor={Colors.textFaint} style={styles.input} accessibilityLabel="活動場所" />
          {err ? <Text style={{ color: Colors.down, fontSize: FontSize.small }}>{err}</Text> : null}
          <Btn pri label={busy ? '作成中…' : 'チームを作る'} onPress={create} disabled={busy || !name.trim()} />
          <Text style={styles.note}>作ったあと、招待リンクを仲間に送れます。1チーム100人まで。</Text>
        </View>
      ) : (
        <Btn label="チームを作る" onPress={() => setMake(true)} style={{ marginTop: 16 }} />
      )}
      <Btn label="ほかのチームを探す" onPress={() => router.push('/teams')} style={{ marginTop: 8 }} />
      <Text style={{ fontSize: 11, color: Colors.textSub, textAlign: 'center', marginTop: 10 }}>チームはあとから抜けられます</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bossCard: {
    ...plate, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingVertical: 12, paddingLeft: 10, paddingRight: 12, borderRadius: 16,
  },
  bossFace: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#EDEDED', borderWidth: Line, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: Colors.text, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.down },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  tile: {
    ...plate, width: '31.6%', flexGrow: 1, minHeight: 96, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 10, paddingHorizontal: 4,
  },
  nearRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, borderBottomWidth: 1, borderBottomColor: Colors.rule },
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 18, paddingBottom: Space.xl, gap: Space.l },
  h1: { ...headFont, fontSize: FontSize.h1, color: Colors.text },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.card, justifyContent: 'center' },
  chipOn: { borderColor: Colors.text, backgroundColor: Colors.text },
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
  input: { height: 52, borderRadius: Radius.button, borderWidth: Line, borderColor: Colors.line, paddingHorizontal: 14, fontSize: FontSize.body, color: Colors.text, backgroundColor: Colors.card },
});
