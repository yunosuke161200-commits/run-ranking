import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { EmptyCard } from '@/components/ui';
import { Colors, Fonts, FontSize, tabular } from '@/constants/theme';
import { daysLeft } from '@/lib/period';
import { useAsync } from '@/lib/use-async';

import type { ContribBreakdown } from './contribution';
import { type ContribMember, loadContribution, loadNational } from './data';

const CAT: { key: keyof Omit<ContribBreakdown, 'total' | 'days'>; label: string; color: string }[] = [
  { key: 'km', label: '距離', color: Colors.brand },
  { key: 'time', label: '時間', color: '#2F7EA6' },
  { key: 'pace', label: 'ペース', color: '#B69CFF' },
  { key: 'boss', label: 'ボス', color: Colors.down },
  { key: 'bonus', label: 'ボーナス', color: Colors.gold },
];
const MEDAL = [Colors.gold, Colors.silver, Colors.bronze];

/** 上位3人と、自分の前後1人だけを出す（ほかはたたむ） */
function visibleRows(ms: ContribMember[], all: boolean): (ContribMember | 'fold')[] {
  if (all) return ms;
  const me = ms.findIndex((m) => m.is_me);
  const keep = new Set([0, 1, 2, me - 1, me, me + 1].filter((i) => i >= 0 && i < ms.length));
  const out: (ContribMember | 'fold')[] = [];
  ms.forEach((m, i) => {
    if (keep.has(i)) out.push(m);
    else if (out[out.length - 1] !== 'fold') out.push('fold');
  });
  return out;
}

/** 貢献：今週チームのためにためたポイント（距離・時間・ペース・ボス・ボーナス） */
export function ContributionView({ leagueId, isAdmin }: { leagueId: string; isAdmin: boolean }) {
  const { data, error } = useAsync(() => loadContribution(leagueId), [leagueId]);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  if (!data) return error ? <EmptyCard title="読み込めませんでした" /> : <ActivityIndicator color={Colors.brand} style={{ marginTop: 24 }} />;
  const ms = data.members;
  const max = Math.max(1, ...ms.map((m) => m.points.total));
  const rows = visibleRows(ms, all);
  const hidden = ms.length - rows.filter((r) => r !== 'fold').length;
  const me = ms.find((m) => m.is_me);

  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.meta}>今週（月曜リセット）・残り{daysLeft('week')}日</Text>
      {me ? (
        <View style={styles.you}>
          <View style={{ flex: 1 }}>
            <Text style={styles.youK}>あなたの貢献</Text>
            <Text style={[styles.youBig, tabular]}>
              {me.points.total}
              <Text style={{ fontSize: 16 }}> pt</Text>
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text style={styles.youK}>先週の今ごろ</Text>
            <Text style={[styles.youDelta, tabular]}>{me.last_week} pt</Text>
            {me.points.total > me.last_week ? <Text style={styles.youUp}>先週を {me.points.total - me.last_week}pt 上回っています</Text> : null}
          </View>
        </View>
      ) : null}

      <View style={styles.card}>
        {rows.map((r, i) =>
          r === 'fold' ? (
            <Pressable key={`f${i}`} onPress={() => setAll(true)} accessibilityRole="button" style={styles.fold}>
              <Text style={styles.foldText}>ほか{hidden}人は、みんな自分のペースで走っています</Text>
            </Pressable>
          ) : (
            <Row key={r.user_id} m={r} rank={ms.indexOf(r)} max={max} open={open === r.user_id} onPress={() => setOpen(open === r.user_id ? null : r.user_id)} />
          ),
        )}
        {all && ms.length > 6 ? (
          <Pressable onPress={() => setAll(false)} accessibilityRole="button" style={styles.fold}>
            <Text style={styles.foldText}>たたむ</Text>
          </Pressable>
        ) : null}
      </View>
      {isAdmin && !all && hidden > 0 ? <Text style={styles.meta}>主催者は「ほか」を押すと全員の内訳を見られます</Text> : null}

      <View style={styles.legend}>
        {CAT.map((c) => (
          <View key={c.key} style={styles.lg}>
            <View style={[styles.sw, { backgroundColor: c.color }]} />
            <Text style={styles.lgText}>{c.label}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.card, { padding: 14, gap: 2 }]}>
        <Text style={styles.howH}>ポイントのため方</Text>
        <How color={Colors.brand} k="距離" v="1kmで10pt（1日200ptまで）" />
        <How color="#2F7EA6" k="時間" v="10分で8pt（1日120ptまで）" />
        <How color="#B69CFF" k="ペース（自分のいつもより速い分）" v="1回15pt・週50ptまで" />
        <How color={Colors.down} k="ボス（チームで挑んだボスへのダメージ）" v="1ダメージ1pt・撃破で+30" />
        <How color={Colors.gold} k="ボーナス：週3日走る・練習会に出る" v="+30pt・1回+40pt" />
        <Text style={styles.howNote}>
          ペースは「その人のいつものペース」と比べるので、速い人がいつも勝つわけではありません。数えるのは時計・ヘルスケア・ヘルスコネクトから取り込んだ記録だけで、手で入力した記録は数えません。
        </Text>
      </View>
    </View>
  );
}

