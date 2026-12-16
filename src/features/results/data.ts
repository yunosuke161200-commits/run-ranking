import type { Metric } from '@/lib/period';
import { followIds, LEAGUE_ID, LEAGUE_NAME, leagueIds, ME, person, rangeOf, standings } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

export type ResultPeriod = 'week' | 'month' | 'year';
export type Place = {
  scope: 'league' | 'following'; league_id: string | null; name: string; rank: number; value: number; runners: number | null;
  top: { name: string; avatar_color: number; rank: number; value: number; is_me: boolean }[] | null;
};
export type PeriodResult = { period_start: string; places: Place[] };

/** 見本：過去の期間の順位を、記録の一覧から計算する */
function sampleResults(period: ResultPeriod, metric: Metric): PeriodResult[] {
  const n = period === 'week' ? 6 : period === 'month' ? 3 : 1;
  const out: PeriodResult[] = [];
  for (let i = 1; i <= n; i++) {
    const { from, to } = rangeOf(period, -i);
    const places: Place[] = [];
    for (const [scope, ids, name] of [['league', leagueIds(), LEAGUE_NAME], ['following', followIds(), 'フォロー中']] as const) {
      const st = standings([...ids], metric, from, to);
      const me = st.find((r) => r.id === ME);
      if (!me?.rank) continue;
      places.push({
        scope, league_id: scope === 'league' ? LEAGUE_ID : null, name, rank: me.rank, value: me.value, runners: st.filter((r) => r.value > 0).length,
        top: scope === 'league' ? st.filter((r) => r.rank && r.rank <= 3).map((r) => ({ name: person(r.id)!.name, avatar_color: person(r.id)!.color, rank: r.rank!, value: r.value, is_me: r.id === ME })) : null,
      });
    }
    if (places.length) out.push({ period_start: from, places });
  }
  return out;
}

export async function loadResults(period: ResultPeriod, metric: Metric): Promise<PeriodResult[]> {
  if (!supabase) return sampleResults(period, metric);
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
