import { useCallback, useEffect, useState } from 'react';

import { ME, PEOPLE, person, rangeOf, totals } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

import type { RankingRow } from './types';

/** 全国の個人ランキング（サーバーの national_ranking） */
export type National = {
  /** その期間に1回以上走った人数 */
  runners: number;
  me: { rank: number | null; value: number; topPct: number | null; rookie: boolean; prevValue: number };
  /** 上位◯%の境目（順位と、そこに届く距離m） */
  tiers: { pct: number; rank: number; value: number }[];
  /** 上位と自分 */
  rows: RankingRow[];
};
type NatPeriod = 'week' | 'month';

type RpcRow = {
  user_id: string | null; nickname: string; avatar_url: string | null; avatar_color: number; level: number;
  title: string | null; frame: string | null; name_color: string | null; value: number | string; rank: number; is_me: boolean; is_rookie: boolean;
};
type Rpc = {
  runners: number;
  me: { rank: number | null; value: number | string; top_pct: number | null; rookie: boolean; prev_value: number | string };
  tiers: { pct: number; rank: number; value: number | string }[];
  rows: RpcRow[];
};

const FRAME_COLORS: Record<string, string> = { f_simple: '#0B7F73', f_double: '#0B7F73', f_laurel: '#FFC83D' };

/* ---------- 見本：見本の人たちを、全国1,284人の中に混ぜる ---------- */
const FIRST = ['けん', 'まい', 'しょう', 'ゆい', 'だい', 'りな', 'たく', 'あおい', 'ひろ', 'さき', 'こう', 'みお', 'ゆうと', 'なな', 'そう', 'えり'];
function sampleNational(period: NatPeriod): National {
  const N = 1284;
  const scale = period === 'week' ? 1 : 4.3;
  const r = rangeOf(period);
  // 他の人：上位ほど長い距離（なめらかに下がる）
  const others = Array.from({ length: N - PEOPLE.length }, (_, i) => {
    const x = i / (N - PEOPLE.length);
    return { id: `n${i}`, name: `${FIRST[i % FIRST.length]}${Math.floor(i / FIRST.length) || ''}`, value: Math.round((95 * (1 - x) ** 2.2 + 1.5) * scale * 1000), color: i % 8, level: Math.max(1, 30 - Math.floor(x * 28)) };
  });
  const demo = PEOPLE.map((p) => ({ id: p.id, name: p.name, value: totals(p.id, r.from, r.to).distanceM, color: p.color, level: p.level })).filter((p) => p.value > 0);
  const all = [...others, ...demo].sort((a, b) => b.value - a.value);
  let rank = 0;
  const ranked = all.map((x, i) => {
    if (i === 0 || x.value !== all[i - 1].value) rank = i + 1;
    return { ...x, rank };
  });
  const n = ranked.length;
  const mine = ranked.find((x) => x.id === ME);
  const tiers = [1, 5, 10, 25, 50].map((pct) => {
    const cut = Math.max(Math.ceil((n * pct) / 100), pct === 1 ? 1 : pct === 5 ? 3 : pct === 10 ? 5 : 1);
    return { pct, rank: cut, value: ranked[Math.min(cut, n) - 1].value };
  });
  const prev = rangeOf(period, -1);
  const me = person(ME);
  return {
    runners: n,
    me: {
      rank: mine?.rank ?? null, value: mine?.value ?? 0, topPct: mine ? Math.ceil((mine.rank * 100) / n) : null,
      rookie: me?.since !== undefined && me.since <= 28, prevValue: totals(ME, prev.from, prev.to).distanceM,
    },
    tiers,
    rows: ranked
      .filter((x) => x.rank <= 50 || x.id === ME)
      .map((x) => {
        const p = person(x.id);
        return {
          userId: x.id, name: x.name, avatarUrl: null, avatarColor: x.color, level: x.level, title: p?.title ?? null,
          frameColor: p?.frame ?? null, nameColor: p?.nameColor ?? null, value: x.value, rank: x.rank, delta: null, simple: false,
          isMe: x.id === ME, rookie: false,
        };
      }),
  };
}

async function fetchNational(period: NatPeriod): Promise<National> {
  if (!supabase) return sampleNational(period);
  const { data, error } = await supabase.rpc('national_ranking', { period, lim: 50 });
  if (error) throw error;
  const d = data as Rpc;
  return {
    runners: d.runners,
    me: { rank: d.me.rank, value: Number(d.me.value), topPct: d.me.top_pct, rookie: d.me.rookie, prevValue: Number(d.me.prev_value) },
    tiers: d.tiers.map((t) => ({ pct: t.pct, rank: t.rank, value: Number(t.value) })),
    rows: d.rows.map((r) => ({
      // 鍵アカウントの人は user_id が空（プロフィールへ飛べない）
      userId: r.user_id ?? '', name: r.nickname, avatarUrl: r.avatar_url, avatarColor: r.avatar_color, level: r.level,
      title: r.title, frameColor: r.frame ? FRAME_COLORS[r.frame] ?? null : null, nameColor: r.name_color,
      value: Number(r.value), rank: r.rank, delta: null, simple: false, isMe: r.is_me, rookie: r.is_me && r.is_rookie,
    })),
  };
}

/** 全国の個人ランキング（今週／今月の距離） */
export function useNational(period: NatPeriod, enabled: boolean) {
  const [data, setData] = useState<National | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    if (!enabled) return;
    try {
      setData(await fetchNational(period));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [period, enabled]);
  useEffect(() => {
    setData(null);
    load();
  }, [load]);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);
  return { data, error, refreshing, refresh };
}

/** 次に届く「上位◯%」と、あと何m（いちばん上なら null） */
export function nextTier(n: National): { pct: number; gapM: number } | null {
  const v = n.me.value;
  const reached = n.tiers.filter((t) => v >= t.value);
  const best = reached.length ? Math.min(...reached.map((t) => t.pct)) : Infinity;
  const next = [...n.tiers].filter((t) => t.pct < best).sort((a, b) => b.pct - a.pct)[0];
  if (!next) return null;
  return { pct: next.pct, gapM: Math.max(100, next.value - v) };
}
