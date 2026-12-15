import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { showDialog } from '@/components/dialog';
import { Card, H2, PrimaryButton } from '@/components/ui';
import { Colors, FontSize, Radius } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';

export type LeagueEvent = {
  id: string; title: string; starts_at: string; place: string; note: string | null; can_edit: boolean; host: string | null;
  going: boolean; going_count: number; attendees: { name: string; avatar_color: number; avatar_url: string | null }[];
};

// ---- データ ----
const nextSat = (() => {
  const d = new Date(Date.now() + 9 * 3600_000);
  const add = (6 - d.getUTCDay() + 7) % 7 || 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add, 7 - 9, 0)).toISOString();
})();
const nextWed = (() => {
  const d = new Date(Date.now() + 9 * 3600_000);
  const add = (3 - d.getUTCDay() + 7) % 7 || 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add, 19 - 9, 30)).toISOString();
})();
const P = (name: string, c: number) => ({ name, avatar_color: c, avatar_url: null });
let sample: LeagueEvent[] = [
  { id: 'e1', title: '土曜朝練 15km', starts_at: nextSat, place: '二子玉川駅 東口', note: 'キロ5分半くらいでゆっくり。終わったらカフェ', can_edit: true, host: 'ゆう', going: true, going_count: 6,
    attendees: [P('ゆう', 7), P('たけし', 0), P('みさき', 1), P('さとみ', 3), P('あや', 5), P('なお', 2)] },
  { id: 'e2', title: '水曜ナイト坂ダッシュ', starts_at: nextWed, place: '二子玉の坂 下', note: null, can_edit: false, host: 'りょう', going: false, going_count: 3,
    attendees: [P('りょう', 6), P('ケンタ', 2), P('こうじ', 4)] },
].sort((a, b) => a.starts_at.localeCompare(b.starts_at));

export async function loadEvents(lg: string): Promise<LeagueEvent[]> {
  if (!supabase) return sample.map((e) => ({ ...e }));
  const { data, error } = await supabase.rpc('league_events_list', { lg });
  if (error) throw error;
  return data as LeagueEvent[];
}

export async function setGoing(e: LeagueEvent, on: boolean) {
  if (!supabase) {
    sample = sample.map((x) => (x.id === e.id ? { ...x, going: on, going_count: x.going_count + (on ? 1 : -1), attendees: on ? [...x.attendees, P('ゆう', 7)] : x.attendees.filter((a) => a.name !== 'ゆう') } : x));
    return;
  }
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = on
    ? await supabase.from('event_attendees').insert({ event_id: e.id, user_id: me })
    : await supabase.from('event_attendees').delete().eq('event_id', e.id).eq('user_id', me);
  if (error) throw error;
}

async function createEvent(lg: string, v: { title: string; startsAt: Date; place: string; note: string }) {
  if (!supabase) {
    sample = [...sample, { id: `e${Date.now()}`, title: v.title, starts_at: v.startsAt.toISOString(), place: v.place, note: v.note || null, can_edit: true, host: 'ゆう', going: true, going_count: 1, attendees: [P('ゆう', 7)] }]
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    return;
  }
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('league_events').insert({ league_id: lg, title: v.title, starts_at: v.startsAt.toISOString(), place: v.place, note: v.note || null, created_by: me });
  if (error) throw error;
}

async function deleteEvent(id: string) {
  if (!supabase) {
    sample = sample.filter((e) => e.id !== id);
    return;
  }
  const { error } = await supabase.from('league_events').delete().eq('id', id);
  if (error) throw error;
}

const DOW = ['日', '月', '火', '水', '木', '金', '土'];
export function fmtEventDate(iso: string) {
  const j = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return { md: `${j.getUTCMonth() + 1}/${j.getUTCDate()}`, dow: DOW[j.getUTCDay()], hm: `${j.getUTCHours()}:${String(j.getUTCMinutes()).padStart(2, '0')}` };
}

