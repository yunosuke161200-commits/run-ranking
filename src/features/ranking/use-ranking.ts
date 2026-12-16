import { useCallback, useEffect, useState } from 'react';

import { isoDate, periodRange } from '@/lib/period';
import { supabase } from '@/lib/supabase';

import { sampleLeagues, sampleRanking } from './sample';
import type { League, RankingQuery, RankingRow } from './types';

type RpcRow = {
  user_id: string; nickname: string; avatar_url: string | null; avatar_color: number; level: number;
  title: string | null; frame: string | null; name_color: string | null;
  value: number | string; rank: number | null; has_simple: boolean; is_me: boolean;
  is_rookie?: boolean; prev_value?: number | string | null;
};

const FRAME_COLORS: Record<string, string> = { f_simple: '#0B7F73', f_double: '#0B7F73', f_laurel: '#FFC83D' };

async function fetchRanking(q: RankingQuery, atDate?: string): Promise<RankingRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_ranking', {
    scope: q.scope, lg: q.scope === 'league' ? q.leagueId : null, period: q.period, metric: q.metric, at_date: atDate ?? null,
  });
  if (error) throw error;
  return (data as RpcRow[]).map((r) => ({
    userId: r.user_id, name: r.nickname, avatarUrl: r.avatar_url, avatarColor: r.avatar_color, level: r.level,
    title: r.title, frameColor: r.frame ? FRAME_COLORS[r.frame] ?? null : null, nameColor: r.name_color,
    value: Number(r.value), rank: r.rank, delta: null, simple: r.has_simple, isMe: r.is_me,
    rookie: !!r.is_rookie, prevValue: r.prev_value == null ? undefined : Number(r.prev_value),
  }));
}

/** 参加中のリーグ一覧 */
export function useMyLeagues() {
  const [leagues, setLeagues] = useState<League[] | null>(supabase ? null : sampleLeagues);
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase
      .from('leagues')
      .select('id, name')
      .order('created_at')
      .then(({ data }) => alive && setLeagues((data as League[]) ?? []));
    return () => {
      alive = false;
    };
  }, []);
  return leagues;
}

/** ランキング（前日との順位の差つき）。Supabase未設定なら見本データ */
export function useRanking(q: RankingQuery) {
  const [rows, setRows] = useState<RankingRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) {
      setRows(sampleRanking(q.scope, q.period, q.metric));
      return;
    }
    if (q.scope === 'league' && !q.leagueId) {
      setRows([]);
      return;
    }
    try {
      const { start, today } = periodRange(q.period);
      const yesterday = new Date(today.getTime() - 86400_000);
      // 期間の初日でなければ、昨日の時点の順位と比べて上下を出す
      const compare = q.period !== 'day' && yesterday >= start;
      const [now, before] = await Promise.all([
        fetchRanking(q),
        compare ? fetchRanking(q, isoDate(yesterday)) : Promise.resolve(null),
      ]);
      if (before) {
        const prev = new Map(before.map((r) => [r.userId, r.rank]));
        for (const r of now) {
          const p = prev.get(r.userId);
          r.delta = r.rank && p ? p - r.rank : null;
        }
      }
      setRows(now);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [q.scope, q.leagueId, q.period, q.metric]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return { rows, error, refreshing, refresh };
}
