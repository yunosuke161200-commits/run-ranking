import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Btn, CircleBtn, FolderTabs, GIcon, Num, plate, Win } from '@/components/gui';
import { Colors, Line } from '@/constants/theme';
import { daysLeft, type Period } from '@/lib/period';

import { type National, nextTier, useNational } from './national';
import type { RankingRow } from './types';
import { useRanking } from './use-ranking';

type Tab = 'nat' | 'fr';
const soon = (title: string, what: string) => router.push({ pathname: '/soon', params: { title, what } });

/** ランキング（地図の上のウィンドウ）。全国／フレンドのタブ、週間｜月間 */
export function RankingScreen() {
  const [tab, setTab] = useState<Tab>('nat');
  const [period, setPeriod] = useState<Period>('week');
  const fr = useRanking({ scope: 'following', leagueId: null, period, metric: 'distance' });
  const nat = useNational(period === 'month' ? 'month' : 'week', tab === 'nat');
  const { rows, error } = fr;
  const refreshing = tab === 'nat' ? nat.refreshing : fr.refreshing;
  const refresh = tab === 'nat' ? nat.refresh : fr.refresh;

  return (
    <Win title="ランキング" scroll={false}>
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text} />}>
        <FolderTabs<Tab>
          items={[
            { key: 'nat', label: '全国' },
            { key: 'fr', label: 'フレンド' },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'nat' ? (
          nat.error ? (
            <Text style={s.note}>順位を読み込めませんでした。下に引っぱって読み込み直してください。</Text>
          ) : !nat.data ? (
            <ActivityIndicator color={Colors.text} style={{ marginTop: 32 }} />
          ) : (
            <NationalView n={nat.data} period={period} setPeriod={setPeriod} />
          )
        ) : error ? (
          <Text style={s.note}>順位を読み込めませんでした。下に引っぱって読み込み直してください。</Text>
        ) : rows === null ? (
          <ActivityIndicator color={Colors.text} style={{ marginTop: 32 }} />
        ) : (
          <Friends rows={rows} period={period} setPeriod={setPeriod} />
        )}
      </ScrollView>
    </Win>
  );
}

function Friends({ rows, period, setPeriod }: { rows: RankingRow[]; period: Period; setPeriod: (p: Period) => void }) {
  const me = rows.find((r) => r.isMe);
  const openUser = (r: RankingRow) => router.push(r.isMe ? '/me' : { pathname: '/user/[id]', params: { id: r.userId } });
  return (
    <>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 11, color: Colors.textSub }}>フレンドの中で ・ {period === 'week' ? '今週' : '今月'}の距離</Text>
          <Text>
            <Num style={{ fontSize: 32 }}>{me?.rank ?? '—'}</Num>
            <Text style={{ fontSize: 13, color: Colors.text }}>位 / {rows.length}人</Text>
          </Text>
        </View>
        <CircleBtn size={44} onPress={() => soon('フレンドを追加', 'フレンドをさがす機能')} accessibilityLabel="フレンドを追加">
          <GIcon.personAdd size={20} />
        </CircleBtn>
        <CircleBtn size={44} onPress={() => soon('招待リンク', 'フレンドの招待リンク')} accessibilityLabel="招待リンク">
          <GIcon.link size={20} />
        </CircleBtn>
      </View>
      <View style={s.sub}>
        <Text style={{ fontSize: 12, color: Colors.textSub, flex: 1 }}>
          フレンド ・ <Num style={{ fontSize: 12, color: Colors.textSub }}>{Math.max(0, rows.length - 1)}</Num>人 ・ 残り{daysLeft(period)}日
        </Text>
        <TextToggle value={period} onChange={setPeriod} items={[['week', '週間'], ['month', '月間']]} />
      </View>
      {rows.map((r, i) => (
        <RankRow key={r.userId} r={r} pos={r.rank ?? i + 1} onPress={() => openUser(r)} />
      ))}
      {rows.length <= 1 ? <Text style={[s.note, { marginTop: 12 }]}>フォローした人がここに並びます。ほかの人のプロフィールからフォローできます。</Text> : null}
      <Text style={[s.note, { textAlign: 'center', marginTop: 12 }]}>{period === 'week' ? '毎週月曜' : '毎月1日'}にリセット</Text>
      <Btn label="過去の結果を見る" onPress={() => router.push('/results')} style={{ marginTop: 12 }} />
    </>
  );
}

