/**
 * チームへの貢献ポイント（週ごと・月曜リセット）。サーバーの league_contribution と同じ式。
 * 走った人が報われるように、距離・時間・ペース・ボス・ボーナスの5つを足す。
 * ここは他のファイルに依存させない（node --test で直接テストするため）。
 */

export const KM_PT = 10; // 1kmで
export const KM_PT_DAY_CAP = 200;
export const TIME_PT_PER_10MIN = 8;
export const TIME_PT_DAY_CAP = 120;
export const PACE_PT_PER_RUN_CAP = 15;
export const PACE_PT_WEEK_CAP = 50;
export const BOSS_DEFEAT_PT = 30;
export const WEEK_GOAL_PT = 30;
export const WEEK_GOAL_DAYS = 3;
export const EVENT_PT = 40;

export type ContribRun = { date: string; distanceM: number; durationS: number };
export type ContribInput = {
  runs: ContribRun[];
  /** 直近4週の、1km以上の記録のペースの中央値（秒/km）。記録が少なければ null */
  usualPace: number | null;
  bossDamage: number;
  bossDefeated: boolean;
  events: number;
};
export type ContribBreakdown = { km: number; time: number; pace: number; boss: number; bonus: number; total: number; days: number };

/** 1回の記録のペースのボーナス：いつもより10%速いと15pt（上限） */
export function pacePoints(run: ContribRun, usualPace: number | null): number {
  if (!usualPace || run.distanceM < 1000 || run.durationS <= 0) return 0;
  const pace = run.durationS / (run.distanceM / 1000);
  const faster = (usualPace - pace) / usualPace;
  return Math.max(0, Math.min(PACE_PT_PER_RUN_CAP, Math.round(faster * 150)));
}

export function contribution(i: ContribInput): ContribBreakdown {
  const byDay = new Map<string, { m: number; s: number }>();
  for (const r of i.runs) {
    const d = byDay.get(r.date) ?? { m: 0, s: 0 };
    d.m += r.distanceM;
    d.s += r.durationS;
    byDay.set(r.date, d);
  }
  let km = 0;
  let time = 0;
  for (const d of byDay.values()) {
    km += Math.min(KM_PT_DAY_CAP, Math.round((d.m / 1000) * KM_PT));
    time += Math.min(TIME_PT_DAY_CAP, Math.round((d.s / 600) * TIME_PT_PER_10MIN));
  }
  const pace = Math.min(PACE_PT_WEEK_CAP, i.runs.reduce((a, r) => a + pacePoints(r, i.usualPace), 0));
  const boss = Math.round(i.bossDamage) + (i.bossDefeated ? BOSS_DEFEAT_PT : 0);
  const days = byDay.size;
  const bonus = (days >= WEEK_GOAL_DAYS ? WEEK_GOAL_PT : 0) + i.events * EVENT_PT;
  return { km, time, pace, boss, bonus, total: km + time + pace + boss + bonus, days };
}

/** 中央値（記録が3つ未満なら null） */
export function usualPaceOf(runs: ContribRun[]): number | null {
  const ps = runs.filter((r) => r.distanceM >= 1000 && r.durationS > 0).map((r) => r.durationS / (r.distanceM / 1000)).sort((a, b) => a - b);
  if (ps.length < 3) return null;
  const m = Math.floor(ps.length / 2);
  return ps.length % 2 ? ps[m] : (ps[m - 1] + ps[m]) / 2;
}
