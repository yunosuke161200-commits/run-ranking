import { ME, medianWeeks, person, rangeOf, runsOf, streakOf, totals } from '@/lib/demo-world';
import { periodRange, isoDate } from '@/lib/period';
import { supabase } from '@/lib/supabase';

export type Mission = {
  id: number; cadence: 'daily' | 'weekly' | 'monthly'; code: string; title: string;
  xp: number; points: number; target: number; progress: number; claimed: boolean;
};
export type MissionsData = {
  level: number; xp: number; points: number; streak: number;
  week: boolean[]; // 月〜日に走ったか
  missions: Mission[];
};

const UNITS: Record<string, string> = {
  d_run_once: '回', d_early: '回', d_cheer: '回', d_30min: '分',
  w_runs3: '回', w_dist_up: 'km', w_elev300: 'm', w_segment: '区間',
  m_days20: '日', m_distance: 'km', m_elevation: 'm', m_team_goal: 'km',
};
export const missionUnit = (code: string) => UNITS[code] ?? '';

/** 目標値を入れた表示用の題名（例「今週25km走る」） */
export function missionTitle(m: Mission) {
  const t = m.target.toLocaleString('ja-JP');
  switch (m.code) {
    case 'w_dist_up': return `今週${t}km走る`;
    case 'm_distance': return `今月${t}km走る`;
    case 'm_elevation': return `月間 獲得標高${t}m`;
    case 'm_team_goal': return `チーム目標に${t}km貢献`;
    case 'w_elev300': return `今週 獲得標高${t}m`;
    default: return m.title;
  }
}

export const needXp = (level: number) => 200 * (level + 1);

/**
 * 見本：本人の記録から目標と進み具合を作る（サーバーの my_missions と同じ考え方）。
 * 目標は直近4週の中央値をもとにするので、走り始めの人にも届く数字、走り込む人にも手応えのある数字になる
 */
function sampleMissions(): MissionsData {
  const w = rangeOf('week');
  const m = rangeOf('month');
  const t = rangeOf('day');
  const wk = totals(ME, w.from, w.to);
  const mo = totals(ME, m.from, m.to);
  const todayRuns = runsOf(ME).filter((r) => r.date === t.from);
  const early = todayRuns.some((r) => new Date(new Date(r.startedAt).getTime() + 9 * 3600_000).getUTCHours() < 7);
  const segs = new Set(runsOf(ME).filter((r) => r.date >= w.from && r.date <= w.to).flatMap((r) => r.segments));
  const round = (v: number, step: number, min: number) => Math.max(min, Math.round(v / step) * step);
  const wKm = round(medianWeeks(ME, 4, (x) => x.distanceM / 1000) * 1.05, 5, 5);
  const wRuns = round(medianWeeks(ME, 4, (x) => x.count), 1, 2);
  const wElev = round(medianWeeks(ME, 4, (x) => x.elevationM) * 1.05, 50, 50);
  const dim = Number(m.to.slice(8));
  const mKm = round((wKm * dim) / 7, 10, 20);
  const mDays = Math.min(dim, round((medianWeeks(ME, 4, (x) => x.days) * dim) / 7, 1, 4));
  const mElev = round((wElev * dim) / 7, 100, 200);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(new Date(`${w.from}T00:00:00Z`).getTime() + i * 86400_000).toISOString().slice(0, 10);
    return runsOf(ME).some((r) => r.date === d);
  });
  const p = person(ME)!;
  return {
    level: p.level, xp: 2880, points: 860, streak: streakOf(ME), week,
    missions: [
      { id: 1, cadence: 'daily', code: 'd_run_once', title: '今日1回走る', xp: 30, points: 10, target: 1, progress: Math.min(1, todayRuns.length), claimed: false },
      { id: 2, cadence: 'daily', code: 'd_early', title: '朝7時までに走り始める', xp: 40, points: 10, target: 1, progress: early ? 1 : 0, claimed: false },
      { id: 3, cadence: 'daily', code: 'd_cheer', title: '仲間の記録を1つ応援する', xp: 20, points: 5, target: 1, progress: 0, claimed: false },
      { id: 4, cadence: 'weekly', code: 'w_runs3', title: `今週${wRuns}回走る`, xp: 100, points: 30, target: wRuns, progress: wk.count, claimed: false },
      { id: 5, cadence: 'weekly', code: 'w_dist_up', title: '', xp: 120, points: 40, target: wKm, progress: Math.floor(wk.distanceM / 100) / 10, claimed: false },
      { id: 6, cadence: 'weekly', code: 'w_elev300', title: '', xp: 120, points: 40, target: wElev, progress: wk.elevationM, claimed: false },
      { id: 7, cadence: 'weekly', code: 'w_segment', title: 'チームの区間を1つ走る', xp: 80, points: 20, target: 1, progress: Math.min(1, segs.size), claimed: false },
      { id: 8, cadence: 'monthly', code: 'm_distance', title: '', xp: 300, points: 100, target: mKm, progress: Math.floor(mo.distanceM / 100) / 10, claimed: false },
      { id: 9, cadence: 'monthly', code: 'm_days20', title: `今月${mDays}日走る`, xp: 300, points: 100, target: mDays, progress: mo.days, claimed: false },
      { id: 10, cadence: 'monthly', code: 'm_elevation', title: '', xp: 250, points: 80, target: mElev, progress: mo.elevationM, claimed: false },
    ],
  };
}

export async function loadMissions(): Promise<MissionsData> {
  if (!supabase) return sampleMissions();
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  const { start, end } = periodRange('week');
  const [prof, ms, streak, days] = await Promise.all([
    supabase.from('profiles').select('level, xp, points').eq('id', uid!).single(),
    supabase.rpc('my_missions'),
    supabase.rpc('my_streak'),
    supabase.from('daily_totals').select('local_date, run_count').eq('user_id', uid!).gte('local_date', isoDate(start)).lte('local_date', isoDate(end)),
  ]);
  if (prof.error) throw prof.error;
  if (ms.error) throw ms.error;
  const ran = new Set((days.data ?? []).filter((d) => d.run_count > 0).map((d) => d.local_date));
  const week = Array.from({ length: 7 }, (_, i) => ran.has(isoDate(new Date(start.getTime() + i * 86400_000))));
  return {
    level: prof.data.level, xp: prof.data.xp, points: prof.data.points, streak: (streak.data as number) ?? 0, week,
    missions: (ms.data as Mission[]).map((m) => ({ ...m, target: Number(m.target), progress: Number(m.progress) })),
  };
}

export async function claimMission(id: number) {
  if (!supabase) return;
  const { error } = await supabase.rpc('claim_mission', { um_id: id });
  if (error) throw error;
}
