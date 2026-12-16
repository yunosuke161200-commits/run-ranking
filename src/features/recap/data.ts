import AsyncStorage from '@react-native-async-storage/async-storage';

import { isoDate, periodRange } from '@/lib/period';
import { LEAGUE_NAME, leagueIds, ME, rangeOf, standings, totals } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

export type Recap = {
  week_start: string; km: number; runs: number; days: number; prev_km: number;
  xp: number; level: number; level_ups: number; missions: number; points: number; cheers: number; pbs: number;
  places: { name: string; rank: number; value: number; runners: number; prev_rank: number | null }[];
};

/** 見本：先週の自分の記録と順位（ランキングと同じ計算） */
function sampleRecap(): Recap {
  const w = rangeOf('week', -1);
  const pw = rangeOf('week', -2);
  const t = totals(ME, w.from, w.to);
  const st = standings(leagueIds(), 'distance', w.from, w.to);
  const prev = standings(leagueIds(), 'distance', pw.from, pw.to).find((r) => r.id === ME);
  const me = st.find((r) => r.id === ME);
  return {
    week_start: w.from, km: Math.floor(t.distanceM / 100) / 10, runs: t.count, days: t.days, prev_km: Math.floor(totals(ME, pw.from, pw.to).distanceM / 100) / 10,
    xp: 820, level: 14, level_ups: 1, missions: 5, points: 260, cheers: 31, pbs: 2,
    places: me?.rank ? [{ name: LEAGUE_NAME, rank: me.rank, value: me.value, runners: st.filter((r) => r.value > 0).length, prev_rank: prev?.rank ?? null }] : [],
  };
}

/** 先週（月〜日）の始まりの日 */
export function lastWeekStart() {
  const { start } = periodRange('week');
  return isoDate(new Date(start.getTime() - 7 * 86400_000));
}

export async function loadRecap(): Promise<Recap> {
  if (!supabase) return sampleRecap();
  const { data, error } = await supabase.rpc('weekly_recap');
  if (error) throw error;
  const r = data as Recap;
  return { ...r, km: Number(r.km), prev_km: Number(r.prev_km) };
}

const KEY = 'recap-seen';

/**
 * 今週まだ結果発表を見ていなければtrue（週の最初にアプリを開いたとき1回だけ出す）。
 * 先週1回も走っていない人（はじめたばかりの人など）には出さない
 */
export async function shouldShowRecap() {
  try {
    if ((await AsyncStorage.getItem(KEY)) === lastWeekStart()) return false;
    const r = await loadRecap();
    if (r.runs > 0) return true;
    await markRecapSeen();
    return false;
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
