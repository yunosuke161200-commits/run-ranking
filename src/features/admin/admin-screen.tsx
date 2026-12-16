import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { showDialog } from '@/components/dialog';
import { Card, EmptyCard, H2, PrimaryButton, Segmented, fmtDuration, fmtKm, fmtPace, fmtWhen } from '@/components/ui';
import { Colors, FontSize, Radius, Space, tabular } from '@/constants/theme';
import { periodRange } from '@/lib/period';
import { useAsync } from '@/lib/use-async';

import {
  autoSplit, createBattle, createCheckpoint, createGoal, createSegment, dismissReport, excludeReported,
  loadMembers, loadMyRoutes, loadReports, type MyRoute, pointAt, REPORT_REASON, type Report,
} from './data';
import { RoutePicker } from './route-picker';
import { answerJoinRequest, EXPERIENCES, type JoinRequest, loadJoinRequests, loadTeamSettings, paceRange, saveTeamSettings, type TeamSettings } from '@/features/teams/data';

type Tab = 'requests' | 'reports' | 'settings' | 'goal' | 'battle' | 'segment' | 'spot';
const TABS: { key: Tab; label: string }[] = [
  { key: 'requests', label: '参加申請' }, { key: 'reports', label: '通報' }, { key: 'settings', label: '公開設定' }, { key: 'goal', label: '共通目標' }, { key: 'battle', label: 'チーム対抗戦' },
  { key: 'segment', label: '区間' }, { key: 'spot', label: 'スポット' },
];

