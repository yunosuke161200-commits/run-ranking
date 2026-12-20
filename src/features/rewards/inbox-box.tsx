import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Btn } from '@/components/gui';
import { Colors, Line } from '@/constants/theme';
import { useAsync } from '@/lib/use-async';

import { claimInbox, type ClaimResult, loadInbox, rewardText } from './data';
import { InboxRow } from './parts';

/** 受け取りボックス（受信箱の「受け取り」タブ）。受け取れる／履歴、まとめて受け取る */
export function InboxBox() {
  const [hist, setHist] = useState(false);
  const { data, error, refreshing, refresh, reload } = useAsync(() => loadInbox(hist), [hist]);
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<ClaimResult | null>(null);
  const [fail, setFail] = useState(false);

  const claim = async (ids?: number[]) => {
    setBusy(true);
    setFail(false);
    try {
      setGot(await claimInbox(ids));
      await reload();
    } catch {
      setFail(true);
    }
    setBusy(false);
  };

  const n = !hist && data ? data.length : 0;
  return (
    <View style={{ flex: 1 }}>
      <View style={s.seg} accessibilityRole="tablist">
        {([[false, '受け取れる'], [true, '履歴']] as const).map(([k, t]) => {
          const on = hist === k;
          return (
            <Pressable key={t} onPress={() => setHist(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[s.segBtn, on && s.segOn]}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: on ? '#fff' : Colors.text }}>{t}</Text>
            </Pressable>
          );
        })}
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 16 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text} />}>
        {got && got.count > 0 ? (
          <Text style={s.toast} accessibilityLiveRegion="polite">
            {got.count}件を受け取りました（{rewardText(got)}）{got.level_up ? ` ・ Lv.${got.level_up} になりました` : ''}
          </Text>
        ) : null}
        {fail ? <Text style={[s.note, { color: Colors.down }]}>受け取れませんでした。少しおいてもう一度ためしてください。</Text> : null}
        {error ? (
          <Text style={s.note}>読み込めませんでした。下に引っぱって読み込み直してください。</Text>
        ) : !data ? (
          <ActivityIndicator color={Colors.text} style={{ marginTop: 32 }} />
        ) : data.length === 0 ? (
          <Text style={[s.note, { textAlign: 'center', marginTop: 28 }]}>{hist ? 'まだ受け取ったものはありません。' : 'いま受け取れるものはありません。\nログインボーナスやランキングの報酬がここに届きます。'}</Text>
        ) : (
          data.map((it) => <InboxRow key={it.id} item={it} onPress={hist || busy ? undefined : () => claim([it.id])} />)
        )}
      </ScrollView>
      {!hist ? (
        <View style={{ paddingHorizontal: 18, paddingBottom: 14, gap: 8 }}>
          <Text style={[s.note, { textAlign: 'center' }]}>受け取らないまま30日たつと消えます</Text>
          <Btn pri label={busy ? '受け取り中…' : `まとめて受け取る（${n}件）`} onPress={() => claim()} disabled={busy || n === 0} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  note: { fontSize: 12, color: Colors.textSub, lineHeight: 18 },
  seg: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingVertical: 10 },
  segBtn: { flex: 1, minHeight: 36, borderRadius: 18, borderWidth: Line, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  segOn: { backgroundColor: Colors.text, borderColor: Colors.text },
  toast: { fontSize: 12, color: Colors.text, fontWeight: '700', paddingVertical: 8 },
});
