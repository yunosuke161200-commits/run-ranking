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
  /** 初心者OK・ペースの目安（秒/km）・距離 */
  beginner_ok?: boolean; pace_s?: number | null; distance_km?: number | null;
};

const paceText = (e: LeagueEvent) => {
  const p = e.pace_s ? `${Math.floor(e.pace_s / 60)}'${String(e.pace_s % 60).padStart(2, '0')}"/km` : null;
  return [e.distance_km ? `${e.distance_km}km` : null, p ? `${p}くらい` : null].filter(Boolean).join('・') || null;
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
const nextSun = (() => {
  const d = new Date(Date.now() + 9 * 3600_000);
  const add = (7 - d.getUTCDay()) % 7 || 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add, 9 - 9, 0)).toISOString();
})();
const P = (name: string, c: number) => ({ name, avatar_color: c, avatar_url: null });
let sample: LeagueEvent[] = [
  { id: 'e1', title: '土曜朝練 15km', starts_at: nextSat, place: '二子玉川駅 東口', note: '10kmで抜けてもOK。終わったらカフェ', can_edit: true, host: 'ゆう', going: true, going_count: 6, beginner_ok: false, pace_s: 330, distance_km: 15,
    attendees: [P('ゆう', 7), P('たけし', 0), P('みさき', 1), P('さとみ', 3), P('あや', 5), P('なお', 2)] },
  { id: 'e3', title: 'はじめての人のゆるジョグ 5km', starts_at: nextSun, place: '兵庫島公園 入口', note: '歩いてもOK。いちばん遅い人に合わせて走ります', can_edit: false, host: 'さとみ', going: false, going_count: 2, beginner_ok: true, pace_s: 450, distance_km: 5,
    attendees: [P('さとみ', 3), P('なお', 2)] },
  { id: 'e2', title: '水曜ナイト坂ダッシュ', starts_at: nextWed, place: '二子玉の坂 下', note: null, can_edit: false, host: 'りょう', going: false, going_count: 3, beginner_ok: false, pace_s: null, distance_km: 6,
    attendees: [P('りょう', 6), P('ケンタ', 2), P('こうじ', 4)] },
].sort((a, b) => a.starts_at.localeCompare(b.starts_at));

