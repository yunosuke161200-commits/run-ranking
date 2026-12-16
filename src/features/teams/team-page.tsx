import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { showDialog } from '@/components/dialog';
import { EmptyCard, PrimaryButton } from '@/components/ui';
import { Colors, FontSize, Radius, Space, tabular } from '@/constants/theme';
import { fmtEventDate } from '@/features/team/events';
import { useAsync } from '@/lib/use-async';

import { cancelRequest, loadTeam, paceRange, requestJoin, type PublicTeam } from './data';
import { TeamBadges, TeamMark } from './parts';

/** チームの紹介ページ（入る前に中身を見て、参加・申請できる） */
export function TeamPage({ id }: { id: string }) {
  const q = useAsync(() => loadTeam(id), [id]);
  if (q.error) return <View style={styles.pad}><EmptyCard title="読み込めませんでした" body="しばらくしてからもう一度お試しください。" /></View>;
  if (q.data === null) return <ActivityIndicator color={Colors.text} style={{ marginTop: Space.xxl }} />;
  if (!q.data) return <View style={styles.pad}><EmptyCard title="このチームは見つかりません" body="非公開になったか、なくなった可能性があります。" /></View>;
  return <Body t={q.data} onChange={(t) => q.setData(t)} />;
}

function Body({ t, onChange }: { t: PublicTeam; onChange: (t: PublicTeam) => void }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const pace = paceRange(t.pace_fast_s, t.pace_slow_s);
  const full = t.member_count >= t.max_members;

  const join = async () => {
    setBusy(true);
    try {
      const st = await requestJoin(t, msg.trim());
      onChange({ ...t, my_status: st, member_count: t.member_count + (st === 'member' ? 1 : 0) });
      if (st === 'member') {
        showDialog(`${t.name}に参加しました`, `${t.owner.name}さんとメンバーに「ようこそ」の知らせが届きます。ランキングとチームのタブにこのチームが出ます。`, [
          { text: 'あとで', style: 'cancel' },
          { text: 'チームを見る', onPress: () => router.replace('/team') },
        ]);
      }
    } catch (e) {
      const m = String((e as { message?: string }).message);
      showDialog(m.includes('league_full') ? 'このチームは満員です' : '参加できませんでした', m.includes('league_full') ? undefined : 'しばらくしてからもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };
  const cancel = () =>
    showDialog('申請を取り消す', `${t.name}への参加申請を取り消します。`, [
      { text: 'やめる', style: 'cancel' },
      { text: '取り消す', style: 'destructive', onPress: () => cancelRequest(t.id).then(() => onChange({ ...t, my_status: null })) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <TeamMark id={t.id} name={t.name} size={72} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.name} accessibilityRole="header">
              {t.name}
            </Text>
            <Text style={styles.sub}>{[t.area, `メンバー${t.member_count}人`].filter(Boolean).join('・')}</Text>
          </View>
        </View>
        <TeamBadges t={t} />
        {t.description ? <Text style={styles.desc}>{t.description}</Text> : null}

        <Pressable onPress={() => router.push({ pathname: '/user/[id]', params: { id: t.owner.id } })} accessibilityRole="button" style={styles.ownerCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar name={t.owner.name} size={40} colorIndex={t.owner.avatar_color} url={t.owner.avatar_url} ring={Colors.brand} />
            <View style={{ flex: 1 }}>
              <Text style={styles.ownerLabel}>主催</Text>
              <Text style={styles.ownerName}>{t.owner.name}</Text>
            </View>
          </View>
          {t.owner_message ? <Text style={styles.ownerMsg}>「{t.owner_message}」</Text> : null}
        </Pressable>

        <View style={styles.stats}>
          <Stat label="今週の1人あたり" value={t.week_avg_km.toFixed(1)} unit="km" />
          <Stat label="全体のチーム順位" value={t.rank ? String(t.rank) : '—'} unit={t.rank ? '位' : ''} />
          <Stat label="メンバー" value={String(t.member_count)} unit="人" />
        </View>

        {pace || t.beginner_welcome ? (
          <View style={styles.box}>
            <Text style={styles.boxTitle}>一緒に走れるか</Text>
            {pace ? <Text style={styles.boxBody}>ふだんのペースは {pace} くらいです。</Text> : null}
            {t.beginner_welcome ? <Text style={styles.boxBody}>走り始めたばかりの人も歓迎しています。練習会は途中で歩いたり、短めで抜けたりしても大丈夫です。</Text> : null}
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <Text style={styles.h2}>次の練習会</Text>
          {t.next_event ? (
            (() => {
              const d = fmtEventDate(t.next_event.starts_at);
              return (
                <View style={styles.event}>
                  <View style={styles.date}>
                    <Text style={[styles.dateMd, tabular]}>{d.md}</Text>
                    <Text style={styles.dateDow}>
                      {d.dow} {d.hm}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.eventTitle}>{t.next_event.title}</Text>
                    <Text style={styles.sub}>{t.next_event.place}</Text>
                    {t.next_event.beginner_ok ? <Text style={[styles.sub, { color: Colors.brand, fontWeight: '700' }]}>初心者OK</Text> : null}
                  </View>
                </View>
              );
            })()
          ) : (
            <Text style={styles.sub}>いまは予定がありません</Text>
          )}
        </View>

        <View style={{ gap: 8 }}>
          <Text style={styles.h2}>メンバー</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingRight: 8 }}>
            {t.members.slice(0, 12).map((m) => (
              <View key={m.id} style={{ marginRight: -8 }}>
                <Avatar name={m.name} size={36} colorIndex={m.avatar_color} url={m.avatar_url} ring={Colors.background} ringWidth={3} />
              </View>
            ))}
            {t.member_count > 12 ? <Text style={[styles.sub, { marginLeft: 16, alignSelf: 'center' }]}>ほか{t.member_count - 12}人</Text> : null}
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {t.my_status === 'member' ? (
          <PrimaryButton label="チームのページへ" onPress={() => router.replace('/team')} />
        ) : t.my_status === 'pending' ? (
          <View style={{ gap: 6 }}>
            <Text style={styles.footerNote}>参加を申請しました。{t.owner.name}さんたちが承認すると通知が届きます。</Text>
            <Pressable onPress={cancel} accessibilityRole="button" style={styles.ghost}>
              <Text style={styles.ghostText}>申請を取り消す</Text>
            </Pressable>
          </View>
        ) : full ? (
          <Text style={styles.footerNote}>このチームは満員です（{t.max_members}人まで）。</Text>
        ) : (
          <View style={{ gap: 8 }}>
            {t.join_mode === 'approval' ? (
              <TextInput
                value={msg}
                onChangeText={setMsg}
                placeholder="ひとこと（例：走り始めて1か月です）"
                placeholderTextColor={Colors.textFaint}
                maxLength={100}
                style={styles.input}
                accessibilityLabel="申請のひとこと"
              />
            ) : null}
            <PrimaryButton label={busy ? '送信中…' : t.join_mode === 'open' ? 'このチームに参加する' : '参加を申請する'} onPress={join} disabled={busy} style={{ height: 50 }} />
            <Text style={styles.footerNote}>
              {t.join_mode === 'open' ? '参加すると、メンバーにあなたの記録とランキングが見えるようになります。' : '管理者が承認すると参加できます。記録が見えるのは承認されてからです。'}
            </Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statVal, tabular]}>
        {value}
        <Text style={styles.statUnit}> {unit}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { padding: Space.l },
  content: { padding: Space.l, gap: 16, paddingBottom: Space.xl },
  name: { fontSize: 24, fontWeight: '800', color: Colors.text },
  sub: { fontSize: FontSize.small, color: Colors.textMuted },
  desc: { fontSize: 14, lineHeight: 22, color: Colors.textSub },
  h2: { fontSize: FontSize.h3, fontWeight: '800', color: Colors.text },
  ownerCard: { backgroundColor: Colors.card, borderRadius: 12, padding: 14, gap: 10 },
  ownerLabel: { fontSize: 11, fontWeight: '700', color: Colors.brand },
  ownerName: { fontSize: 16, fontWeight: '700', color: Colors.text },
  ownerMsg: { fontSize: 14, lineHeight: 21, color: Colors.textSub },
  stats: { flexDirection: 'row', backgroundColor: Colors.card, borderRadius: 12, padding: 14, gap: 8 },
  statLabel: { fontSize: 11, fontWeight: '600', color: Colors.textMuted },
  statVal: { fontSize: 22, color: Colors.text },
  statUnit: { fontSize: 12, color: Colors.textMuted },
  box: { borderRadius: 12, borderWidth: 1, borderColor: Colors.brand, backgroundColor: Colors.brandTint, padding: 14, gap: 6 },
  boxTitle: { fontSize: 14, fontWeight: '800', color: Colors.brand },
  boxBody: { fontSize: 14, lineHeight: 21, color: Colors.text },
  event: { flexDirection: 'row', gap: 12, backgroundColor: Colors.card, borderRadius: 12, padding: 12 },
  date: { width: 64, borderRadius: 10, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  dateMd: { fontSize: FontSize.h3, color: Colors.brand },
  dateDow: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.brand },
  eventTitle: { fontSize: 15, fontWeight: '700', color: Colors.text },
  footer: { paddingHorizontal: Space.l, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1, borderTopColor: Colors.track, backgroundColor: Colors.background },
  footerNote: { fontSize: 12, color: Colors.textMuted, textAlign: 'center', lineHeight: 17 },
  input: { height: 46, borderRadius: Radius.button, paddingHorizontal: 14, fontSize: FontSize.body, color: Colors.text, backgroundColor: '#2A2A2A' },
  ghost: { height: 44, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 14, fontWeight: '700', color: Colors.text },
});
