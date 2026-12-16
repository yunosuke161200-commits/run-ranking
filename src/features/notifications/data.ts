import { useEffect, useState } from 'react';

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

/** 見本の通知（試作と同じ顔ぶれ） */
const sample: Notice[] = [
  { id: 1, kind: 'overtaken', title: 'たけしさんに抜かれました', body: '今週の距離で3位に下がりました。2位まであと1.4km', link: '/', created_at: ago(25), read: false, actor: { id: 'u1', name: 'たけし', avatar_color: 0, avatar_url: null } },
  { id: 2, kind: 'comment', title: 'みさきさんがひとことを送りました', body: '「堤防の区間、あと6秒で抜かれるところだった…」', link: '/activity/a1', created_at: ago(70), read: false, actor: { id: 'u3', name: 'みさき', avatar_color: 1, avatar_url: null } },
  { id: 3, kind: 'cheer', title: 'ケンタさんほか11人が応援しました', body: '今日の朝ラン 10.2km', link: '/activity/a1', created_at: ago(95), read: false, actor: { id: 'u4', name: 'ケンタ', avatar_color: 2, avatar_url: null } },
  { id: 4, kind: 'follow_request', title: 'はるかさんからフォロー申請', body: null, link: '/user/u11', created_at: ago(180), read: false, actor: { id: 'u11', name: 'はるか', avatar_color: 4, avatar_url: null } },
  { id: 5, kind: 'segment_pb', title: '多摩川堤防 2km で自己ベスト', body: '8:31。区間王のみさきさんまであと6秒', link: '/activity/a1', created_at: ago(200), read: true, actor: null },
  { id: 6, kind: 'goal_near', title: '12月の共通目標まであと158km', body: '達成するとチーム全員に200pt。残り16日', link: '/team', created_at: ago(60 * 20), read: true, actor: null },
  { id: 7, kind: 'overtook', title: 'さとみさんを抜きました', body: '今週の距離で2位に上がりました', link: '/', created_at: ago(60 * 26), read: true, actor: { id: 'u5', name: 'さとみ', avatar_color: 3, avatar_url: null } },
  { id: 8, kind: 'joined', title: 'なおさんが多摩川ランナーズに参加しました', body: 'ひとこと「ようこそ」を送りましょう', link: '/user/u9', created_at: ago(60 * 30), read: true, actor: { id: 'u9', name: 'なお', avatar_color: 2, avatar_url: null } },
  { id: 9, kind: 'level_up', title: 'Lv.14 になりました', body: '次のレベルまで 120 XP', link: '/missions', created_at: ago(60 * 50), read: true, actor: null },
  { id: 10, kind: 'period_result', title: '先週は多摩川ランナーズで1位でした', body: '12/7〜12/13 の週間距離 52.3km', link: '/results', created_at: ago(60 * 24 * 2 + 60), read: true, actor: null },
];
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