// ---- 画面 ----
/** 練習会の告知と参加表明（チーム画面の一部） */
export function EventsSection({ leagueId }: { leagueId: string }) {
  const q = useAsync(() => loadEvents(leagueId), [leagueId]);
  const [form, setForm] = useState(false);
  const toggle = async (e: LeagueEvent) => {
    try {
      await setGoing(e, !e.going);
      q.reload();
    } catch {
      showDialog('できませんでした', 'しばらくしてからもう一度お試しください。');
    }
  };
  const remove = (e: LeagueEvent) =>
    showDialog('この練習会を取り消す', `「${e.title}」の告知を消します。参加表明した人にも見えなくなります。`, [
      { text: 'やめる', style: 'cancel' },
      { text: '取り消す', style: 'destructive', onPress: () => deleteEvent(e.id).then(q.reload).catch(() => showDialog('取り消せませんでした')) },
    ]);

  return (
    <View style={{ gap: 8 }}>
      <H2
        right={
          !form ? (
            <Pressable onPress={() => setForm(true)} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.link}>＋ 告知する</Text>
            </Pressable>
          ) : undefined
        }>
        練習会
      </H2>
      {form ? (
        <EventForm
          onCancel={() => setForm(false)}
          onSubmit={async (v) => {
            await createEvent(leagueId, v);
            setForm(false);
            q.reload();
          }}
        />
      ) : null}
      {q.data && q.data.length === 0 && !form ? (
        <Card style={{ gap: 6, alignItems: 'center', paddingVertical: 20 }}>
          <Text style={styles.emptyTitle}>予定されている練習会はありません</Text>
          <Text style={styles.emptyBody}>一緒に走る日を告知すると、メンバーに通知が届きます。</Text>
        </Card>
      ) : null}
      {(q.data ?? []).map((e) => {
        const d = fmtEventDate(e.starts_at);
        return (
          <Card key={e.id} style={{ gap: 12 }} padding={14}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={styles.date}>
                <Text style={styles.dateMd}>{d.md}</Text>
                <Text style={styles.dateDow}>
                  {d.dow} {d.hm}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.title}>{e.title}</Text>
                <Text style={styles.place}>{e.place}</Text>
                {e.note ? <Text style={styles.note}>{e.note}</Text> : null}
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flexDirection: 'row', flex: 1, alignItems: 'center' }} accessible accessibilityLabel={`参加 ${e.going_count}人`}>
                {e.attendees.slice(0, 4).map((a, i) => (
                  <View key={i} style={{ marginRight: -8 }}>
                    <Avatar name={a.name} size={30} colorIndex={a.avatar_color} url={a.avatar_url} ring={Colors.card} ringWidth={2} />
                  </View>
                ))}
                <Text style={styles.count} numberOfLines={1}>{e.going_count}人が参加</Text>
              </View>
              {e.can_edit ? (
                <Pressable onPress={() => remove(e)} accessibilityRole="button" hitSlop={8}>
                  <Text style={styles.cancel}>取り消す</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => toggle(e)}
                accessibilityRole="button"
                accessibilityState={{ selected: e.going }}
                style={[styles.goBtn, e.going ? { backgroundColor: Colors.brandTint, borderColor: Colors.brand } : { backgroundColor: Colors.brand, borderColor: Colors.brand }]}>
                <Text style={[styles.goText, { color: e.going ? Colors.brand : Colors.onBrand }]}>{e.going ? '参加する ✓' : '行く'}</Text>
              </Pressable>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

const DAY_CHOICES = Array.from({ length: 14 }, (_, i) => i + 1);
const TIME_CHOICES = ['6:00', '7:00', '8:00', '9:00', '18:30', '19:30', '20:00'];

function EventForm({ onSubmit, onCancel }: { onSubmit: (v: { title: string; startsAt: Date; place: string; note: string }) => Promise<void>; onCancel: () => void }) {
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(((6 - new Date().getDay() + 7) % 7) || 7); // 次の土曜
  const [time, setTime] = useState('7:00');
  const [busy, setBusy] = useState(false);
  const startsAt = (() => {
    const j = new Date(Date.now() + 9 * 3600_000);
    const [h, m] = time.split(':').map(Number);
    return new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate() + day, h - 9, m));
  })();
  const d = fmtEventDate(startsAt.toISOString());
  const ok = title.trim() && place.trim();
  const submit = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      await onSubmit({ title: title.trim(), place: place.trim(), note: note.trim(), startsAt });
    } catch {
      showDialog('告知できませんでした', 'しばらくしてからもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ gap: 10 }}>
      <TextInput value={title} onChangeText={setTitle} placeholder="名前（例：土曜朝練 15km）" placeholderTextColor={Colors.textFaint} maxLength={30} style={styles.input} accessibilityLabel="練習会の名前" />
      <Text style={styles.label}>日にち</Text>
      <View style={styles.pills}>
        {DAY_CHOICES.map((n) => {
          const x = fmtEventDate(new Date(Date.now() + n * 86400_000).toISOString());
          const on = n === day;
          return (
            <Pressable key={n} onPress={() => setDay(n)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.pill, on && styles.pillOn]}>
              <Text style={[styles.pillText, on && { color: Colors.onBrand }]}>
                {x.md}（{x.dow}）
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.label}>時刻</Text>
      <View style={styles.pills}>
        {TIME_CHOICES.map((t) => {
          const on = t === time;
          return (
            <Pressable key={t} onPress={() => setTime(t)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.pill, on && styles.pillOn]}>
              <Text style={[styles.pillText, on && { color: Colors.onBrand }]}>{t}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextInput value={place} onChangeText={setPlace} placeholder="集合場所（例：二子玉川駅 東口）" placeholderTextColor={Colors.textFaint} maxLength={40} style={styles.input} accessibilityLabel="集合場所" />
      <TextInput value={note} onChangeText={setNote} placeholder="ひとこと（ペースや距離など・なくてもOK）" placeholderTextColor={Colors.textFaint} maxLength={200} style={styles.input} accessibilityLabel="ひとこと" />
      <Text style={styles.preview}>
        {d.md}（{d.dow}）{d.hm} に告知します。メンバー全員に通知が届きます
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={onCancel} accessibilityRole="button" style={styles.ghost}>
          <Text style={styles.ghostText}>やめる</Text>
        </Pressable>
        <PrimaryButton label={busy ? '告知中…' : '告知する'} onPress={submit} disabled={busy || !ok} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  link: { fontSize: FontSize.small, fontWeight: '700', color: Colors.brand },
  emptyTitle: { fontSize: FontSize.body, fontWeight: '600', color: Colors.text },
  emptyBody: { fontSize: FontSize.small, color: Colors.textSub, textAlign: 'center' },
  date: { width: 64, borderRadius: 12, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  dateMd: { fontSize: FontSize.h3, fontWeight: '800', color: Colors.brand },
  dateDow: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.brand },
  title: { fontSize: FontSize.body, fontWeight: '700', color: Colors.text },
  place: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textSub },
  note: { fontSize: FontSize.small, color: Colors.textMuted, lineHeight: 19 },
  count: { marginLeft: 14, flexShrink: 1, fontSize: FontSize.small, fontWeight: '600', color: Colors.textSub },
  cancel: { fontSize: FontSize.tiny, fontWeight: '600', color: Colors.textMuted, textDecorationLine: 'underline' },
  goBtn: { height: 36, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  goText: { fontSize: FontSize.small, fontWeight: '800' },
  input: { height: 46, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line, paddingHorizontal: 14, fontSize: FontSize.body, color: Colors.text, backgroundColor: Colors.card },
  label: { fontSize: FontSize.tiny, fontWeight: '700', color: Colors.textMuted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { height: 32, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: Colors.line, justifyContent: 'center', backgroundColor: Colors.card },
  pillOn: { backgroundColor: Colors.brand, borderColor: Colors.brand },
  pillText: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textSub },
  preview: { fontSize: FontSize.small, fontWeight: '600', color: Colors.brand },
  ghost: { height: 44, paddingHorizontal: 18, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 14, fontWeight: '700', color: Colors.text },
});