export async function loadEvents(lg: string): Promise<LeagueEvent[]> {
  if (!supabase) return sample.map((e) => ({ ...e }));
  const [{ data, error }, extra] = await Promise.all([
    supabase.rpc('league_events_list', { lg }),
    supabase.rpc('league_events_extra', { lg }),
  ]);
  if (error) throw error;
  const x = (extra.data ?? {}) as Record<string, Pick<LeagueEvent, 'beginner_ok' | 'pace_s' | 'distance_km'>>;
  return (data as LeagueEvent[]).map((e) => ({ ...e, ...(x[e.id] ?? {}) }));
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

type EventInput = { title: string; startsAt: Date; place: string; note: string; beginnerOk: boolean; paceS: number | null };
async function createEvent(lg: string, v: EventInput) {
  if (!supabase) {
    sample = [...sample, { id: `e${Date.now()}`, title: v.title, starts_at: v.startsAt.toISOString(), place: v.place, note: v.note || null, can_edit: true, host: 'ゆう', going: true, going_count: 1, attendees: [P('ゆう', 7)], beginner_ok: v.beginnerOk, pace_s: v.paceS }]
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    return;
  }
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('league_events').insert({ league_id: lg, title: v.title, starts_at: v.startsAt.toISOString(), place: v.place, note: v.note || null, created_by: me, beginner_ok: v.beginnerOk, pace_s: v.paceS });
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
    if (e.going) {
      showDialog('参加をやめる', `「${e.title}」の参加予定を取り消します。`, [
        { text: 'そのまま', style: 'cancel' },
        { text: '参加をやめる', style: 'destructive', onPress: () => setGoing(e, false).then(q.reload).catch(() => showDialog('できませんでした')) },
      ]);
      return;
    }
    try {
      await setGoing(e, !e.going);
      q.reload();
    } catch {
      showDialog('できませんでした', 'しばらくしてからもう一度お試しください。');
    }
  };
  const remove = (e: LeagueEvent) =>
    showDialog('この練習会の告知を消す', `「${e.title}」の告知を消します。参加予定の人にも見えなくなります。`, [
      { text: 'やめる', style: 'cancel' },
      { text: '消す', style: 'destructive', onPress: () => deleteEvent(e.id).then(q.reload).catch(() => showDialog('取り消せませんでした')) },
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
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                  {e.beginner_ok ? <Text style={[styles.tag, styles.tagOn]}>初心者OK</Text> : null}
                  {paceText(e) ? <Text style={styles.tag}>{paceText(e)}</Text> : null}
                  {e.host ? <Text style={styles.tag}>主催 {e.host}</Text> : null}
                </View>
                {e.note ? <Text style={styles.note}>{e.note}</Text> : null}
              </View>
              {e.can_edit ? (
                <Pressable onPress={() => remove(e)} accessibilityRole="button" accessibilityLabel="告知を消す" hitSlop={8} style={{ alignSelf: 'flex-start' }}>
                  <Text style={styles.cancel}>告知を消す</Text>
                </Pressable>
              ) : null}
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
              <Pressable
                onPress={() => toggle(e)}
                accessibilityRole="button"
                accessibilityState={{ selected: e.going }}
                accessibilityLabel={e.going ? '参加予定。押すと参加をやめます' : '参加する'}
                style={[styles.goBtn, e.going ? { backgroundColor: Colors.brandTint, borderColor: Colors.brand } : { backgroundColor: Colors.brand, borderColor: Colors.brand }]}>
                <Text style={[styles.goText, { color: e.going ? Colors.brand : Colors.onBrand }]}>{e.going ? '参加予定 ✓' : '参加する'}</Text>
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

const PACE_CHOICES: { key: number | null; label: string }[] = [
  { key: null, label: '決めない' }, { key: 300, label: "5'00\"" }, { key: 330, label: "5'30\"" }, { key: 360, label: "6'00\"" }, { key: 390, label: "6'30\"" }, { key: 420, label: "7'00\"" }, { key: 480, label: "8'00\"" },
];

function EventForm({ onSubmit, onCancel }: { onSubmit: (v: EventInput) => Promise<void>; onCancel: () => void }) {
  const [beginnerOk, setBeginnerOk] = useState(false);
  const [paceS, setPaceS] = useState<number | null>(null);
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
      await onSubmit({ title: title.trim(), place: place.trim(), note: note.trim(), startsAt, beginnerOk, paceS });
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
      <Text style={styles.label}>ペースの目安（1kmあたり）</Text>
      <View style={styles.pills}>
        {PACE_CHOICES.map((c) => {
          const on = c.key === paceS;
          return (
            <Pressable key={String(c.key)} onPress={() => setPaceS(c.key)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.pill, on && styles.pillOn]}>
              <Text style={[styles.pillText, on && { color: Colors.onBrand }]}>{c.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={() => setBeginnerOk(!beginnerOk)} accessibilityRole="checkbox" accessibilityState={{ checked: beginnerOk }} style={[styles.pill, { alignSelf: 'flex-start' }, beginnerOk && styles.pillOn]}>
        <Text style={[styles.pillText, beginnerOk && { color: Colors.onBrand }]}>{beginnerOk ? '✓ ' : ''}初心者OK（歩いても・途中で抜けても大丈夫）</Text>
      </Pressable>
      <TextInput value={note} onChangeText={setNote} placeholder="ひとこと（距離や集合後の予定など・なくてもOK）" placeholderTextColor={Colors.textFaint} maxLength={200} style={styles.input} accessibilityLabel="ひとこと" />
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
  tag: { fontSize: 11, fontWeight: '700', color: Colors.textSub, borderWidth: 1, borderColor: Colors.line, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  tagOn: { color: Colors.brand, borderColor: Colors.brand, backgroundColor: Colors.brandTint },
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