/** S-60 管理者メニュー（チームの管理者だけが開く） */
export function AdminScreen() {
  const { league } = useLocalSearchParams<{ league?: string }>();
  const lg = league ?? 'sample';
  const reports = useAsync(() => loadReports(lg), [lg]);
  const requests = useAsync(() => loadJoinRequests(lg), [lg]);
  const [tab, setTab] = useState<Tab | null>(null);
  // 参加申請が来ていれば最初にそれを見せる
  const current: Tab = tab ?? (requests.data?.length ? 'requests' : 'reports');
  const done = (title: string, body: string) => showDialog(title, body, [{ text: 'チームに戻る', onPress: () => router.back() }]);

  return (
    <ScrollView style={{ backgroundColor: Colors.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map((t) => {
          const on = t.key === current;
          const n = t.key === 'reports' ? reports.data?.length ?? 0 : t.key === 'requests' ? requests.data?.length ?? 0 : 0;
          return (
            <Pressable key={t.key} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, on && styles.tabOn]}>
              <Text style={[styles.tabText, on && { color: Colors.onBrand }]}>{t.label}</Text>
              {n ? (
                <View style={[styles.badge, on && { backgroundColor: Colors.onBrand }]}>
                  <Text style={[styles.badgeText, on && { color: Colors.brand }]}>{n}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
      {current === 'requests' ? <Requests list={requests.data} reload={requests.reload} /> : null}
      {current === 'settings' ? <SettingsForm lg={lg} /> : null}
      {current === 'reports' ? <Reports list={reports.data} reload={reports.reload} /> : null}
      {current === 'goal' ? <GoalForm lg={lg} onDone={() => done('共通目標を始めました', 'メンバー全員のチーム画面に出ます。8割まで来たら、追い込みの通知が届きます。')} /> : null}
      {current === 'battle' ? <BattleForm lg={lg} onDone={() => done('チーム対抗戦を始めました', 'メンバー全員に、どちらのチームかが通知されます。')} /> : null}
      {current === 'segment' ? <SegmentForm lg={lg} onDone={() => done('区間を作りました', 'これから走った記録で、自動で区間タイムが付きます。')} /> : null}
      {current === 'spot' ? <SpotForm lg={lg} onDone={() => done('スポットを置きました', '期間中にそこを通ったメンバーにボーナスが入ります。')} /> : null}
    </ScrollView>
  );
}

// ---- 通報 ----
function Reports({ list, reload }: { list: Report[] | null; reload: () => void }) {
  if (!list) return <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xl }} />;
  if (list.length === 0) return <EmptyCard title="確認待ちの通報はありません" body="メンバーが記録を通報すると、ここに届きます。" />;
  return (
    <>
      <Text style={styles.lead}>順位から外すと、その記録はランキングとミッションに数えなくなります。本人には理由が「管理者の判断」と表示されます。</Text>
      {list.map((r) => (
        <Card key={r.id} style={{ gap: 10 }} padding={14}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Avatar name={r.owner_name ?? '？'} size={36} colorIndex={r.owner_color ?? 0} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>{r.owner_name}さんの記録</Text>
              <Text style={styles.sub}>
                {REPORT_REASON[r.reason] ?? r.reason}・{r.count}人が通報
              </Text>
            </View>
          </View>
          {r.distance_m && r.duration_s ? (
            <Pressable onPress={() => router.push({ pathname: '/activity/[id]', params: { id: r.target_id } })} accessibilityRole="button" style={styles.actBox}>
              <Text style={[styles.actText, tabular]}>
                {r.started_at ? fmtWhen(r.started_at) : ''}・{fmtKm(r.distance_m)}km・{fmtDuration(r.duration_s)}・ペース {fmtPace(r.duration_s, r.distance_m)}/km
              </Text>
              <Text style={styles.link}>記録を見る</Text>
            </Pressable>
          ) : null}
          {r.activity_status === 'pending' ? (
            <Text style={styles.sub}>自動チェックで保留にしています。いまは順位に入っていません。「問題なし」を押すと順位に入ります。</Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => dismissReport(r).then(reload)} accessibilityRole="button" style={[styles.ghost, { flex: 1 }]}>
              <Text style={styles.ghostText}>問題なし</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                showDialog('順位から外す', `${r.owner_name}さんのこの記録を、ランキングから外します。`, [
                  { text: 'やめる', style: 'cancel' },
                  { text: '外す', style: 'destructive', onPress: () => excludeReported(r).then(reload).catch(() => showDialog('できませんでした')) },
                ])
              }
              accessibilityRole="button"
              style={[styles.danger, { flex: 1 }]}>
              <Text style={styles.dangerText}>順位から外す</Text>
            </Pressable>
          </View>
        </Card>
      ))}
    </>
  );
}

// ---- 参加申請 ----
const expLabel = (k: string | null) => EXPERIENCES.find((e) => e.key === k)?.label ?? null;
function Requests({ list, reload }: { list: JoinRequest[] | null; reload: () => void }) {
  if (!list) return <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xl }} />;
  if (list.length === 0) return <EmptyCard title="参加申請はありません" body="「チームを探す」から申請が届くと、ここに出ます。公開設定で「すぐ参加できる」にすると、申請なしで入れます。" />;
  const answer = (r: JoinRequest, ok: boolean) =>
    answerJoinRequest(r.id, ok)
      .then(() => {
        reload();
        if (ok) showDialog(`${r.name}さんが参加しました`, 'チームのみんなに「新しいメンバー」として知らせます。最初の1本に応援を送ってあげてください。');
      })
      .catch(() => showDialog('できませんでした', '時間をおいてもう一度試してください。'));
  return (
    <>
      <Text style={styles.lead}>承認するとすぐにメンバーになります。見送っても本人には「今回は見送り」とだけ伝わり、理由は届きません。</Text>
      {list.map((r) => (
        <Card key={r.id} style={{ gap: 10 }} padding={14}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Avatar name={r.name} size={36} colorIndex={r.avatar_color} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>{r.name}</Text>
              <Text style={styles.sub}>{[expLabel(r.experience), fmtWhen(r.created_at)].filter(Boolean).join('・')}</Text>
            </View>
          </View>
          {r.message ? (
            <View style={styles.actBox}>
              <Text style={styles.actText}>{r.message}</Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => answer(r, false)} accessibilityRole="button" style={[styles.ghost, { flex: 1 }]}>
              <Text style={styles.ghostText}>見送る</Text>
            </Pressable>
            <Pressable onPress={() => answer(r, true)} accessibilityRole="button" style={[styles.approve, { flex: 1 }]}>
              <Text style={styles.approveText}>承認する</Text>
            </Pressable>
          </View>
        </Card>
      ))}
    </>
  );
}

// ---- 公開設定 ----
const PACE_STEPS = [null, 270, 300, 330, 360, 390, 420, 480] as const;
const paceLabel = (s: number | null) => (s ? `${Math.floor(s / 60)}'${String(s % 60).padStart(2, '0')}` : '指定なし');
function SettingsForm({ lg }: { lg: string }) {
  const loaded = useAsync(() => loadTeamSettings(lg), [lg]);
  const [v, setV] = useState<TeamSettings | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (loaded.data) setV(loaded.data);
  }, [loaded.data]);
  if (!v) return <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xl }} />;
  const set = (p: Partial<TeamSettings>) => setV({ ...v, ...p });
  const toggles: { key: 'is_public' | 'beginner_welcome'; label: string; sub: string }[] = [
    { key: 'is_public', label: '「チームを探す」に出す', sub: 'オフにすると、招待リンクを知っている人だけが入れます' },
    { key: 'beginner_welcome', label: '初心者歓迎', sub: 'チームの紹介に「初心者歓迎」が付き、走り始めた人のおすすめに出やすくなります' },
  ];
  const save = () => {
    setBusy(true);
    saveTeamSettings(lg, v)
      .then(() => showDialog('保存しました', v.is_public ? '「チームを探す」に今の内容で出ます。' : '「チームを探す」には出ません。'))
      .catch(() => showDialog('保存できませんでした', '時間をおいてもう一度試してください。'))
      .finally(() => setBusy(false));
  };
  return (
    <Card style={{ gap: 14 }}>
      <H2>チームの紹介と参加のしかた</H2>
      <Text style={styles.lead}>公開すると、チーム名・紹介文・人数・今週の1人あたりの距離が、メンバー以外にも見えます。メンバー一人ひとりの記録やルートは見えません。</Text>
      {toggles.map((t) => {
        const on = v[t.key];
        return (
          <Pressable key={t.key} onPress={() => set({ [t.key]: !on } as Partial<TeamSettings>)} accessibilityRole="switch" accessibilityState={{ checked: on }} style={styles.toggleRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>{t.label}</Text>
              <Text style={styles.sub}>{t.sub}</Text>
            </View>
            <View style={[styles.switch, on && styles.switchOn]}>
              <View style={[styles.knob, on && { alignSelf: 'flex-end' }]} />
            </View>
          </Pressable>
        );
      })}
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>参加のしかた</Text>
        <Choice values={[0, 1]} value={v.join_mode === 'open' ? 0 : 1} onChange={(i) => set({ join_mode: i === 0 ? 'open' : 'approval' })} labels={['すぐ参加できる', '管理者が承認']} />
      </View>
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>ふだんのペース（速いほう）</Text>
        <Choice values={PACE_STEPS.map((_, i) => i)} value={PACE_STEPS.indexOf(v.pace_fast_s as never)} onChange={(i) => set({ pace_fast_s: PACE_STEPS[i] })} labels={PACE_STEPS.map(paceLabel)} />
        <Text style={styles.label}>ふだんのペース（ゆっくりなほう）</Text>
        <Choice values={PACE_STEPS.map((_, i) => i)} value={PACE_STEPS.indexOf(v.pace_slow_s as never)} onChange={(i) => set({ pace_slow_s: PACE_STEPS[i] })} labels={PACE_STEPS.map(paceLabel)} />
        <Text style={styles.preview}>紹介ではこう見えます：{paceRange(v.pace_fast_s, v.pace_slow_s) ?? 'ペースの目安なし'}</Text>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={styles.label}>紹介文</Text>
        <TextInput value={v.description ?? ''} onChangeText={(t) => set({ description: t })} multiline maxLength={200} placeholder="どんな人が、いつ、どこで走っているか" placeholderTextColor={Colors.textFaint} style={[styles.input, styles.multi]} accessibilityLabel="紹介文" />
      </View>
      <View style={{ gap: 4 }}>
        <Text style={styles.label}>代表からひとこと</Text>
        <TextInput value={v.owner_message ?? ''} onChangeText={(t) => set({ owner_message: t })} multiline maxLength={120} placeholder="例：歩いてもOK。まずは土曜の朝練に来てみてください" placeholderTextColor={Colors.textFaint} style={[styles.input, styles.multi]} accessibilityLabel="代表からひとこと" />
      </View>
      <PrimaryButton label={busy ? '保存中…' : '保存する'} onPress={save} disabled={busy} />
    </Card>
  );
}