const km1 = (m: number) => (Math.floor(m / 100) / 10).toFixed(1);

/** 全国の個人ランキング。自分の順位と上位◯%、次の段まであと何km、上位50人（と自分） */
function NationalView({ n, period, setPeriod }: { n: National; period: Period; setPeriod: (p: Period) => void }) {
  const when = period === 'week' ? '今週' : '今月';
  const prevWhen = period === 'week' ? '先週' : '先月';
  const nt = nextTier(n);
  const me = n.me;
  const top = n.rows.filter((r) => !r.isMe || (r.rank ?? 0) <= 50);
  const meRow = n.rows.find((r) => r.isMe);
  const lastTop = top.length ? top[top.length - 1].rank ?? 0 : 0;
  const open = (r: RankingRow) => (r.isMe ? router.push('/me') : r.userId ? router.push({ pathname: '/user/[id]', params: { id: r.userId } }) : undefined);
  // 新人は自分の順位の代わりに「新人」と前の期間からの伸びを出す（下の方の順位を見せない）
  const growth = me.value - me.prevValue;
  return (
    <>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 11, color: Colors.textSub }}>全国 ・ {when}の距離</Text>
          {me.rookie && me.rank ? (
            <Text>
              <Text style={{ fontSize: 26, fontWeight: '700', color: Colors.text }}>新人</Text>
              <Text style={{ fontSize: 13, color: Colors.text }}>  {prevWhen}より {growth >= 0 ? '+' : ''}{km1(growth)}km</Text>
            </Text>
          ) : me.rank ? (
            <Text>
              <Num style={{ fontSize: 32 }}>{me.rank.toLocaleString('ja-JP')}</Num>
              <Text style={{ fontSize: 13, color: Colors.text }}>位 / {n.runners.toLocaleString('ja-JP')}人</Text>
            </Text>
          ) : (
            <Text style={{ fontSize: 15, fontWeight: '700', color: Colors.text, marginTop: 4 }}>{when}はまだ走っていません</Text>
          )}
        </View>
        {me.topPct && !me.rookie ? (
          <View style={s.pct}>
            <Text style={{ fontSize: 10, color: Colors.textSub }}>上位</Text>
            <Text>
              <Num style={{ fontSize: 18 }}>{me.topPct}</Num>
              <Text style={{ fontSize: 11, color: Colors.text }}>%</Text>
            </Text>
          </View>
        ) : null}
      </View>
      <View style={s.sub}>
        <Text style={{ fontSize: 12, color: Colors.textSub, flex: 1 }} numberOfLines={1}>
          {nt ? (
            <>
              あと <Num style={{ fontSize: 12 }}>{km1(nt.gapM)}</Num>km で上位{nt.pct}%
            </>
          ) : me.rank ? (
            '上位1%に入っています'
          ) : (
            `走った人 ${n.runners.toLocaleString('ja-JP')}人`
          )}
          {` ・ 残り${daysLeft(period)}日`}
        </Text>
        <TextToggle value={period} onChange={setPeriod} items={[['week', '週間'], ['month', '月間']]} />
      </View>
      {top.map((r, i) => (
        <RankRow key={`${r.userId}-${i}`} r={r} pos={r.rank ?? i + 1} onPress={() => open(r)} />
      ))}
      {meRow && (meRow.rank ?? 0) > lastTop ? (
        <>
          <Text style={{ textAlign: 'center', color: Colors.textSub, paddingVertical: 4 }}>⋮</Text>
          <RankRow r={{ ...meRow, rookie: me.rookie }} pos={meRow.rank ?? 0} onPress={() => open(meRow)} />
        </>
      ) : null}
      {n.runners === 0 ? <Text style={[s.note, { marginTop: 12 }]}>{when}はまだ誰も走っていません。最初の1人になりましょう。</Text> : null}
      <Text style={[s.note, { textAlign: 'center', marginTop: 12 }]}>{when}1回以上走った人で順位を付けます ・ {period === 'week' ? '毎週月曜' : '毎月1日'}にリセット</Text>
    </>
  );
}

