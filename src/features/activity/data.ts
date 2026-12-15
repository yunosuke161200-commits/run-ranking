import { supabase } from '@/lib/supabase';

type Geo = { type: 'LineString'; coordinates: number[][] } | { type: 'MultiLineString'; coordinates: number[][][] } | null;

export type ActivityDetail = {
  id: string; user_id: string; is_me: boolean; source: string; started_at: string; duration_s: number; distance_m: number;
  elevation_gain_m: number; avg_hr: number | null; avg_cadence: number | null; check_kind: 'full' | 'simple';
  status: 'accepted' | 'pending' | 'excluded'; status_reason: string | null; xp: number | null;
  name: string; avatar_color: number; avatar_url: string | null; title: string | null; home_mask_m: number | null;
  route: Geo;
  segments: { name: string; time: number; rank: number; runners: number; king: string | null; pb: boolean }[];
  checkpoints: { name: string; bonus: number }[];
  likes: number; liked: boolean;
  stamps: { stamp: Stamp; count: number; mine: boolean }[];
  event: { title: string; place: string; runners: number } | null;
  comments: { id: string; name: string; avatar_color: number; text: string; mine: boolean }[];
};

export type Stamp = 'nice' | 'otsukare' | 'sugoi' | 'fight';
export const STAMPS: { key: Stamp; label: string }[] = [
  { key: 'nice', label: 'ナイスラン' }, { key: 'otsukare', label: 'おつかれ' }, { key: 'sugoi', label: 'すごい' }, { key: 'fight', label: 'ファイト' },
];

export type FeedItem = {
  id: string; user_id: string; nickname: string; avatar_color: number; avatar_url: string | null; started_at: string;
  distance_m: number; duration_s: number; elevation_gain_m: number; check_kind: string; likes: number; comments: number; liked: boolean;
};

/** 試作の地図に近い見本のルート（多摩川沿い） */
const sampleRoute: Geo = {
  type: 'LineString',
  coordinates: [[139.6265, 35.6105], [139.6300, 35.6090], [139.6345, 35.6060], [139.6400, 35.6025], [139.6455, 35.5990], [139.6500, 35.5975], [139.6520, 35.5990], [139.6490, 35.6010], [139.6420, 35.6045], [139.6350, 35.6080], [139.6290, 35.6100]],
};

const sampleDetail: ActivityDetail = {
  id: 'a1', user_id: 'me', is_me: true, source: 'healthkit', started_at: new Date().toISOString(), duration_s: 3168, distance_m: 10200,
  elevation_gain_m: 92, avg_hr: 148, avg_cadence: 176, check_kind: 'full', status: 'accepted', status_reason: null, xp: 120,
  name: 'ゆう', avatar_color: 7, avatar_url: null, title: '30日連続', home_mask_m: 500, route: sampleRoute,
  segments: [
    { name: '多摩川堤防 2km', time: 511, rank: 2, runners: 9, king: 'みさき', pb: true },
    { name: '二子玉の坂 0.6km', time: 182, rank: 5, runners: 9, king: 'りょう', pb: false },
  ],
  checkpoints: [{ name: '丸子橋', bonus: 50 }],
  likes: 12, liked: false,
  stamps: [{ stamp: 'nice', count: 5, mine: false }, { stamp: 'sugoi', count: 3, mine: false }, { stamp: 'otsukare', count: 1, mine: false }],
  event: { title: '土曜朝練 15km', place: '二子玉川駅 東口', runners: 6 },
  comments: [
    { id: 'c1', name: 'たけし', avatar_color: 0, text: '朝から10kmナイス！週末は負けないよ', mine: false },
    { id: 'c2', name: 'みさき', avatar_color: 1, text: '堤防の区間、あと6秒で抜かれるところだった…', mine: false },
  ],
};

