import { isoDate, periodRange } from '@/lib/period';
import { leagueIds, person, rangeOf, totals } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

export type Coord = [number, number]; // [経度, 緯度]
export type MyRoute = { id: string; label: string; distance_m: number; coords: Coord[] };
export type Member = { id: string; name: string; avatar_color: number; avatar_url: string | null; month_km: number };
export type Report = {
  id: string; target_type: string; target_id: string; reason: string; created_at: string; count: number;
  distance_m: number | null; duration_s: number | null; started_at: string | null; activity_status: string | null;
  owner_name: string | null; owner_color: number | null;
};

export const REPORT_REASON: Record<string, string> = { vehicle: '乗り物を使っていそう', inappropriate: '不適切な内容', profile: 'なりすまし・不適切な名前', harassment: '嫌がらせ' };

// ---- 見本 ----
const tamagawa: Coord[] = [[139.6265, 35.6105], [139.63, 35.609], [139.6345, 35.606], [139.64, 35.6025], [139.6455, 35.599], [139.65, 35.5975], [139.652, 35.599], [139.649, 35.601], [139.642, 35.6045], [139.635, 35.608], [139.629, 35.61]];
const sampleMembers = (): Member[] => {
  const m = rangeOf('month');
  return leagueIds().map((id) => ({ id, name: person(id)!.name, avatar_color: person(id)!.color, avatar_url: null, month_km: Math.round(totals(id, m.from, m.to).distanceM / 100) / 10 }));
};
let sampleReports: Report[] = [
  // 世界記録より速いペースなので、自動チェックで保留になった記録（順位にはまだ入っていない）
  { id: 'r1', target_type: 'activity', target_id: 'held-u4', reason: 'vehicle', created_at: new Date(Date.now() - 3 * 3600_000).toISOString(), count: 2, distance_m: 15000, duration_s: 2400, started_at: new Date(Date.now() - 20 * 3600_000).toISOString(), activity_status: 'pending', owner_name: 'ケンタ', owner_color: 2 },
];

export function lengthOf(coords: Coord[]) {
  let m = 0;
  for (let i = 1; i < coords.length; i++) m += meters(coords[i - 1], coords[i]);
  return m;
}
export function meters(a: Coord, b: Coord) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toR, dLon = (b[0] - a[0]) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toR) * Math.cos(b[1] * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** 線の上で、始めから m メートルの位置 */
export function pointAt(coords: Coord[], m: number): Coord {
  let acc = 0;
  for (let i = 1; i < coords.length; i++) {
    const d = meters(coords[i - 1], coords[i]);
    if (acc + d >= m) {
      const t = d ? (m - acc) / d : 0;
      return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t];
    }
    acc += d;
  }
  return coords[coords.length - 1];
}

// ---- 読み込み ----
export async function loadMyRoutes(): Promise<MyRoute[]> {
  if (!supabase) return [{ id: 'a1', label: '今日の朝ラン', distance_m: lengthOf(tamagawa), coords: tamagawa }];
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { data, error } = await supabase.from('activity_routes').select('activity_id, activities!inner(started_at, distance_m)').eq('user_id', me).limit(10);
  if (error) throw error;
  type R = { activity_id: string; activities: { started_at: string; distance_m: number } };
  const rows = ((data as unknown as R[]) ?? []).sort((a, b) => b.activities.started_at.localeCompare(a.activities.started_at)).slice(0, 5);
  const out: MyRoute[] = [];
  for (const r of rows) {
    const g = await supabase.rpc('my_raw_route', { act: r.activity_id });
    const geo = g.data as { type: string; coordinates: Coord[] } | null;
    if (!geo || geo.type !== 'LineString') continue;
    const j = new Date(new Date(r.activities.started_at).getTime() + 9 * 3600_000);
    out.push({ id: r.activity_id, label: `${j.getUTCMonth() + 1}/${j.getUTCDate()} ${(Number(r.activities.distance_m) / 1000).toFixed(1)}km`, distance_m: lengthOf(geo.coordinates), coords: geo.coordinates });
  }
  return out;
}

export async function loadMembers(lg: string): Promise<Member[]> {
  if (!supabase) return sampleMembers();
  const { data, error } = await supabase.rpc('get_ranking', { scope: 'league', lg, period: 'month', metric: 'distance', at_date: null });
  if (error) throw error;
  type R = { user_id: string; nickname: string; avatar_color: number; avatar_url: string | null; value: number };
  return (data as R[]).map((r) => ({ id: r.user_id, name: r.nickname, avatar_color: r.avatar_color, avatar_url: r.avatar_url, month_km: Number(r.value) / 1000 }));
}

export async function loadReports(lg: string): Promise<Report[]> {
  if (!supabase) return sampleReports.map((r) => ({ ...r }));
  const { data, error } = await supabase.rpc('league_reports', { lg });
  if (error) throw error;
  return data as Report[];
}

// ---- 書き込み ----
export async function createSegment(lg: string, name: string, act: string, from: number, to: number) {
  if (!supabase) return;
  const { error } = await supabase.rpc('create_segment', { lg, seg_name: name, act, from_m: Math.round(from), to_m: Math.round(to) });
  if (error) throw error;
}

export async function createCheckpoint(lg: string, name: string, at: Coord, days: number, bonus: number) {
  if (!supabase) return;
  const { today } = periodRange('day');
  const { error } = await supabase.from('checkpoints').insert({
    league_id: lg, name, location: `SRID=4326;POINT(${at[0]} ${at[1]})`, starts_on: isoDate(today),
    ends_on: isoDate(new Date(today.getTime() + (days - 1) * 86400_000)), bonus_points: bonus,
  });
  if (error) throw error;
}

export async function createGoal(lg: string, v: { title: string; metric: 'distance' | 'elevation' | 'count'; target: number; startsOn: Date; endsOn: Date; reward: number }) {
  if (!supabase) return;
  const { error } = await supabase.from('league_goals').insert({
    league_id: lg, title: v.title, metric: v.metric, target: v.target, starts_on: isoDate(v.startsOn), ends_on: isoDate(v.endsOn), reward_points: v.reward,
  });
  if (error) throw error;
}

export async function createBattle(lg: string, v: { name: string; metric: 'sum' | 'avg'; startsOn: Date; endsOn: Date; points: number; teams: { name: string; color: string; members: string[] }[] }) {
  if (!supabase) return;
  const { error } = await supabase.rpc('create_battle', {
    lg, b_name: v.name, b_metric: v.metric, b_starts: isoDate(v.startsOn), b_ends: isoDate(v.endsOn), b_points: v.points, teams: v.teams,
  });
  if (error) throw error;
}

export async function excludeReported(r: Report) {
  if (!supabase) {
    sampleReports = sampleReports.filter((x) => x.id !== r.id);
    return;
  }
  const { error } = await supabase.rpc('review_activity', { act: r.target_id, approve: false });
  if (error) throw error;
}

export async function dismissReport(r: Report) {
  if (!supabase) {
    sampleReports = sampleReports.filter((x) => x.id !== r.id);
    return;
  }
  const { error } = await supabase.rpc('dismiss_report', { rid: r.id });
  if (error) throw error;
}

/** 走力が近くなるように、先月の距離の順に「蛇行」で2チームに分ける */
export function autoSplit(members: Member[]): [string[], string[]] {
  const sorted = [...members].sort((a, b) => b.month_km - a.month_km);
  const a: string[] = [], b: string[] = [];
  sorted.forEach((m, i) => ((i % 4 === 0 || i % 4 === 3) ? a : b).push(m.id));
  return [a, b];
}
