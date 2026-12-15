import type { Metric } from '@/lib/period';
import { supabase } from '@/lib/supabase';

export type ResultPeriod = 'week' | 'month' | 'year';
export type Place = {
  scope: 'league' | 'following'; league_id: string | null; name: string; rank: number; value: number; runners: number | null;
  top: { name: string; avatar_color: number; rank: number; value: number; is_me: boolean }[] | null;
};
export type PeriodResult = { period_start: string; places: Place[] };

const S = (d: number, m: number, y = 2026) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const top = (rows: [string, number, number][], me = 'ゆう') => rows.map(([name, c, v], i) => ({ name, avatar_color: c, rank: i + 1, value: v * 1000, is_me: name === me }));

/** 見本：多摩川ランナーズの週・月・年 */
const sample: Record<ResultPeriod, PeriodResult[]> = {
  week: [
    { period_start: S(7, 12), places: [
      { scope: 'league', league_id: 'sample', name: '多摩川ランナーズ', rank: 1, value: 52300, runners: 9, top: top([['ゆう', 7, 52.3], ['たけし', 0, 48.0], ['みさき', 1, 44.1]]) },
      { scope: 'following', league_id: null, name: 'フォロー中', rank: 2, value: 52300, runners: null, top: null } ] },
    { period_start: S(30, 11), places: [
      { scope: 'league', league_id: 'sample', name: '多摩川ランナーズ', rank: 2, value: 46800, runners: 9, top: top([['みさき', 1, 50.2], ['ゆう', 7, 46.8], ['たけし', 0, 45.5]]) },
      { scope: 'following', league_id: null, name: 'フォロー中', rank: 3, value: 46800, runners: null, top: null } ] },
    { period_start: S(23, 11), places: [
      { scope: 'league', league_id: 'sample', name: '多摩川ランナーズ', rank: 4, value: 31000, runners: 8, top: top([['たけし', 0, 55.0], ['みさき', 1, 41.2], ['ケンタ', 2, 33.0]]) } ] },
    { period_start: S(16, 11), places: [
      { scope: 'league', league_id: 'sample', name: '多摩川ランナーズ', rank: 3, value: 38500, runners: 8, top: top([['みさき', 1, 47.0], ['たけし', 0, 40.1], ['ゆう', 7, 38.5]]) } ] },
  ],
  month: [
    { period_start: S(1, 11), places: [
      { scope: 'league', league_id: 'sample', name: '多摩川ランナーズ', rank: 1, value: 198400, runners: 9, top: top([['ゆう', 7, 198.4], ['みさき', 1, 190.0], ['たけし', 0, 176.3]]) },
      { scope: 'following', league_id: null, name: 'フォロー中', rank: 2, value: 198400, runners: null, top: null } ] },
    { period_start: S(1, 10), places: [
      { scope: 'league', league_id: 'sample', name: '多摩川ランナーズ', rank: 2, value: 180200, runners: 7, top: top([['たけし', 0, 201.0], ['ゆう', 7, 180.2], ['みさき', 1, 170.5]]) } ] },
  ],
  year: [],
};

export async function loadResults(period: ResultPeriod, metric: Metric): Promise<PeriodResult[]> {
  if (!supabase) {
    if (metric !== 'distance') return [];
    return sample[period];
  }
  const { data, error } = await supabase.rpc('my_results', { per: period, met: metric });
  if (error) throw error;
  return (data as PeriodResult[]) ?? [];
}

/** 期間の呼び名。例「12/7〜12/13」「11月」「2025年」 */
export function periodLabel(period: ResultPeriod, start: string) {
  const d = new Date(`${start}T00:00:00Z`);
  if (period === 'year') return `${d.getUTCFullYear()}年`;
  if (period === 'month') return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月`;
  const e = new Date(d.getTime() + 6 * 86400_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}〜${e.getUTCMonth() + 1}/${e.getUTCDate()}`;
}