// ---- 共通目標 ----
const GOAL_METRICS = [{ key: 'distance', label: '距離', unit: 'km' }, { key: 'elevation', label: '獲得標高', unit: 'm' }, { key: 'count', label: '回数', unit: '回' }] as const;
function GoalForm({ lg, onDone }: { lg: string; onDone: () => void }) {
  const { today, end: monthEnd } = periodRange('month');
  const [title, setTitle] = useState(`${today.getUTCMonth() + 1}月の共通目標`);
  const [metric, setMetric] = useState<'distance' | 'elevation' | 'count'>('distance');
  const [target, setTarget] = useState('1000');
  const [span, setSpan] = useState<'month' | 'week' | 'next'>('month');
  const [reward, setReward] = useState(200);
  const [busy, setBusy] = useState(false);
  const range = span === 'month' ? { s: today, e: monthEnd } : span === 'week' ? { s: today, e: periodRange('week').end } : (() => {
    const s = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));
    return { s, e: new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 0)) };
  })();
  const unit = GOAL_METRICS.find((m) => m.key === metric)!.unit;
  const n = Number(target);
  const submit = async () => {
    if (!title.trim() || !(n > 0)) return;
    setBusy(true);
    try {
      await createGoal(lg, { title: title.trim(), metric, target: n, startsOn: range.s, endsOn: range.e, reward });
      onDone();
    } catch {
      showDialog('始められませんでした', 'しばらくしてからもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ gap: 12 }}>
      <H2>みんなで目指す目標を開く</H2>
      <Field label="名前" value={title} onChange={setTitle} />
      <Text style={styles.label}>何で目指すか</Text>
      <Segmented compact items={GOAL_METRICS.map((m) => ({ key: m.key, label: m.label }))} value={metric} onChange={setMetric} />
      <Field label={`目標（${unit}・メンバー全員の合計）`} value={target} onChange={setTarget} numeric />
      <Text style={styles.label}>期間</Text>
      <Segmented compact items={[{ key: 'week', label: '今週' }, { key: 'month', label: '今月' }, { key: 'next', label: '来月' }]} value={span} onChange={setSpan} />
      <Text style={styles.label}>達成したら全員に</Text>
      <Choice values={[100, 200, 300]} value={reward} onChange={setReward} unit="pt" />
      <Text style={styles.preview}>
        {fmtDay(range.s)}〜{fmtDay(range.e)}・{n > 0 ? n.toLocaleString('ja-JP') : '—'}
        {unit}・全員に{reward}pt
      </Text>
      <PrimaryButton label={busy ? '準備中…' : '目標を始める'} onPress={submit} disabled={busy || !title.trim() || !(n > 0)} />
    </Card>
  );
}

// ---- チーム対抗戦 ----
const COLORS = ['#1F7FC4', '#D9661F'];
function BattleForm({ lg, onDone }: { lg: string; onDone: () => void }) {
  const members = useAsync(() => loadMembers(lg), [lg]);
  const [name, setName] = useState('冬のチーム対抗戦');
  const [teamNames, setTeamNames] = useState(['チーム堤防', 'チーム坂道']);
  const [metric, setMetric] = useState<'avg' | 'sum'>('avg');
  const [span, setSpan] = useState<'next' | 'rest'>('next');
  const [assign, setAssign] = useState<Record<string, 0 | 1>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (members.data && !Object.keys(assign).length) {
      const [a] = autoSplit(members.data);
      setAssign(Object.fromEntries(members.data.map((m) => [m.id, a.includes(m.id) ? 0 : 1])));
    }
  }, [members.data, assign]);
  const { today, end: weekEnd } = periodRange('week');
  const range = span === 'next'
    ? { s: new Date(weekEnd.getTime() + 86400_000), e: new Date(weekEnd.getTime() + 7 * 86400_000) }
    : { s: today, e: periodRange('month').end };
  const list = members.data ?? [];
  const side = (t: 0 | 1) => list.filter((m) => assign[m.id] === t);
  const score = (t: 0 | 1) => {
    const ms = side(t);
    const sum = ms.reduce((s, m) => s + m.month_km, 0);
    return metric === 'avg' ? sum / Math.max(ms.length, 1) : sum;
  };
  const submit = async () => {
    if (side(0).length === 0 || side(1).length === 0) return showDialog('両方のチームに1人以上入れてください');
    setBusy(true);
    try {
      await createBattle(lg, {
        name: name.trim() || 'チーム対抗戦', metric, startsOn: range.s, endsOn: range.e, points: 150,
        teams: [0, 1].map((t) => ({ name: teamNames[t], color: COLORS[t], members: side(t as 0 | 1).map((m) => m.id) })),
      });
      onDone();
    } catch {
      showDialog('始められませんでした', 'しばらくしてからもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ gap: 12 }}>
      <H2>チーム対抗戦を開く</H2>
      <Field label="名前" value={name} onChange={setName} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[0, 1].map((t) => (
          <View key={t} style={{ flex: 1 }}>
            <Field label={`チーム${t + 1}`} value={teamNames[t]} onChange={(v) => setTeamNames(teamNames.map((x, i) => (i === t ? v : x)))} color={COLORS[t]} />
          </View>
        ))}
      </View>
      <Text style={styles.label}>勝ち負けの決め方</Text>
      <Segmented compact items={[{ key: 'avg', label: '1人あたり平均' }, { key: 'sum', label: '合計距離' }]} value={metric} onChange={setMetric} />
      <Text style={styles.label}>期間</Text>
      <Segmented compact items={[{ key: 'next', label: '来週の1週間' }, { key: 'rest', label: '今月の終わりまで' }]} value={span} onChange={setSpan} />
      <View style={styles.between}>
        <Text style={styles.label}>チーム分け（押すと入れ替わります）</Text>
        <Pressable
          onPress={() => {
            const [a] = autoSplit(list);
            setAssign(Object.fromEntries(list.map((m) => [m.id, a.includes(m.id) ? 0 : 1])));
          }}
          accessibilityRole="button"
          hitSlop={8}>
          <Text style={styles.link}>走力で自動に分ける</Text>
        </Pressable>
      </View>
      {!members.data ? <ActivityIndicator color={Colors.brand} /> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[0, 1].map((t) => (
          <View key={t} style={[styles.teamCol, { borderTopColor: COLORS[t] }]}>
            <Text style={[styles.teamName, { color: COLORS[t] }]}>{teamNames[t]}</Text>
            <Text style={[styles.teamSub, tabular]}>
              {side(t as 0 | 1).length}人・先月 {score(t as 0 | 1).toFixed(0)}km{metric === 'avg' ? '／人' : ''}
            </Text>
            {side(t as 0 | 1).map((m) => (
              <Pressable key={m.id} onPress={() => setAssign({ ...assign, [m.id]: t === 0 ? 1 : 0 })} accessibilityRole="button" accessibilityLabel={`${m.name}をもう一方のチームへ`} style={styles.memberRow}>
                <Avatar name={m.name} size={26} colorIndex={m.avatar_color} url={m.avatar_url} />
                <Text style={styles.memberName} numberOfLines={1}>
                  {m.name}
                </Text>
                <Text style={styles.swap}>{t === 0 ? '→' : '←'}</Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>
      <Text style={styles.preview}>
        {fmtDay(range.s)}〜{fmtDay(range.e)}・勝ったチームの全員に150pt
      </Text>
      <PrimaryButton label={busy ? '準備中…' : '対抗戦を始める'} onPress={submit} disabled={busy} />
    </Card>
  );
}

// ---- 区間 ----
function SegmentForm({ lg, onDone }: { lg: string; onDone: () => void }) {
  return (
    <RouteBased
      title="区間を作る"
      lead="自分が走ったルートから、坂道や公園1周などの区間を切り出します。メンバーがそこを走ると、自動で区間タイムが付きます。"
      render={(r, width) => <SegmentEditor r={r} width={width} lg={lg} onDone={onDone} />}
    />
  );
}
function SegmentEditor({ r, width, lg, onDone }: { r: MyRoute; width: number; lg: string; onDone: () => void }) {
  const [from, setFrom] = useState(Math.round(r.distance_m * 0.2));
  const [to, setTo] = useState(Math.round(r.distance_m * 0.6));
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const len = to - from;
  const submit = async () => {
    if (!name.trim()) return showDialog('区間の名前を入れてください');
    if (len < 200) return showDialog('短すぎます', '区間は200m以上にしてください。');
    setBusy(true);
    try {
      await createSegment(lg, name.trim(), r.id, from, to);
      onDone();
    } catch {
      showDialog('作れませんでした', 'しばらくしてからもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <RoutePicker coords={r.coords} width={width} from={from} to={to} onFrom={(v) => setFrom(Math.min(v, to - 50))} onTo={(v) => setTo(Math.max(v, from + 50))} />
      <Field label="区間の名前" value={name} onChange={setName} placeholder={`例：多摩川堤防 ${(len / 1000).toFixed(1)}km`} />
      <PrimaryButton label={busy ? '作成中…' : `${(len / 1000).toFixed(2)}km の区間を作る`} onPress={submit} disabled={busy} />
    </>
  );
}

// ---- スポット ----
function SpotForm({ lg, onDone }: { lg: string; onDone: () => void }) {
  return (
    <RouteBased
      title="スポットを置く"
      lead="期間中にそのスポットの30m以内を通ったメンバーに、1回だけボーナスポイントが入ります。「今月はこの橋」のように入れ替えて使えます。"
      render={(r, width) => <SpotEditor r={r} width={width} lg={lg} onDone={onDone} />}
    />
  );
}
function SpotEditor({ r, width, lg, onDone }: { r: MyRoute; width: number; lg: string; onDone: () => void }) {
  const [at, setAt] = useState(Math.round(r.distance_m * 0.5));
  const [name, setName] = useState('');
  const [days, setDays] = useState(30);
  const [bonus, setBonus] = useState(50);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim()) return showDialog('スポットの名前を入れてください');
    setBusy(true);
    try {
      await createCheckpoint(lg, name.trim(), pointAt(r.coords, at), days, bonus);
      onDone();
    } catch {
      showDialog('置けませんでした', 'しばらくしてからもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <RoutePicker coords={r.coords} width={width} from={at} onFrom={setAt} single />
      <Field label="スポットの名前" value={name} onChange={setName} placeholder="例：丸子橋" />
      <Text style={styles.label}>期間</Text>
      <Choice values={[7, 14, 30]} value={days} onChange={setDays} unit="日間" />
      <Text style={styles.label}>ボーナス</Text>
      <Choice values={[30, 50, 100]} value={bonus} onChange={setBonus} unit="pt" />
      <PrimaryButton label={busy ? '設置中…' : 'スポットを置く'} onPress={submit} disabled={busy} />
    </>
  );
}

function RouteBased({ title, lead, render }: { title: string; lead: string; render: (r: MyRoute, width: number) => React.ReactNode }) {
  const routes = useAsync(loadMyRoutes, []);
  const [sel, setSel] = useState(0);
  const { width } = useWindowDimensions();
  const w = Math.min(width, 440) - Space.l * 2 - 32;
  const r = routes.data?.[sel];
  return (
    <Card style={{ gap: 12 }}>
      <H2>{title}</H2>
      <Text style={styles.lead}>{lead}</Text>
      {!routes.data ? <ActivityIndicator color={Colors.brand} /> : null}
      {routes.data && routes.data.length === 0 ? <Text style={styles.lead}>ルート付きの記録がまだありません。GPSのある時計やスマホで一度走ると、ここで使えます。</Text> : null}
      {routes.data && routes.data.length > 1 ? (
        <Choice values={routes.data.map((_, i) => i)} value={sel} onChange={setSel} labels={routes.data.map((x) => x.label)} />
      ) : r ? (
        <Text style={styles.sub}>使うルート：{r.label}</Text>
      ) : null}
      {r ? <View key={r.id} style={{ gap: 12 }}>{render(r, w)}</View> : null}
    </Card>
  );
}

// ---- 小さな部品 ----
function Field({ label, value, onChange, numeric, placeholder, color }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean; placeholder?: string; color?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={[styles.label, color ? { color } : null]}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} keyboardType={numeric ? 'number-pad' : 'default'} placeholder={placeholder} placeholderTextColor={Colors.textFaint} maxLength={30} style={styles.input} accessibilityLabel={label} />
    </View>
  );
}
function Choice<T extends number>({ values, value, onChange, unit = '', labels }: { values: T[]; value: T; onChange: (v: T) => void; unit?: string; labels?: string[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {values.map((v, i) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.pill, on && styles.pillOn]}>
            <Text style={[styles.pillText, on && { color: Colors.onBrand }]}>{labels ? labels[i] : `${v}${unit}`}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
const fmtDay = (d: Date) => `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;

const styles = StyleSheet.create({
  content: { padding: Space.l, gap: Space.l, paddingBottom: Space.xxl },
  tab: { height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.card, flexDirection: 'row', alignItems: 'center', gap: 6 },
  tabOn: { backgroundColor: Colors.brand, borderColor: Colors.brand },
  tabText: { fontSize: FontSize.small, fontWeight: '700', color: Colors.textSub },
  badge: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: Colors.down, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  lead: { fontSize: FontSize.small, color: Colors.textSub, lineHeight: 20 },
  title: { fontSize: FontSize.body, fontWeight: '700', color: Colors.text },
  sub: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textMuted },
  actBox: { backgroundColor: Colors.background, borderRadius: 10, padding: 10, gap: 4 },
  actText: { fontSize: FontSize.small, fontWeight: '600', color: Colors.text },
  link: { fontSize: FontSize.small, fontWeight: '700', color: Colors.brand },
  ghost: { height: 42, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 14, fontWeight: '700', color: Colors.text },
  danger: { height: 42, borderRadius: Radius.button, backgroundColor: Colors.down, alignItems: 'center', justifyContent: 'center' },
  dangerText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  label: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.textMuted },
  input: { height: 44, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line, paddingHorizontal: 12, fontSize: FontSize.body, color: Colors.text, backgroundColor: Colors.card },
  preview: { fontSize: FontSize.small, fontWeight: '700', color: Colors.brand },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  teamCol: { flex: 1, backgroundColor: Colors.background, borderRadius: 12, padding: 10, gap: 6, borderTopWidth: 3 },
  teamName: { fontSize: FontSize.body, fontWeight: '800' },
  teamSub: { fontSize: FontSize.tiny, fontWeight: '600', color: Colors.textMuted },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  memberName: { flex: 1, fontSize: FontSize.small, fontWeight: '600', color: Colors.text },
  swap: { fontSize: FontSize.small, color: Colors.textFaint, fontWeight: '800' },
  approve: { height: 42, borderRadius: Radius.button, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center' },
  approveText: { fontSize: 14, fontWeight: '700', color: Colors.onBrand },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  switch: { width: 46, height: 28, borderRadius: 14, backgroundColor: Colors.line, padding: 3, justifyContent: 'center' },
  switchOn: { backgroundColor: Colors.brand },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  multi: { height: 84, paddingTop: 10, textAlignVertical: 'top' },
  pill: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: Colors.line, justifyContent: 'center', backgroundColor: Colors.card },
  pillOn: { backgroundColor: Colors.brand, borderColor: Colors.brand },
  pillText: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textSub },
});
