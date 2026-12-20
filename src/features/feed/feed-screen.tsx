import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { Btn, Cap, FolderTabs, Num, plate } from '@/components/gui';
import { fmtDuration, fmtKm, fmtPace, fmtWhen } from '@/components/ui';
import { Colors, Line } from '@/constants/theme';
import { type FeedItem, loadFeed, setLike } from '@/features/activity/data';
import { RouteSketch } from '@/features/activity/route-map';
import { runTitle } from '@/features/profile/profile-screen';
import { loadMyLeagues } from '@/features/team/data';
import { useAsync } from '@/lib/use-async';

import { loadJoins, sendWelcome } from './joins';

type Filter = 'all' | 'team' | 'following';

/** みんなのラン（地図の上のウィンドウ）。すべて／チーム／フレンドで、記録を縦に並べる */
export function FeedScreen() {
  const [filter, setFilter] = useState<Filter>('all');
  const feed = useAsync(loadFeed, []);
  const league = useAsync(async () => (await loadMyLeagues())[0] ?? null, []);
  const joins = useAsync(loadJoins, []);
  const { width } = useWindowDimensions();
  const mapW = Math.min(width, 520) - 24 - 36 - 3;

  const refresh = () => {
    feed.refresh();
    league.reload();
    joins.reload();
  };
  const like = async (f: FeedItem) => {
    const on = !f.liked;
    const patch = (liked: boolean, likes: number) => feed.setData((d) => d && d.map((x) => (x.id === f.id ? { ...x, liked, likes } : x)));
    patch(on, f.likes + (on ? 1 : -1));
    await setLike(f.id, on).catch(() => patch(f.liked, f.likes));
  };

  const lg = league.data;
  const all = feed.data ?? [];
  const items = all.filter((f) => (filter === 'all' ? true : filter === 'team' ? !!lg && f.team_id === lg.id : !lg || f.team_id !== lg.id));
  // はじめてのランは先頭に出して、応援が集まるようにする
  const sorted = [...items.filter((f) => f.first_run), ...items.filter((f) => !f.first_run)];
  const newcomers = filter !== 'following' ? (joins.data ?? []).filter((j) => !j.welcomed) : [];

  return (
    <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={feed.refreshing} onRefresh={refresh} tintColor={Colors.text} />}>
      <FolderTabs<Filter>
        items={[
          { key: 'all', label: 'すべて' },
          { key: 'team', label: 'チーム' },
          { key: 'following', label: 'フレンド' },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {newcomers.length ? (
        <View style={{ marginBottom: 6 }}>
          <Cap>新しく入った仲間</Cap>
          {newcomers.map((j) => (
            <View key={j.id} style={s.joinRow}>
              <Avatar name={j.name} size={32} colorIndex={j.avatar_color} url={j.avatar_url} ringWidth={1.5} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }}>{j.name}</Text>
                <Text style={{ fontSize: 11, color: Colors.textSub }}>
                  {j.league}に参加 ・ {j.welcomes}人が歓迎
                </Text>
              </View>
              <Btn
                sm
                label="ようこそ"
                onPress={async () => {
                  joins.setData((d) => d && d.map((x) => (x.id === j.id ? { ...x, welcomed: true, welcomes: x.welcomes + 1 } : x)));
                  await sendWelcome(j).catch(() => joins.reload());
                }}
                style={{ minHeight: 36 }}
              />
            </View>
          ))}
        </View>
      ) : null}

      {feed.error ? (
        <Text style={s.note}>読み込めませんでした。下に引っぱって読み込み直してください。</Text>
      ) : !feed.data ? (
        <ActivityIndicator color={Colors.text} style={{ marginTop: 32 }} />
      ) : sorted.length === 0 ? (
        <Text style={[s.note, { marginTop: 16, textAlign: 'center' }]}>{filter === 'team' ? 'チームの記録はまだありません。' : 'まだ記録がありません。'}</Text>
      ) : (
        sorted.map((f) => <Article key={f.id} f={f} mapW={mapW} onLike={() => like(f)} />)
      )}
    </ScrollView>
  );
}

