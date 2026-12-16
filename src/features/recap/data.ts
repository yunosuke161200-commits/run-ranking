import AsyncStorage from '@react-native-async-storage/async-storage';

import { isoDate, periodRange } from '@/lib/period';
import { supabase } from '@/lib/supabase';

export type Recap = {
  week_start: string; km: number; runs: number; days: number; prev_km: number;
  xp: number; level: number; level_ups: number; missions: number; points: number; cheers: number; pbs: number;
  places: { name: string; rank: number; value: number; runners: number; prev_rank: number | null }[];
};

const sample: Recap = {
  week_start: '', km: 52.3, runs: 6, days: 5, prev_km: 46.8, xp: 820, level: 14, level_ups: 1, missions: 5, points: 260, cheers: 31, pbs: 2,
  places: [{ name: '多摩川ランナーズ', rank: 1, value: 52300, runners: 9, prev_rank: 2 }],
};

/** 先週（月〜日）の始まりの日 */
export function lastWeekStart() {
  const { start } = periodRange('week');
  return isoDate(new Date(start.getTime() - 7 * 86400_000));
}

export async function loadRecap(): Promise<Recap> {
  if (!supabase) return { ...sample, week_start: lastWeekStart() };
  const { data, error } = await supabase.rpc('weekly_recap');
  if (error) throw error;
  const r = data as Recap;
  return { ...r, km: Number(r.km), prev_km: Number(r.prev_km) };
}

const KEY = 'recap-seen';

/** 今週まだ結果発表を見ていなければtrue（週の最初にアプリを開いたとき1回だけ出す） */
export async function shouldShowRecap() {
  try {
    return (await AsyncStorage.getItem(KEY)) !== lastWeekStart();
  } catch {
    return false;
  }
}

export async function markRecapSeen() {
  try {
    await AsyncStorage.setItem(KEY, lastWeekStart());
  } catch {
    // 保存できなくても困らない
  }
}
