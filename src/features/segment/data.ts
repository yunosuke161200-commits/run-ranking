import type { Geo } from '@/features/activity/data';
import { ME } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

export type SegPeriod = 'month' | 'year' | 'all';
export type SegmentBoard = {
  id: string; name: string; league_name: string; distance_m: number; elevation_gain_m: number | null; route: Geo | null;
  rows: { user_id: string; name: string; avatar_color: number; avatar_url: string | null; time: number; rank: number; is_me: boolean; at: string }[];
  my_best: { time: number; rank: number } | null;
};

const line = (pts: number[][]): Geo => ({ type: 'LineString', coordinates: pts });
const ROUTES: Record<string, Geo> = {
  s1: line([[139.618, 35.618], [139.622, 35.616], [139.626, 35.613], [139.630, 35.611], [139.634, 35.608], [139.637, 35.606]]),
  s2: line([[139.627, 35.611], [139.628, 35.6125], [139.6285, 35.6138], [139.6295, 35.615], [139.630, 35.6162]]),
  s3: line([[139.655, 35.585], [139.660, 35.583], [139.666, 35.581], [139.672, 35.578], [139.668, 35.577], [139.662, 35.579], [139.656, 35.582]]),
};
export const SEGMENT_NAMES: Record<string, string> = { s1: '多摩川堤防 2km', s2: '二子玉の坂 0.6km', s3: '丸子橋往復 5km' };
const META: Record<string, { name: string; distance_m: number; elev: number }> = {
  s1: { name: '多摩川堤防 2km', distance_m: 2000, elev: 4 },
  s2: { name: '二子玉の坂 0.6km', distance_m: 600, elev: 28 },
  s3: { name: '丸子橋往復 5km', distance_m: 5000, elev: 9 },
};
/** 見本：区間ごとのタイム（秒）。チーム画面の区間王・自分の順位とそろえる */
export const SEGMENT_TIMES: Record<string, [string, string, number, number][]> = {
  s1: [['u3', 'みさき', 1, 505], ['me', 'ゆう', 7, 511], ['u1', 'たけし', 0, 518], ['u4', 'ケンタ', 2, 540], ['u5', 'さとみ', 3, 571], ['u7', 'あや', 5, 602], ['u8', 'こうじ', 4, 633], ['u9', 'なお', 2, 820]],
  s2: [['u6', 'りょう', 6, 161], ['u1', 'たけし', 0, 166], ['u3', 'みさき', 1, 172], ['u4', 'ケンタ', 2, 179], ['me', 'ゆう', 7, 182], ['u5', 'さとみ', 3, 201]],
  s3: [['u1', 'たけし', 0, 1318], ['u3', 'みさき', 1, 1342], ['me', 'ゆう', 7, 1360], ['u4', 'ケンタ', 2, 1401], ['u6', 'りょう', 6, 1455], ['u5', 'さとみ', 3, 1530]],
};

export async function loadSegment(id: string, period: SegPeriod): Promise<SegmentBoard | null> {
  if (!supabase) {
    const m = META[id];
    if (!m) return null;
    // 期間が短いほど走った人が少ない（見本）
    const list = SEGMENT_TIMES[id].filter((_, i) => period === 'all' || (period === 'year' ? i < SEGMENT_TIMES[id].length : i % 4 !== 3));
    const rows = list.map(([user_id, name, c, time], i) => ({
      user_id, name, avatar_color: c, avatar_url: null, time: period === 'month' ? time + (i % 2) * 3 : time, rank: 0, is_me: user_id === ME,
      at: new Date(Date.now() - (i + 1) * 3 * 86400_000).toISOString(),
    }));
    rows.sort((a, b) => a.time - b.time).forEach((r, i) => (r.rank = i + 1));
    const me = rows.find((r) => r.is_me);
    return { id, name: m.name, league_name: '多摩川ランナーズ', distance_m: m.distance_m, elevation_gain_m: m.elev, route: ROUTES[id], rows, my_best: me ? { time: me.time, rank: me.rank } : null };
  }
  const { data, error } = await supabase.rpc('segment_board', { seg: id, per: period });
  if (error) throw error;
  return (data as SegmentBoard | null) ?? null;
}
