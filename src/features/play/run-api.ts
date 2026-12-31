// ボス戦の挑戦をサーバーに保存する（supabase/migrations/20261231000300_boss_runs.sql）。
// ダメージ・報酬はサーバーが決める。アプリが送るのは位置の点列と走った秒数だけ。
import { supabase } from '@/lib/supabase';
import type { TrackPoint } from '@/features/run/tracker.pure';

import { damageFromMeters } from './damage';

export type RunBoss = { id: string; name: string; stars: number; hp: number };
export type RunStart = { id: string; test: boolean; boss: RunBoss };

export type RewardItem = { key: string; n: number };
export type RunReward = {
  coins: number;
  xp: number;
  items: RewardItem[];
  legend: boolean;
  /** false：確認用の走り、または今日の上限をすでに使っていたので、報酬は渡していない */
  granted: boolean;
  exp: { level: number; xp: number; need: number } | null;
};
export type RunResult = {
  id: string;
  status: 'defeated' | 'ended';
  test: boolean;
  hp: number;
  damage: number;
  distance_m: number;
  duration_s: number;
  reward: RunReward | null;
};

/** Supabase 未設定（見本）のときの、この端末だけの挑戦 */
const DEMO_BOSS: RunBoss = { id: 'mizuham', name: 'ミズハム', stars: 3, hp: 100 };
const DEMO_REWARD: RunReward = {
  coins: 50, xp: 120, legend: false, granted: false, exp: null,
  items: [{ key: 'shell', n: 3 }, { key: 'ma', n: 5 }, { key: 'kou', n: 2 }, { key: 'shou', n: 1 }],
};

export async function startBossRun(opts: { test: boolean; resume?: string | null }): Promise<RunStart> {
  if (!supabase) return { id: `demo-${Date.now()}`, test: opts.test, boss: DEMO_BOSS };
  const { data, error } = await supabase.rpc('start_boss_run', {
    p_boss: 'mizuham', p_test: opts.test, p_resume: opts.resume ?? null,
  });
  if (error) throw error;
  return data as RunStart;
}

export async function finishBossRun(input: {
  id: string; points: TrackPoint[]; durationSec: number; testDistanceM?: number;
}): Promise<RunResult> {
  if (!supabase) {
    const damage = damageFromMeters(input.testDistanceM ?? 0);
    const defeated = damage >= DEMO_BOSS.hp;
    return {
      id: input.id, status: defeated ? 'defeated' : 'ended', test: true, hp: DEMO_BOSS.hp, damage,
      distance_m: input.testDistanceM ?? 0, duration_s: input.durationSec, reward: defeated ? DEMO_REWARD : null,
    };
  }
  const { data, error } = await supabase.rpc('finish_boss_run', {
    p_id: input.id,
    p_points: input.points.map((p) => [p.lat, p.lng, p.t, p.acc]),
    p_duration_s: Math.round(input.durationSec),
    p_test_distance_m: input.testDistanceM ?? null,
  });
  if (error) throw error;
  return data as RunResult;
}

/** サーバーのエラーを画面の文に */
export function runErrorText(e: unknown): string {
  const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (msg.includes('daily_limit')) return '今日のボス戦はもう使いました。明日また挑めます。';
  if (msg.includes('not_signed_in')) return 'ログインしてから始めてください。';
  return 'ボス戦を始められませんでした。通信を確かめて、もう一度お試しください。';
}