function Article({ f, mapW, onLike }: { f: FeedItem; mapW: number; onLike: () => void }) {
  const open = () => router.push({ pathname: '/activity/[id]', params: { id: f.id } });
  const b = f.boss;
  const won = !!b && (b.status === 'defeated' || !!b.raid_defeated);
  const title = runTitle(f.started_at, f.distance_m, f.elevation_gain_m);
  return (
    <View style={s.art}>
      <Pressable onPress={() => router.push({ pathname: '/user/[id]', params: { id: f.user_id } })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar name={f.nickname} size={36} colorIndex={f.avatar_color} url={f.avatar_url} ringWidth={1.5} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }}>{f.nickname}</Text>
          <Text style={{ fontSize: 11, color: Colors.textSub }}>{[f.team, fmtWhen(f.started_at)].filter(Boolean).join(' ・ ')}</Text>
        </View>
        {f.first_run ? (
          <View style={s.tag}>
            <Text style={{ fontSize: 10, fontWeight: '700', color: Colors.text }}>はじめてのラン</Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${f.nickname}の${title} ${fmtKm(f.distance_m)}キロ`}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: Colors.text, marginVertical: 8 }}>{title}</Text>
        {b ? (
          <View style={s.boss}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.text, flexShrink: 1 }} numberOfLines={1}>★ {won ? `${b.name}を撃破！` : `${b.name}に ${Math.round(b.damage ?? 0)} ダメージ`}</Text>
            {b.stars ? <Text style={{ fontSize: 10, color: Colors.text }}>{'★'.repeat(b.stars) + '☆'.repeat(Math.max(0, 5 - b.stars))}</Text> : null}
          </View>
        ) : null}
        <View style={s.map}>
          <Svg width={mapW} height={110} style={StyleSheet.absoluteFill}>
            <Path d={`M0 38H${mapW}M0 74H${mapW}M${mapW * 0.37} 0V110M${mapW * 0.75} 0V110`} stroke="#fff" strokeWidth={5} />
            <Path d={`M${mapW * 0.26} 0L${mapW * 0.2} 110`} stroke="#F7E3A1" strokeWidth={7} />
          </Svg>
          <RouteSketch route={f.route} width={mapW} height={110} pad={16} stroke={Colors.text} strokeWidth={3.5} />
        </View>
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          <Stat cap="距離" v={fmtKm(f.distance_m)} u="km" />
          <Stat cap="ペース" v={fmtPace(f.duration_s, f.distance_m)} u="/km" />
          <Stat cap="時間" v={fmtDuration(f.duration_s)} />
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
        <Btn sm pri={f.liked} label={`ナイスラン ${f.likes}`} onPress={onLike} style={{ minHeight: 36, paddingHorizontal: 12 }} />
        <Btn sm label={`コメント ${f.comments}`} onPress={open} style={{ minHeight: 36, paddingHorizontal: 12 }} />
      </View>
    </View>
  );
}

function Stat({ cap, v, u }: { cap: string; v: string; u?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Cap>{cap}</Cap>
      <Text>
        <Num style={{ fontSize: 18 }}>{v}</Num>
        {u ? <Text style={{ fontSize: 10, color: Colors.text }}>{u}</Text> : null}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  content: { padding: 18, paddingBottom: 28 },
  note: { fontSize: 12, color: Colors.textSub },
  joinRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderBottomWidth: 1, borderBottomColor: Colors.rule },
  art: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Colors.rule },
  tag: { borderWidth: 1, borderColor: Colors.text, borderRadius: 4, paddingHorizontal: 5 },
  boss: { ...plate, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10, marginBottom: 8 },
  map: { height: 110, borderRadius: 10, borderWidth: Line, borderColor: Colors.line, backgroundColor: '#EEEEEC', overflow: 'hidden' },
});
