import type { Geo } from '@/features/activity/data';
import { follow, unfollow } from '@/features/profile/data';
import { supabase } from '@/lib/supabase';

export type SuggestedRunner = { id: string; nickname: string; avatar_color: number; avatar_url: string | null; reason: string; following?: boolean };
export type Course = { id: string; name: string; distance_m: number; runners: number; route: Geo; league_name: string };
export type FeaturedTeam = { id: string; name: string; tag: string; members: number; trend: string };

const line = (pts: number[][]): Geo => ({ type: 'LineString', coordinates: pts });
const loop = (cx: number, cy: number, rx: number, ry: number, n: number, wob: number): Geo =>
  line(Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [cx + Math.cos(t) * rx * (1 + wob * Math.sin(t * 3)), cy + Math.sin(t) * ry * (1 + wob * Math.cos(t * 2))];
  }));

let sampleRunners: SuggestedRunner[] = [
  { id: 'r1', nickname: 'はるか', avatar_color: 2, avatar_url: null, reason: 'ペースが近い・4\'35"/km' },
  { id: 'r2', nickname: 'しんじ', avatar_color: 0, avatar_url: null, reason: 'チームの仲間' },
  { id: 'r3', nickname: 'まゆ', avatar_color: 1, avatar_url: null, reason: 'たけしさんがフォロー中' },
  { id: 'r4', nickname: 'こうへい', avatar_color: 3, avatar_url: null, reason: 'ペースが近い・5\'20"/km' },
  { id: 'r5', nickname: 'ゆか', avatar_color: 6, avatar_url: null, reason: 'みさきさんがフォロー中' },
];

const sampleCourses: Course[] = [
  { id: 's1', name: '多摩川堤防 2km', distance_m: 2000, runners: 8, league_name: '多摩川ランナーズ',
    route: line([[139.618, 35.618], [139.622, 35.616], [139.626, 35.613], [139.630, 35.611], [139.634, 35.608], [139.637, 35.606]]) },
  { id: 's3', name: '丸子橋往復 5km', distance_m: 5000, runners: 6, league_name: '多摩川ランナーズ',
    route: line([[139.655, 35.585], [139.660, 35.583], [139.666, 35.581], [139.672, 35.578], [139.668, 35.577], [139.662, 35.579], [139.656, 35.582]]) },
  { id: 's2', name: '二子玉の坂 0.6km', distance_m: 600, runners: 5, league_name: '多摩川ランナーズ',
    route: line([[139.627, 35.611], [139.628, 35.6125], [139.6285, 35.6138], [139.6295, 35.615], [139.630, 35.6162]]) },
  { id: 's4', name: '兵庫島ぐるり 1.2km', distance_m: 1200, runners: 3, league_name: '多摩川ランナーズ', route: loop(139.631, 35.609, 0.0022, 0.0016, 28, 0.15) },
];

/** 今注目のチーム（いまは見た目だけ。中身は見本） */
export const FEATURED_TEAMS: FeaturedTeam[] = [
  { id: 't1', name: '駒沢ナイトラン', tag: '急上昇', members: 32, trend: '今週 +48%' },
  { id: 't2', name: '自由が丘RC', tag: '新しい', members: 12, trend: '先週できたばかり' },
  { id: 't3', name: '砧ファミリー走友会', tag: '急上昇', members: 21, trend: '今週 +30%' },
  { id: 't4', name: '等々力モーニング', tag: '人気', members: 45, trend: '毎朝6時に集合' },
];

export async function loadSuggestedRunners(): Promise<SuggestedRunner[]> {
  if (!supabase) return sampleRunners.map((r) => ({ ...r }));
  const { data, error } = await supabase.rpc('suggested_runners', { max_rows: 10 });
  if (error) throw error;
  return data as SuggestedRunner[];
}

export async function loadCourses(): Promise<Course[]> {
  if (!supabase) return sampleCourses;
  const { data, error } = await supabase.rpc('popular_courses', { max_rows: 10 });
  if (error) throw error;
  return (data as Course[]).map((c) => ({ ...c, distance_m: Number(c.distance_m), runners: Number(c.runners) }));
}

/** おすすめのランナーをフォローする（相手が非公開なら申請になる） */
export async function followRunner(id: string, on: boolean) {
  if (!supabase) {
    sampleRunners = sampleRunners.map((r) => (r.id === id ? { ...r, following: on } : r));
    return;
  }
  if (on) await follow(id);
  else await unfollow(id);
}