function Row({ m, rank, max, open, onPress }: { m: ContribMember; rank: number; max: number; open: boolean; onPress: () => void }) {
  const p = m.points;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${rank + 1}位 ${m.nickname} ${p.total}ポイント`}
      style={[styles.row, m.is_me && styles.rowMe]}>
      <View style={styles.rowTop}>
        <Text style={[styles.rank, tabular, rank < 3 && { color: MEDAL[rank] }]}>{rank + 1}</Text>
        <Avatar name={m.nickname} size={36} colorIndex={m.avatar_color} url={m.avatar_url} />
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={styles.name} numberOfLines={1}>
            {m.nickname}
            {m.is_me ? '（あなた）' : ''}
          </Text>
          <View style={[styles.stack, { width: `${Math.max(4, (p.total / max) * 100)}%` }]}>
            {CAT.map((c) => (p[c.key] > 0 ? <View key={c.key} style={{ flex: p[c.key], backgroundColor: c.color }} /> : null))}
          </View>
        </View>
        <Text style={[styles.pt, tabular]}>
          {p.total}
          <Text style={styles.ptUnit}> pt</Text>
        </Text>
      </View>
      {open ? (
        <View style={styles.det}>
          {CAT.map((c) => (
            <View key={c.key} style={styles.lg}>
              <View style={[styles.sw, { backgroundColor: c.color }]} />
              <Text style={styles.lgText}>
                {c.label} <Text style={[{ color: Colors.text }, tabular]}>{p[c.key]}</Text>
              </Text>
            </View>
          ))}
          <Text style={styles.lgText}>今週 {p.days}日走った</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function How({ color, k, v }: { color: string; k: string; v: string }) {
  return (
    <View style={styles.how}>
      <View style={[styles.sw, { backgroundColor: color }]} />
      <Text style={styles.howK}>{k}</Text>
      <Text style={styles.howV}>{v}</Text>
    </View>
  );
}

/** 全国：1人あたりの貢献ptで比べるチームのランキング */
export function NationalView({ leagueId }: { leagueId: string }) {
  const { data, error } = useAsync(() => loadNational(leagueId), [leagueId]);
  if (!data) return error ? <EmptyCard title="読み込めませんでした" /> : <ActivityIndicator color={Colors.brand} style={{ marginTop: 24 }} />;
  const mine = data.rows.find((r) => r.mine);
  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.meta}>今週の全国チームランキング。1人あたりの貢献ptで比べるので、人数の少ないチームも上に行けます</Text>
      {mine ? (
        <View style={styles.you}>
          <View style={{ flex: 1 }}>
            <Text style={styles.youK}>{mine.name}</Text>
            <Text style={[styles.youBig, tabular]}>
              {mine.rank}
              <Text style={{ fontSize: 16 }}> 位</Text>
            </Text>
          </View>
          <Text style={[styles.youK, tabular]}>{data.teams.toLocaleString('ja-JP')}チーム中</Text>
        </View>
      ) : null}
      <View style={styles.card}>
        {data.rows.map((r, i) => (
          <View key={r.id}>
            {i > 0 && r.rank - data.rows[i - 1].rank > 1 ? <Text style={styles.gap}>⋯</Text> : null}
            <View style={[styles.row, styles.rowTop, r.mine && styles.rowMe]}>
              <Text style={[styles.rank, tabular, r.rank <= 3 && { color: MEDAL[r.rank - 1] }]}>{r.rank}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {r.name}
                </Text>
                <Text style={styles.lgText}>{r.members}人</Text>
              </View>
              <Text style={[styles.pt, tabular]}>
                {r.avg_pt}
                <Text style={styles.ptUnit}> pt/人</Text>
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { fontSize: 12, color: Colors.textMuted, lineHeight: 18 },
  you: { backgroundColor: Colors.card, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'flex-end' },
  youK: { fontSize: 12, color: Colors.text, opacity: 0.85 },
  youBig: { fontSize: 40, color: Colors.text, lineHeight: 44, fontFamily: Fonts.num },
  youDelta: { fontSize: 18, color: Colors.text, fontFamily: Fonts.num },
  youUp: { fontSize: 11, color: Colors.text, fontWeight: '700' },
  card: { backgroundColor: Colors.card, borderRadius: 16, overflow: 'hidden' },
  row: { paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: '#262626' },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowMe: { backgroundColor: Colors.brandTint },
  rank: { width: 24, textAlign: 'center', fontSize: 16, color: Colors.text },
  name: { fontSize: FontSize.body, color: Colors.text, fontWeight: '700' },
  stack: { flexDirection: 'row', height: 6, borderRadius: 9, overflow: 'hidden', gap: 1, backgroundColor: Colors.track },
  pt: { fontSize: 17, color: Colors.text, minWidth: 56, textAlign: 'right' },
  ptUnit: { fontSize: 11, color: Colors.textMuted },
  det: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, columnGap: 14, paddingTop: 10, paddingLeft: 36 },
  fold: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#262626', alignItems: 'center' },
  foldText: { fontSize: 13, color: Colors.textMuted },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  lg: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sw: { width: 10, height: 10, borderRadius: 3 },
  lgText: { fontSize: 12, color: Colors.textSub },
  howH: { fontSize: 15, color: Colors.text, fontWeight: '800', marginBottom: 4 },
  how: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  howK: { flex: 1, fontSize: 13, color: Colors.textSub },
  howV: { fontSize: 12, color: Colors.text, fontWeight: '700', maxWidth: '45%', textAlign: 'right' },
  howNote: { fontSize: 12, color: Colors.textMuted, lineHeight: 18, marginTop: 8 },
  gap: { textAlign: 'center', color: Colors.textFaint, paddingVertical: 2, borderTopWidth: 1, borderTopColor: '#262626' },
});