/** 「週間 | 月間」の文字だけの切り替え */
function TextToggle<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityRole="radiogroup" accessibilityLabel="期間">
      {items.map(([k, t], i) => {
        const on = k === value;
        return (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center' }}>
            {i ? <Text style={{ color: Colors.line, paddingHorizontal: 4 }}>|</Text> : null}
            <Pressable onPress={() => onChange(k)} accessibilityRole="radio" accessibilityState={{ selected: on }} hitSlop={6} style={{ minHeight: 32, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={[{ fontSize: 12 }, on ? { color: Colors.text, fontWeight: '700', textDecorationLine: 'underline' } : { color: Colors.textSub }]}>{t}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const MEDAL = [Colors.gold, Colors.silver, Colors.bronze];

/** 順位の行。自分の行は黒地に白 */
function RankRow({ r, pos, onPress }: { r: RankingRow; pos: number; onPress: () => void }) {
  const me = r.isMe;
  const fg = me ? Colors.onBrand : Colors.text;
  const km = (r.value / 1000).toFixed(1);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${r.rank ?? '順位なし'}位 ${r.name} ${km}km`} style={[s.row, me && s.rowMe]}>
      {r.rookie ? (
        <View style={s.rookie}>
          <Text style={{ fontSize: 10, fontWeight: '700', color: fg }}>新人</Text>
        </View>
      ) : r.rank && r.rank <= 3 ? (
        <View style={[s.medal, { backgroundColor: MEDAL[r.rank - 1] }]}>
          <Num style={{ fontSize: 13, color: Colors.text }}>{r.rank}</Num>
        </View>
      ) : (
        <Num style={{ fontSize: 14, minWidth: 26, textAlign: 'center', color: fg }}>{r.rank ? pos : '—'}</Num>
      )}
      <Avatar name={r.name} size={30} colorIndex={r.avatarColor} url={r.avatarUrl} ring={me ? Colors.onBrand : Colors.line} ringWidth={1.5} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: fg }} numberOfLines={1}>
          {r.name}
        </Text>
        <Text style={{ fontSize: 11, color: me ? '#BDBDBD' : Colors.textSub }} numberOfLines={1}>
          {me ? 'あなた' : `Lv.${r.level}${r.title ? ` ・ ${r.title}` : ''}`}
        </Text>
      </View>
      <Text>
        <Num style={{ fontSize: 16, color: fg }}>{km}</Num>
        <Text style={{ fontSize: 10, color: fg }}>km</Text>
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  content: { padding: 18, paddingBottom: 28 },
  note: { fontSize: 12, color: Colors.textSub, lineHeight: 18 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 6 },
  sub: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderBottomWidth: 1, borderColor: Colors.rule, minHeight: 40 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderBottomWidth: 1, borderBottomColor: Colors.rule },
  rowMe: { backgroundColor: Colors.text, borderRadius: 10, marginHorizontal: -8, paddingHorizontal: 8, borderBottomColor: 'transparent', marginVertical: 2 },
  medal: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: Line, borderColor: Colors.text },
  pct: { ...plate, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, alignItems: 'center' },
  rookie: { minWidth: 26, borderWidth: 1, borderColor: Colors.line, borderRadius: 4, paddingHorizontal: 2, alignItems: 'center' },
});
