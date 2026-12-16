/** Supabase未接続のときに出す見本データ（数字はすべて src/lib/demo-world.ts の記録から計算する） */
import { followIds, leagueIds, LEAGUE_ID, LEAGUE_NAME, ME, person, rangeOf, standings, totals, valueOf } from '@/lib/demo-world';
import { isoDate, type Metric, type Period, periodRange } from '@/lib/period';

import type { League, RankingRow, Scope } from './types';

export const sampleLeagues: League[] = [{ id: LEAGUE_ID, name: LEAGUE_NAME }];

export function sampleRanking(scope: Scope, period: Period, metric: Metric): RankingRow[] {
  const ids = scope === 'league' ? leagueIds() : followIds();
  const { from, to } = rangeOf(period);
  const now = standings(ids, metric, from, to);
  // 昨日の時点の順位と比べて上下を出す（期間の初日と「今日」は出さない）
  const { start, today } = periodRange(period);
  const yesterday = isoDate(new Date(today.getTime() - 86400_000));
  const before = period !== 'day' && today > start ? new Map(standings(ids, metric, from, yesterday).map((r) => [r.id, r.rank])) : null;
  return now.map((r) => {
    const p = person(r.id)!;
    const prev = before?.get(r.id) ?? null;
    return {
      userId: r.id, name: p.name, avatarUrl: null, avatarColor: p.color, level: p.level, title: p.title,
      frameColor: p.frame, nameColor: p.nameColor, value: r.value, rank: r.rank,
      delta: before && r.rank && prev ? prev - r.rank : null, simple: false, isMe: r.id === ME, rookie: r.rookie,
      prevValue: r.id === ME ? valueOf(totals(ME, rangeOf(period, -1).from, rangeOf(period, -1).to), metric) : null,
    };
  });
}
