import Slider from '@react-native-community/slider';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { showDialog } from '@/components/dialog';
import { Avatar } from '@/components/avatar';
import { IconChevronRight } from '@/components/icons';
import { Card, EmptyCard, H2, cardStyle, fmtKm, fmtNum, fmtWhen } from '@/components/ui';
import { Colors, FontSize, Space, tabular } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';

import { blockUser, buyCosmetic, follow, reportUser, FRAME_STYLE, type Frame, hallLabel, loadFrames, loadProfile, type ProfilePage, unfollow, updateMyProfile } from './data';

const MEDAL_TEXT = [Colors.goldText, Colors.textSub, Colors.bronzeText];

function LockIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={Colors.textMuted} strokeWidth={2.5} strokeLinecap="round">
      <Rect x={5} y={11} width={14} height={10} rx={2} />
      <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </Svg>
  );
}

/** S-50 マイページ／S-51 他の人のページ（userIdなしは自分） */
export function ProfileScreen({ userId }: { userId?: string }) {
  const p = useAsync(() => loadProfile(userId ?? null), [userId]);
  const isSelf = !userId || p.data?.is_me;
  const frames = useAsync(() => (isSelf ? loadFrames() : Promise.resolve([] as Frame[])), [isSelf]);
  const data = p.data;

  return (
    <SafeAreaView style={styles.safe} edges={userId ? [] : ['top']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={p.refreshing} onRefresh={p.refresh} tintColor={Colors.brand} />}>
        {p.error ? <EmptyCard title="ページを開けませんでした" body="下に引っぱって読み込み直してください。" /> : null}
        {!data ? (
          !p.error && <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} />
        ) : (
          <>
            <Header d={data} onChange={(patch) => p.setData({ ...data, ...patch })} reload={p.reload} />
            {!data.can_view ? (
              <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28, paddingHorizontal: 20 }}>
                <LockIcon size={36} />
                <Text style={styles.cardTitle}>鍵アカウントです</Text>
                <Text style={styles.hiddenText}>
                  {data.follow_status === 'pending'
                    ? `申請しました。${data.name}さんが承認すると記録とルートが見えます`
                    : 'フォローを申請して承認されると、記録とルートが見えるようになります。同じチームのメンバーなら申請なしで見えます'}
                </Text>
              </Card>
            ) : (
              <>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Stat label="今年の距離" value={fmtNum(data.year?.km ?? 0)} unit="km" />
                  <Stat label="今年の回数" value={fmtNum(data.year?.count ?? 0)} unit="回" />
                  <Stat label="獲得標高" value={fmtNum(data.year?.elev ?? 0)} unit="m" />
                </View>

                <View style={{ gap: 8 }}>
                  <H2>殿堂入り</H2>
                  {data.hall && data.hall.length ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                      {data.hall.map((h, i) => (
                        <View key={i} style={[cardStyle, styles.hall, { borderTopColor: [Colors.gold, Colors.silver, Colors.bronze][h.rank - 1] }]}>
                          <Text style={[styles.hallRank, tabular, { color: MEDAL_TEXT[h.rank - 1] }]}>{h.rank}位</Text>
                          <Text style={styles.hallWhat}>{hallLabel(h)}</Text>
                          <Text style={styles.hallWhere}>{h.place}</Text>
                        </View>
                      ))}
                    </ScrollView>
                  ) : (
                    <Text style={styles.muted}>週・月・年で3位以内に入ると、ここに残ります。</Text>
                  )}
                </View>

                {isSelf ? <SelfSettings d={data} frames={frames.data ?? []} onChange={(patch) => p.setData({ ...data, ...patch })} reloadFrames={frames.reload} /> : null}

                <View style={{ gap: 8 }}>
                  <H2>最近の記録</H2>
                  {data.recent && data.recent.length ? (
                    data.recent.map((r) => (
                      <Pressable
                        key={r.id}
                        onPress={() => router.push({ pathname: '/activity/[id]', params: { id: r.id } })}
                        accessibilityRole="button"
                        style={({ pressed }) => [cardStyle, styles.recent, pressed && { opacity: 0.7 }]}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.recentTitle}>{runTitle(r.started_at)}</Text>
                          <Text style={styles.recentWhen}>
                            {fmtWhen(r.started_at)}
                            {r.status === 'pending' ? '・確認中' : r.status === 'excluded' ? '・順位に入っていません' : ''}
                          </Text>
                        </View>
                        <Text style={[styles.recentDist, tabular]}>{fmtKm(r.distance_m)}km</Text>
                        <IconChevronRight color={Colors.textMuted} />
                      </Pressable>
                    ))
                  ) : (
                    <Text style={styles.muted}>まだ記録がありません。</Text>
                  )}
                </View>

                {isSelf ? (
                  <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={styles.settings}>
                    <Text style={styles.settingsText}>設定・連携・退会</Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** 時刻からの記録の呼び名（例：朝ラン） */
export function runTitle(iso: string, distanceM?: number, elevationM?: number) {
  // 1kmあたり40m以上登っていれば山道とみなす
  if (distanceM && elevationM && distanceM >= 3000 && elevationM / (distanceM / 1000) >= 40) return 'トレイルラン';
  const h = new Date(new Date(iso).getTime() + 9 * 3600_000).getUTCHours();
  if (h < 4) return '深夜ラン';
  if (h < 10) return '朝ラン';
  if (h < 15) return '昼ラン';
  if (h < 18) return '夕方ラン';
  return '夜ラン';
}

function Header({ d, onChange, reload }: { d: ProfilePage; onChange: (p: Partial<ProfilePage>) => void; reload: () => void }) {
  const ring = d.frame ? FRAME_STYLE[d.frame]?.color ?? Colors.line : Colors.line;
  const [busy, setBusy] = useState(false);
  const label = d.follow_status === 'accepted' ? 'フォロー中' : d.follow_status === 'pending' ? '申請中' : d.is_private ? 'フォロー申請' : 'フォローする';
  const on = !d.follow_status;
  const press = async () => {
    setBusy(true);
    try {
      if (d.follow_status) {
        await unfollow(d.id);
        onChange({ follow_status: null, followers: d.follow_status === 'accepted' ? d.followers - 1 : d.followers });
        reload();
      } else {
        const st = await follow(d.id);
        onChange({ follow_status: st, followers: st === 'accepted' ? d.followers + 1 : d.followers });
        if (st === 'accepted') reload();
      }
    } catch {
      showDialog('できませんでした', 'しばらくしてからもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingTop: 4 }}>
      <View style={{ width: 96, height: 96, borderRadius: 48, padding: 4, backgroundColor: ring }}>
        <Avatar name={d.name} size={88} colorIndex={d.avatar_color} url={d.avatar_url} ring={Colors.card} ringWidth={3} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={[styles.name, { color: d.name_color ?? (d.is_me ? Colors.brand : Colors.text) }]} accessibilityRole="header">
          {d.name}
        </Text>
        {d.is_private ? (
          <View accessible accessibilityLabel="鍵アカウント">
            <LockIcon />
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
        <Text style={[styles.lv, tabular]}>Lv.{d.level}</Text>
        {d.title ? <Text style={styles.title}>{d.title}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 24, marginTop: 4 }}>
        <Count n={d.followers} label="フォロワー" />
        <Count n={d.following} label="フォロー中" />
        <Count n={d.leagues} label="チーム" />
      </View>
      {!d.is_me ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
        <Pressable
          onPress={press}
          disabled={busy}
          accessibilityRole="button"
          style={[styles.followBtn, on ? { backgroundColor: Colors.brand, borderColor: Colors.brand } : { borderColor: Colors.line }]}>
          <Text style={[styles.followText, { color: on ? Colors.onBrand : Colors.text }]}>{label}</Text>
        </Pressable>
        <Pressable onPress={() => moreMenu(d)} accessibilityRole="button" accessibilityLabel="その他（通報・ブロック）" style={styles.more}>
          <Text style={styles.moreText}>…</Text>
        </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function moreMenu(d: ProfilePage) {
  showDialog(d.name, undefined, [
    {
      text: '通報する',
      onPress: () =>
        showDialog(`${d.name}さんを通報する`, '理由を選んでください。チームの管理者に知らせます。', [
          { text: 'なりすまし・不適切な名前', onPress: () => reportUser(d.id, 'profile').then(() => showDialog('通報しました')) },
          { text: '嫌がらせ', onPress: () => reportUser(d.id, 'harassment').then(() => showDialog('通報しました')) },
          { text: 'やめる', style: 'cancel' },
        ]),
    },
    {
      text: 'ブロックする',
      style: 'destructive',
      onPress: () =>
        showDialog(`${d.name}さんをブロック`, 'お互いの記録・ルート・応援が見えなくなり、フォローも外れます。相手に通知は届きません。設定からいつでも解除できます。', [
          { text: 'やめる', style: 'cancel' },
          {
            text: 'ブロックする',
            style: 'destructive',
            onPress: () => blockUser(d.id).then(() => (router.canGoBack() ? router.back() : router.replace('/'))).catch(() => showDialog('ブロックできませんでした')),
          },
        ]),
    },
    { text: 'とじる', style: 'cancel' },
  ]);
}

export function SelfSettings({ d, frames, onChange, reloadFrames }: { d: ProfilePage; frames: Frame[]; onChange: (p: Partial<ProfilePage>) => void; reloadFrames: () => void }) {
  const [mask, setMask] = useState(d.home_mask_m ?? 500);
  useEffect(() => setMask(d.home_mask_m ?? 500), [d.home_mask_m]);
  const maskText = mask >= 1000 ? `${(mask / 1000).toFixed(1).replace('.0', '')}km` : `${mask}m`;

  const pickFrame = async (f: Frame | null) => {
    if (f && !f.owned) {
      if ((d.points ?? 0) < f.price) {
        showDialog('ポイントが足りません', `${f.name}の枠は ${fmtNum(f.price)}pt です。ミッションでポイントを集めましょう。`);
        return;
      }
      showDialog(`${f.name}の枠と交換`, `${fmtNum(f.price)}pt を使います。`, [
        { text: 'やめる', style: 'cancel' },
        {
          text: '交換する',
          onPress: async () => {
            try {
              await buyCosmetic(f.id);
              await updateMyProfile({ equipped_frame: f.id });
              onChange({ points: (d.points ?? 0) - f.price, equipped_frame: f.id, frame: f.code });
              reloadFrames();
            } catch {
              showDialog('交換できませんでした');
            }
          },
        },
      ]);
      return;
    }
    try {
      await updateMyProfile({ equipped_frame: f ? f.id : null });
      onChange({ equipped_frame: f ? f.id : null, frame: f ? f.code : null });
    } catch {
      showDialog('変更できませんでした');
    }
  };

  return (
    <>
      <Card style={{ gap: 12 }}>
        <H2
          right={
            <Pressable onPress={() => router.push('/missions')} accessibilityRole="link" hitSlop={8}>
              <Text style={styles.link}>ポイント {fmtNum(d.points ?? 0)}pt</Text>
            </Pressable>
          }>
          名前の枠
        </H2>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[...frames, null].map((f) => {
            const on = f ? d.equipped_frame === f.id : !d.equipped_frame;
            return (
              <Pressable
                key={f?.id ?? 'none'}
                onPress={() => pickFrame(f)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={f ? `${f.name}の枠${f.owned ? '' : `、${f.price}ポイントで交換`}` : '枠なし'}
                style={[styles.frame, { borderColor: on ? Colors.brand : Colors.line }]}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: f ? FRAME_STYLE[f.code]?.color ?? Colors.line : Colors.line, opacity: f && !f.owned ? 0.45 : 1 }} />
                <Text style={[styles.frameLabel, { color: on ? Colors.brand : Colors.textSub }]}>{f ? (f.owned ? f.name : `${fmtNum(f.price)}pt`) : 'なし'}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={{ gap: 14 }}>
        <H2>公開範囲</H2>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.rowTitle}>鍵アカウント</Text>
            <Text style={styles.rowSub}>オンにするとフォローは承認制になります</Text>
          </View>
          <Switch
            value={d.is_private}
            onValueChange={async (v) => {
              onChange({ is_private: v });
              await updateMyProfile({ is_private: v }).catch(() => onChange({ is_private: !v }));
            }}
            trackColor={{ true: Colors.brand, false: Colors.line }}
            thumbColor="#FFFFFF"
            accessibilityLabel="鍵アカウント"
          />
        </View>
        <View style={{ gap: 6 }}>
          <View style={styles.between}>
            <Text style={styles.rowTitle}>自宅周辺を隠す範囲</Text>
            <Text style={[styles.maskVal, tabular]}>{maskText}</Text>
          </View>
          <Slider
            minimumValue={300}
            maximumValue={3000}
            step={100}
            value={mask}
            onValueChange={setMask}
            onSlidingComplete={async (v) => {
              const val = Math.round(v);
              onChange({ home_mask_m: val });
              await updateMyProfile({ home_mask_m: val }).catch(() => {});
            }}
            minimumTrackTintColor={Colors.brand}
            maximumTrackTintColor={Colors.line}
            thumbTintColor={Colors.brand}
            accessibilityLabel="自宅周辺を隠す範囲"
            style={{ height: 40 }}
          />
          <Text style={styles.rowSub}>スタートとゴールから{maskText}以内のルートは、他の人の画面に送りません</Text>
        </View>
      </Card>
    </>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View style={[cardStyle, styles.stat]}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, tabular]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        <Text style={styles.statUnit}> {unit}</Text>
      </Text>
    </View>
  );
}

function Count({ n, label }: { n: number; label: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={[styles.count, tabular]}>{fmtNum(n)}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { paddingTop: 16, paddingHorizontal: Space.l, paddingBottom: Space.xl, gap: Space.l },
  name: { fontSize: 22, fontWeight: '800' },
  lv: { fontSize: FontSize.tiny, fontWeight: '700', backgroundColor: Colors.brand, color: Colors.onBrand, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  title: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textSub },
  count: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.text },
  countLabel: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '600' },
  more: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: 18, fontWeight: '800', color: Colors.text, marginTop: -6 },
  followBtn: { width: 200, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  followText: { fontSize: FontSize.body, fontWeight: '800' },
  cardTitle: { fontSize: FontSize.body, fontWeight: '600', color: Colors.text },
  hiddenText: { fontSize: FontSize.small, color: Colors.textSub, lineHeight: 21, textAlign: 'center' },
  stat: { flex: 1, borderRadius: 12, padding: 12, gap: 4 },
  statLabel: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '600' },
  statValue: { fontSize: FontSize.h2, fontWeight: '700', color: Colors.text },
  statUnit: { fontSize: FontSize.tiny, color: Colors.textMuted },
  hall: { minWidth: 132, borderRadius: 14, padding: 12, gap: 6, borderTopWidth: 3 },
  hallRank: { fontSize: FontSize.h2, fontWeight: '700' },
  hallWhat: { fontSize: FontSize.small, fontWeight: '600', color: Colors.text },
  hallWhere: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '600' },
  muted: { fontSize: FontSize.small, color: Colors.textMuted },
  link: { fontSize: FontSize.small, fontWeight: '600', color: Colors.brand },
  frame: { flex: 1, height: 76, borderRadius: 12, borderWidth: 2, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center', gap: 6 },
  frameLabel: { fontSize: FontSize.tiny, fontWeight: '600' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  rowTitle: { fontSize: FontSize.body, fontWeight: '600', color: Colors.text },
  rowSub: { fontSize: FontSize.tiny, color: Colors.textMuted, lineHeight: 16 },
  maskVal: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.brand },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  recentTitle: { fontSize: FontSize.body, fontWeight: '600', color: Colors.text },
  recentWhen: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '600' },
  recentDist: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.text },
  settings: { height: 44, alignItems: 'center', justifyContent: 'center' },
  settingsText: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textMuted, textDecorationLine: 'underline' },
});