export async function loadActivity(id: string): Promise<ActivityDetail> {
  if (!supabase) {
    const d = structuredClone(sampleDetail);
    // フィードから開いた他の人の記録（見本）
    const other: Record<string, [string, number, number, number]> = { f0: ['たけし', 0, 12000, 3480], f1: ['みさき', 1, 8000, 2520], f3: ['ケンタ', 2, 15000, 4500], f4: ['さとみ', 3, 6200, 2100] };
    const o = other[id];
    if (o) {
      Object.assign(d, { id, user_id: `u-${id}`, is_me: false, name: o[0], avatar_color: o[1], distance_m: o[2], duration_s: o[3], title: null, xp: null, home_mask_m: null, event: id === 'f1' ? d.event : null,
        started_at: new Date(Date.now() - (Number(id.slice(1)) * 7 + 1) * 3600_000).toISOString() });
      d.comments = [{ id: 'c9', name: 'ケンタ', avatar_color: 2, text: 'ナイスペース！', mine: false }];
    }
    return d;
  }
  const { data, error } = await supabase.rpc('activity_detail', { act: id });
  if (error) throw error;
  return data as ActivityDetail;
}

export async function setLike(activityId: string, on: boolean) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  if (on) {
    const { error } = await supabase.from('cheers').insert({ activity_id: activityId, user_id: me });
    if (error) throw error;
  } else {
    const { error } = await supabase.from('cheers').delete().eq('activity_id', activityId).eq('user_id', me).is('comment', null).is('stamp', null);
    if (error) throw error;
  }
}

/** 応援スタンプを付ける・外す */
export async function setStamp(activityId: string, stamp: Stamp, on: boolean) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = on
    ? await supabase.from('cheers').insert({ activity_id: activityId, user_id: me, stamp })
    : await supabase.from('cheers').delete().eq('activity_id', activityId).eq('user_id', me).eq('stamp', stamp);
  if (error) throw error;
}

export async function addComment(activityId: string, text: string) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('cheers').insert({ activity_id: activityId, user_id: me, comment: text.slice(0, 60) });
  if (error) throw error;
}

export async function reportActivity(activityId: string, reason: string) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('reports').insert({ reporter_id: me, target_type: 'activity', target_id: activityId, reason });
  if (error && error.code !== '23505') throw error; // 同じ記録への2回目は無視
}

export async function loadFeed(): Promise<FeedItem[]> {
  if (!supabase) {
    const names = [['たけし', 0, 12000, 3480], ['みさき', 1, 8000, 2520], ['ゆう', 7, 10200, 3168], ['ケンタ', 2, 15000, 4500], ['さとみ', 3, 6200, 2100]] as const;
    return names.map(([n, c, d, t], i) => ({
      id: `f${i}`, user_id: `u${i}`, nickname: n, avatar_color: c, avatar_url: null,
      started_at: new Date(Date.now() - (i * 7 + 1) * 3600_000).toISOString(), distance_m: d, duration_s: t,
      elevation_gain_m: 40 + i * 12, check_kind: i === 4 ? 'simple' : 'full', likes: 12 - i * 2, comments: 2 - (i % 3), liked: i === 1,
    }));
  }
  const { data, error } = await supabase.rpc('feed', { before: null, max_rows: 30 });
  if (error) throw error;
  return (data as FeedItem[]).map((f) => ({ ...f, distance_m: Number(f.distance_m), likes: Number(f.likes), comments: Number(f.comments) }));
}

export const SOURCE_LABEL: Record<string, string> = { healthkit: 'ヘルスケア', health_connect: 'ヘルスコネクト', coros: 'COROS' };
export const REASON_LABEL: Record<string, string> = {
  manual: '手入力の記録は順位に入りません',
  pace: 'ペースが速すぎるため、乗り物の可能性があると判定しました',
  cadence: 'ペースに対して歩数が少ないため、乗り物の可能性があると判定しました',
  heart_rate: '心拍が低めのため、管理者が確認中です',
  duplicate: '同じ時間帯に別の記録があるため、こちらは数えていません',
  admin: '管理者の判断で順位から外れました',
};
