import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { showDialog } from '@/components/dialog';
import { Avatar } from '@/components/avatar';
import { EmptyCard, H2, cardStyle, fmtDuration, fmtKm, fmtPace } from '@/components/ui';
import { Colors, FontSize, Space, tabular } from '@/constants/theme';
import { runTitle } from '@/features/profile/profile-screen';
import { fmtSegTime } from '@/features/team/data';
import { useAsync } from '@/lib/use-async';

import { blockUser } from '@/features/profile/data';

import { type ActivityDetail, addComment, loadActivity, REASON_LABEL, reportActivity, setLike, setStamp, SOURCE_LABEL, type Stamp, STAMPS } from './data';
import { RouteMap } from './route-map';

const DOW = ['日', '月', '火', '水', '木', '金', '土'];
function fmtDate(iso: string) {
  const j = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${j.getUTCMonth() + 1}月${j.getUTCDate()}日（${DOW[j.getUTCDay()]}）${j.getUTCHours()}:${String(j.getUTCMinutes()).padStart(2, '0')}`;
}

function Heart({ filled, color }: { filled: boolean; color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill={filled ? color : 'none'} stroke={color} strokeWidth={2} strokeLinejoin="round">
      <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
    </Svg>
  );
}
export { Heart };

/** S-21 記録の詳細 */
export function ActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, setData } = useAsync(() => loadActivity(id), [id]);
  const { width } = useWindowDimensions();

  const share = () => data && Share.share({ message: `${runTitle(data.started_at, data.distance_m, data.elevation_gain_m)} ${fmtKm(data.distance_m)}km・${fmtDuration(data.duration_s)}（ランキングラン）` });

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true, title: '記録の詳細', headerBackTitle: '戻る', headerTintColor: Colors.text, headerShadowVisible: false,
          headerStyle: { backgroundColor: Colors.background },
          headerRight: () => (
            <Pressable onPress={share} accessibilityRole="button" accessibilityLabel="共有する" hitSlop={10} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={Colors.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M12 3v13M7 8l5-5 5 5" />
                <Path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
              </Svg>
            </Pressable>
          ),
        }}
      />
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: Colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {error ? <EmptyCard title="この記録は見られません" body="削除されたか、公開範囲の外です。" /> : null}
          {!data ? (
            !error && <ActivityIndicator color={Colors.brand} style={{ marginTop: Space.xxl }} />
          ) : (
            <Body a={data} mapWidth={width - Space.l * 2} onChange={(p) => setData({ ...data, ...p })} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}

function Body({ a, mapWidth, onChange }: { a: ActivityDetail; mapWidth: number; onChange: (p: Partial<ActivityDetail>) => void }) {
  const [draft, setDraft] = useState('');
  const stats: [string, string, string?][] = [
    ['距離', fmtKm(a.distance_m), 'km'],
    ['時間', fmtDuration(a.duration_s)],
    ['ペース', fmtPace(a.duration_s, a.distance_m), '/km'],
    ['獲得標高', String(Math.round(a.elevation_gain_m)), 'm'],
    ['平均心拍', a.avg_hr ? String(a.avg_hr) : '—'],
    ['ケイデンス', a.avg_cadence ? String(a.avg_cadence) : '—'],
  ];
  const ok = a.status === 'accepted';
  const statusColor = a.status === 'accepted' ? Colors.up : a.status === 'pending' ? Colors.goldText : Colors.down;

  const toggleLike = async () => {
    const on = !a.liked;
    onChange({ liked: on, likes: a.likes + (on ? 1 : -1) });
    try {
      await setLike(a.id, on);
    } catch {
      onChange({ liked: !on, likes: a.likes });
    }
  };
  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    onChange({ comments: [...a.comments, { id: `tmp${Date.now()}`, name: 'あなた', avatar_color: 7, text, mine: true }] });
    await addComment(a.id, text).catch(() => showDialog('送れませんでした'));
  };
  const toggleStamp = async (k: Stamp) => {
    const cur = a.stamps.find((x) => x.stamp === k);
    const on = !cur?.mine;
    const next = cur
      ? a.stamps.map((x) => (x.stamp === k ? { ...x, mine: on, count: x.count + (on ? 1 : -1) } : x)).filter((x) => x.count > 0)
      : [...a.stamps, { stamp: k, count: 1, mine: true }];
    onChange({ stamps: next });
    await setStamp(a.id, k, on).catch(() => onChange({ stamps: a.stamps }));
  };
  const report = () =>
    showDialog('この記録を通報する', '理由を選んでください。チームの管理者に知らせます。', [
      { text: '乗り物を使っていそう', onPress: () => reportActivity(a.id, 'vehicle').then(() => showDialog('通報しました', '管理者が確認します。')) },
      { text: '不適切な内容', onPress: () => reportActivity(a.id, 'inappropriate').then(() => showDialog('通報しました', '管理者が確認します。')) },
      {
        text: `${a.name}さんをブロック`,
        style: 'destructive',
        onPress: () =>
          showDialog(`${a.name}さんをブロック`, 'お互いの記録・ルート・応援が見えなくなり、フォローも外れます。設定からいつでも解除できます。', [
            { text: 'やめる', style: 'cancel' },
            { text: 'ブロックする', style: 'destructive', onPress: () => blockUser(a.user_id).then(() => router.back()).catch(() => showDialog('ブロックできませんでした')) },
          ]),
      },
      { text: 'やめる', style: 'cancel' },
    ]);

  return (
    <>
      <Pressable
        onPress={() => router.push(a.is_me ? '/me' : { pathname: '/user/[id]', params: { id: a.user_id } })}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={a.name} size={44} colorIndex={a.avatar_color} url={a.avatar_url} ring={a.is_me ? Colors.brand : null} />
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={[styles.who, { color: a.is_me ? Colors.brand : Colors.text }]}>
            {a.is_me ? 'あなた' : a.name} {a.title ? <Text style={styles.whoTitle}>{a.title}</Text> : null}
          </Text>
          <Text style={styles.sub}>
            {fmtDate(a.started_at)}・{SOURCE_LABEL[a.source] ?? a.source} から取り込み
          </Text>
        </View>
      </Pressable>
      <Text style={styles.h1} accessibilityRole="header">
        {runTitle(a.started_at, a.distance_m, a.elevation_gain_m)}
      </Text>
      {a.event ? (
        <View style={styles.event}>
          <Text style={styles.eventTitle}>練習会で走りました</Text>
          <Text style={styles.eventBody}>
            {a.event.title}・{a.event.place}・{a.event.runners}人参加
          </Text>
        </View>
      ) : null}

      <RouteMap a={a} width={mapWidth} />

      <View style={styles.grid}>
        {stats.map(([label, v, unit]) => (
          <View key={label} style={[cardStyle, styles.stat]}>
            <Text style={styles.statLabel}>{label}</Text>
            <Text style={[styles.statValue, tabular]}>
              {v}
              {unit && v !== '—' ? <Text style={styles.statUnit}> {unit}</Text> : null}
            </Text>
          </View>
        ))}
      </View>

      <View style={[styles.check, { backgroundColor: ok ? 'rgba(61,220,143,0.12)' : a.status === 'pending' ? 'rgba(255,200,61,0.16)' : 'rgba(255,107,107,0.12)' }]}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={statusColor} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />
          {ok ? <Path d="M8.5 12l2.5 2.5 4.5-5" /> : <Path d="M12 8v5M12 16h.01" />}
        </Svg>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={[styles.checkTitle, { color: statusColor }]}>
            {ok ? (a.check_kind === 'simple' ? '簡易チェック済み・ランキングに反映' : 'チェック済み・ランキングに反映') : a.status === 'pending' ? '確認中' : '順位に入っていません'}
          </Text>
          <Text style={styles.checkSub}>
            {ok
              ? a.check_kind === 'simple'
                ? '歩数と心拍がないため、出どころ・ペース・重複・GPSで確認しました'
                : '出どころ・ペース・歩数・心拍・重複・GPS すべて問題なし'
              : REASON_LABEL[a.status_reason ?? ''] ?? ''}
          </Text>
        </View>
      </View>

      {a.is_me && a.notes?.length
        ? a.notes.map((n) => (
            <Text key={n} style={styles.checkSub}>
              ・{REASON_LABEL[n] ?? ''}
            </Text>
          ))
        : null}

      {a.is_me && (a.xp || a.checkpoints.length) ? (
        <View style={{ gap: 8 }}>
          <H2>この記録で手に入れたもの</H2>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {a.xp ? <Text style={[styles.pillBrand, tabular]}>+{a.xp} XP</Text> : null}
            {a.checkpoints.map((c) => (
              <Text key={c.name} style={styles.pillGray}>
                {c.name}スポット +{c.bonus}pt
              </Text>
            ))}
          </View>
        </View>
      ) : null}

      {a.segments.length ? (
        <View style={{ gap: 8 }}>
          <H2>通った区間</H2>
          <View style={[cardStyle, { borderRadius: 16, overflow: 'hidden' }]}>
            {a.segments.map((s, i) => (
              <View key={s.name} style={[styles.segRow, i > 0 && { borderTopWidth: 1, borderTopColor: Colors.track }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.segName}>{s.name}</Text>
                  <Text style={styles.segSub}>
                    チームで {s.rank}位／{s.runners}人{s.king && s.rank !== 1 ? `・区間王は${s.king}` : s.rank === 1 ? '・区間王' : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text style={[styles.segTime, tabular]}>{fmtSegTime(s.time)}</Text>
                  {s.pb ? <Text style={styles.pb}>自己ベスト</Text> : null}
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {ok ? (
        <View style={{ gap: 10 }}>
          <H2
            right={
              <Pressable
                onPress={toggleLike}
                accessibilityRole="button"
                accessibilityState={{ selected: a.liked }}
                accessibilityLabel={`いいね ${a.likes}件`}
                style={[styles.like, a.liked ? { backgroundColor: 'rgba(255,107,107,0.14)', borderColor: Colors.down } : { backgroundColor: Colors.card, borderColor: Colors.line }]}>
                <Heart filled={a.liked} color={a.liked ? Colors.down : Colors.text} />
                <Text style={[styles.likeText, tabular, { color: a.liked ? Colors.down : Colors.text }]}>{a.likes}</Text>
              </Pressable>
            }>
            応援
          </H2>
          <View style={styles.stamps}>
            {STAMPS.map(({ key, label }) => {
              const st = a.stamps.find((x) => x.stamp === key);
              const on = !!st?.mine;
              return (
                <Pressable
                  key={key}
                  onPress={() => !a.is_me && toggleStamp(key)}
                  disabled={a.is_me}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${label} ${st?.count ?? 0}件`}
                  style={[styles.stamp, on && { backgroundColor: Colors.brand, borderColor: Colors.brand }]}>
                  <Text style={[styles.stampText, on && { color: Colors.onBrand }]}>{label}</Text>
                  {st?.count ? <Text style={[styles.stampCount, tabular, on && { color: Colors.onBrand }]}>{st.count}</Text> : null}
                </Pressable>
              );
            })}
          </View>
          {a.comments.map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <Avatar name={c.name} size={32} colorIndex={c.avatar_color} ring={Colors.card} ringWidth={0} />
              <View style={[cardStyle, styles.bubble]}>
                <Text style={styles.bubbleName}>{c.mine ? 'あなた' : c.name}</Text>
                <Text style={styles.bubbleText}>{c.text}</Text>
              </View>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="ひとこと応援する"
              placeholderTextColor={Colors.textMuted}
              maxLength={60}
              returnKeyType="send"
              onSubmitEditing={send}
              accessibilityLabel="ひとこと応援"
              style={styles.input}
            />
            <Pressable onPress={send} accessibilityRole="button" accessibilityLabel="送る" style={styles.send}>
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.onBrand} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M5 12h14M13 6l6 6-6 6" />
              </Svg>
            </Pressable>
          </View>
        </View>
      ) : null}

      {!a.is_me ? (
        <Pressable onPress={report} accessibilityRole="button" style={styles.report}>
          <Text style={styles.reportText}>この記録を通報する</Text>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.l, paddingTop: Space.s, paddingBottom: Space.xl, gap: Space.l },
  who: { fontSize: FontSize.body, fontWeight: '600' },
  whoTitle: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '600' },
  sub: { fontSize: FontSize.small, color: Colors.textMuted },
  h1: { fontSize: 22, fontWeight: '800', color: Colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { width: '31.6%', flexGrow: 1, borderRadius: 12, padding: 12, gap: 4 },
  statLabel: { fontSize: FontSize.tiny, color: Colors.textMuted, fontWeight: '600' },
  statValue: { fontSize: 22, fontWeight: '700', color: Colors.text },
  statUnit: { fontSize: FontSize.small, color: Colors.textMuted },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14 },
  checkTitle: { fontSize: 14, fontWeight: '600' },
  checkSub: { fontSize: FontSize.tiny, color: Colors.textSub, lineHeight: 16 },
  pillBrand: { backgroundColor: Colors.brand, color: Colors.onBrand, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, fontSize: FontSize.small, fontWeight: '700', overflow: 'hidden' },
  pillGray: { backgroundColor: Colors.track, color: Colors.text, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, fontSize: FontSize.small, fontWeight: '600', overflow: 'hidden' },
  segRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  segName: { fontSize: FontSize.body, fontWeight: '600', color: Colors.text },
  segSub: { fontSize: FontSize.tiny, color: Colors.textMuted },
  segTime: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.text },
  pb: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.onBrand, backgroundColor: Colors.brand, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  event: { backgroundColor: Colors.brandTint, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, gap: 2, marginTop: -6 },
  eventTitle: { fontSize: FontSize.small, fontWeight: '800', color: Colors.brand },
  eventBody: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textSub },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stamp: { height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.card, flexDirection: 'row', alignItems: 'center', gap: 6 },
  stampText: { fontSize: FontSize.small, fontWeight: '700', color: Colors.text },
  stampCount: { fontSize: FontSize.small, fontWeight: '700', color: Colors.brand },
  like: { height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  likeText: { fontSize: 14, fontWeight: '600' },
  bubble: { borderTopLeftRadius: 4, borderTopRightRadius: 14, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, paddingVertical: 8, paddingHorizontal: 12, gap: 2, flexShrink: 1 },
  bubbleName: { fontSize: FontSize.tiny, fontWeight: '600', color: Colors.textMuted },
  bubbleText: { fontSize: 14, color: Colors.text },
  input: { flex: 1, height: 44, borderRadius: 22, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.card, color: Colors.text, paddingHorizontal: 16, fontSize: 14 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center' },
  report: { alignSelf: 'center', height: 44, justifyContent: 'center' },
  reportText: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textMuted, textDecorationLine: 'underline' },
});
