import { useEffect, useState } from 'react';

import { LEAGUE_NAME, leagueIds, ME, person, rangeOf, runsOf, standings } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

export type NotificationKind =
  | 'overtaken' | 'overtook' | 'cheer' | 'comment' | 'follow_request' | 'follow' | 'level_up'
  | 'activity_status' | 'segment_king_lost' | 'segment_pb' | 'goal_near' | 'goal_done' | 'joined' | 'period_result';

export type Notice = {
  id: number; kind: NotificationKind | string; title: string; body: string | null; link: string | null;
  created_at: string; read: boolean;
  actor: { id: string; name: string; avatar_color: number; avatar_url: string | null } | null;
};

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

/** 見本の通知（ランキングと同じ記録から作るので、順位や距離が画面と合う） */
function buildSample(): Notice[] {
  const actor = (id: string) => ({ id, name: person(id)!.name, avatar_color: person(id)!.color, avatar_url: null });
  const w = rangeOf('week');
  const st = standings(leagueIds(), 'distance', w.from, w.to).filter((r) => r.rank);
  const i = st.findIndex((r) => r.id === ME);
  const km = (m: number) => (Math.floor(m / 100) / 10).toFixed(1);
  const list: Notice[] = [];
  if (i > 0) {
    const above = st[i - 1];
    list.push({ id: 1, kind: 'overtaken', title: `${person(above.id)!.name}さんに抜かれました`, body: `今週の距離で${st[i].rank}位です。${above.rank}位まであと${km(above.value - st[i].value)}km`, link: '/', created_at: ago(25), read: false, actor: actor(above.id) });
  } else if (i === 0 && st[1]) {
    list.push({ id: 1, kind: 'overtook', title: `${person(st[1].id)!.name}さんを抜きました`, body: '今週の距離で1位に上がりました', link: '/', created_at: ago(25), read: false, actor: actor(st[1].id) });
  }
  const last = runsOf(ME)[0];
  if (last) {
    list.push({ id: 2, kind: 'comment', title: 'みさきさんがひとことを送りました', body: '「堤防の区間、あと6秒で抜かれるところだった…」', link: `/activity/${last.id}`, created_at: ago(70), read: false, actor: actor('u3') });
    list.push({ id: 3, kind: 'cheer', title: 'ケンタさんほか8人が応援しました', body: `${fmtWhenShort(last.startedAt)}のラン ${km(last.distanceM)}km`, link: `/activity/${last.id}`, created_at: ago(95), read: false, actor: actor('u4') });
    if (last.segments.includes('s1')) list.push({ id: 5, kind: 'segment_pb', title: '多摩川堤防 2km で自己ベスト', body: '8:31。区間王のみさきさんまであと6秒', link: '/segment/s1', created_at: ago(200), read: true, actor: null });
  }
  list.push({ id: 4, kind: 'follow_request', title: 'なおさんからフォロー申請', body: null, link: '/user/u9', created_at: ago(180), read: false, actor: actor('u9') });
  list.push({ id: 8, kind: 'joined', title: `まことさんが${LEAGUE_NAME}に参加しました`, body: 'ひとこと「ようこそ」を送りましょう', link: '/user/u13', created_at: ago(60 * 5), read: true, actor: actor('u13') });
  list.push({ id: 9, kind: 'level_up', title: 'Lv.14 になりました', body: '次のレベルまで 120 XP', link: '/missions', created_at: ago(60 * 50), read: true, actor: null });
  const lw = rangeOf('week', -1);
  const lst = standings(leagueIds(), 'distance', lw.from, lw.to).find((r) => r.id === ME);
  if (lst?.rank) list.push({ id: 10, kind: 'period_result', title: `先週は${LEAGUE_NAME}で${lst.rank}位でした`, body: `${md(lw.from)}〜${md(lw.to)} の週間距離 ${km(lst.value)}km`, link: '/results', created_at: ago(60 * 24 * 2 + 60), read: true, actor: null });
  return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
}
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
const fmtWhenShort = (iso: string) => {
  const j = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${j.getUTCMonth() + 1}/${j.getUTCDate()}`;
};
const sample = buildSample();
let sampleState = sample.map((n) => ({ ...n }));

type Row = {
  id: number; kind: string; title: string; body: string | null; link: string | null; created_at: string; read_at: string | null;
  actor: { id: string; nickname: string; avatar_color: number; avatar_url: string | null } | null;
};

export async function loadNotifications(): Promise<Notice[]> {
  if (!supabase) return sampleState.map((n) => ({ ...n }));
  const { data, error } = await supabase
    .from('notifications')
    .select('id, kind, title, body, link, created_at, read_at, actor:profiles!notifications_actor_id_fkey(id, nickname, avatar_color, avatar_url)')
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw error;
  return (data as unknown as Row[]).map((r) => ({
    id: r.id, kind: r.kind, title: r.title, body: r.body, link: r.link, created_at: r.created_at, read: !!r.read_at,
    actor: r.actor ? { id: r.actor.id, name: r.actor.nickname, avatar_color: r.actor.avatar_color, avatar_url: r.actor.avatar_url } : null,
  }));
}

export async function markAllRead() {
  if (!supabase) {
    sampleState = sampleState.map((n) => ({ ...n, read: true }));
    notifyUnread(0);
    return;
  }
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
  notifyUnread(0);
}

/** フォロー申請に答える（承認／削除） */
export async function answerFollowRequest(followerId: string, accept: boolean, noticeId: number) {
  if (!supabase) {
    sampleState = sampleState.filter((n) => n.id !== noticeId);
    return;
  }
  const me = (await supabase.auth.getUser()).data.user!.id;
  const q = accept
    ? supabase.from('follows').update({ status: 'accepted' }).eq('follower_id', followerId).eq('followee_id', me)
    : supabase.from('follows').delete().eq('follower_id', followerId).eq('followee_id', me);
  const { error } = await q;
  if (error) throw error;
  await supabase.from('notifications').delete().eq('id', noticeId);
}

// ---- 未読の数（ベルの赤い点）----
const listeners = new Set<(n: number) => void>();
let lastUnread = 0;
function notifyUnread(n: number) {
  lastUnread = n;
  listeners.forEach((f) => f(n));
}

export async function refreshUnread() {
  if (!supabase) return notifyUnread(sampleState.filter((n) => !n.read).length);
  const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  notifyUnread(count ?? 0);
}

export function useUnreadCount() {
  const [n, setN] = useState(lastUnread);
  useEffect(() => {
    listeners.add(setN);
    refreshUnread();
    return () => {
      listeners.delete(setN);
    };
  }, []);
  return n;
}
