/**
 * 見本データの「世界」。Supabase未接続（触れる試作）のときだけ使う。
 *
 * どの画面の数字も、ここで作る1本の記録の一覧から計算する。
 * ランキング・ミッション・マイページ・結果発表・チームの数字が食い違わないようにするため。
 * 記録は「今日」を基準に毎回同じ形で作る（乱数は人と日付から決まる）。
 */
import { isoDate, type Metric, type Period, periodRange } from './period';

export type DemoPerson = {
  id: string; name: string; color: number; title: string | null; frame: string | null; nameColor: string | null; level: number;
  /** 週あたりの距離（km）と、1日に走る確率 */
  weeklyKm: number; p: number;
  /** ペース（秒/km）と1kmあたりの登り（m） */
  pace: number; elevPerKm: number;
  /** 走り始める時刻（日本時間・時） */
  hour: number;
  /** 直近この日数は毎日走っている（連続記録） */
  streak?: number;
  /** この日数より前の記録はない（はじめたばかりの人） */
  since?: number;
  league: boolean;
  followers: number; following: number;
};

export type DemoRun = {
  id: string; userId: string; date: string; startedAt: string; distanceM: number; durationS: number; elevationM: number;
  /** 通った区間（見本） */
  segments: string[];
};

/**
 * 見本で「自分」として見る人。Webの試作では ?as=u9 を付けると、走り始めたばかりの「なお」の目線で見られる
 */
function readAs() {
  try {
    const q = (globalThis as { location?: { search?: string } }).location?.search ?? '';
    const v = new URLSearchParams(q).get('as');
    return v && /^u\d+$/.test(v) ? v : null;
  } catch {
    return null;
  }
}
export const ME = readAs() ?? 'me';
export const LEAGUE_ID = 'sample';
export const LEAGUE_NAME = '多摩川ランナーズ';
/** 新人として扱う日数 */
export const ROOKIE_DAYS = 28;

export const PEOPLE: DemoPerson[] = [
  { id: 'u1', name: 'たけし', color: 0, title: '坂の鬼', frame: '#FFC83D', nameColor: null, level: 16, weeklyKm: 47, p: 0.72, pace: 290, elevPerKm: 14, hour: 6, league: true, followers: 41, following: 35 },
  { id: 'me', name: 'ゆう', color: 7, title: '30日連続', frame: '#0B7F73', nameColor: '#0B7F73', level: 14, weeklyKm: 44, p: 0.8, pace: 318, elevPerKm: 9, hour: 6, streak: 30, league: true, followers: 24, following: 31 },
  { id: 'u3', name: 'みさき', color: 1, title: '多摩川堤防の区間王', frame: '#B69CFF', nameColor: '#6A4FD0', level: 18, weeklyKm: 45, p: 0.65, pace: 285, elevPerKm: 22, hour: 7, league: true, followers: 58, following: 40 },
  { id: 'u4', name: 'ケンタ', color: 2, title: null, frame: null, nameColor: null, level: 12, weeklyKm: 36, p: 0.55, pace: 300, elevPerKm: 6, hour: 19, league: true, followers: 18, following: 22 },
  { id: 'u5', name: 'さとみ', color: 3, title: '早起きランナー', frame: '#1E9E62', nameColor: null, level: 13, weeklyKm: 29, p: 0.75, pace: 345, elevPerKm: 15, hour: 5, league: true, followers: 20, following: 26 },
  { id: 'u6', name: 'りょう', color: 6, title: 'トレイル好き', frame: null, nameColor: null, level: 11, weeklyKm: 25, p: 0.4, pace: 330, elevPerKm: 30, hour: 8, league: true, followers: 15, following: 19 },
  { id: 'u7', name: 'あや', color: 5, title: null, frame: null, nameColor: null, level: 9, weeklyKm: 21, p: 0.55, pace: 370, elevPerKm: 8, hour: 20, league: true, followers: 12, following: 14 },
  { id: 'u8', name: 'こうじ', color: 4, title: null, frame: null, nameColor: null, level: 8, weeklyKm: 17, p: 0.45, pace: 380, elevPerKm: 10, hour: 21, league: true, followers: 9, following: 11 },
  { id: 'u9', name: 'なお', color: 2, title: 'はじめて1か月', frame: null, nameColor: null, level: 3, weeklyKm: 9, p: 0.3, pace: 430, elevPerKm: 5, hour: 19, since: 18, league: true, followers: 6, following: 10 },
  { id: 'u13', name: 'まこと', color: 6, title: null, frame: null, nameColor: null, level: 1, weeklyKm: 0, p: 0, pace: 420, elevPerKm: 5, hour: 19, since: 0, league: true, followers: 1, following: 3 },
  { id: 'u10', name: 'ジョー', color: 1, title: 'サブ3目標', frame: '#FFC83D', nameColor: null, level: 20, weeklyKm: 55, p: 0.8, pace: 265, elevPerKm: 8, hour: 5, league: false, followers: 120, following: 60 },
  { id: 'u11', name: 'はるか', color: 4, title: null, frame: null, nameColor: null, level: 12, weeklyKm: 33, p: 0.6, pace: 275, elevPerKm: 11, hour: 7, league: false, followers: 30, following: 28 },
  { id: 'u12', name: 'ゆき', color: 0, title: null, frame: null, nameColor: null, level: 10, weeklyKm: 27, p: 0.5, pace: 340, elevPerKm: 9, hour: 18, league: false, followers: 14, following: 17 },
];
/** フォローしている人（ランキングの「フォロー中」） */
export const FOLLOWING = ['u1', 'u4', 'u10', 'u11', 'u12'];

export const person = (id: string) => PEOPLE.find((p) => p.id === id) ?? null;

// ---- 乱数（人と日付から決まる） ----
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rand(s: string) {
  let t = hash(s) + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const HISTORY_DAYS = 420;
let cache: { key: string; runs: DemoRun[] } | null = null;

/** 全員の記録（新しい順） */
export function allRuns(now = new Date()): DemoRun[] {
  const { today } = periodRange('day', now);
  const key = isoDate(today) + String(Math.floor((now.getTime() + 9 * 3600_000) / 3600_000) % 24);
  if (cache?.key === key) return cache.runs;
  const runs: DemoRun[] = [];
  for (const p of PEOPLE) {
    for (let d = 0; d < Math.min(HISTORY_DAYS, p.since ?? HISTORY_DAYS); d++) {
      const date = new Date(today.getTime() - d * 86400_000);
      const ds = isoDate(date);
      const r = (k: string) => rand(`${p.id}|${ds}|${k}`);
      if (p.p <= 0) continue;
      const runs7 = p.weeklyKm / (7 * p.p);
      const ran = (p.streak && d < p.streak) || r('run') < p.p;
      if (!ran) continue;
      const minute = Math.floor(r('min') * 50);
      const start = new Date(date.getTime() + (p.hour - 9) * 3600_000 + minute * 60_000);
      if (start.getTime() > now.getTime()) continue; // まだ走っていない
      const km = Math.max(2, Math.round(runs7 * (0.6 + 0.8 * r('km')) * (p.streak && d < p.streak ? 0.8 : 1) * 10) / 10);
      const durationS = Math.round(km * p.pace * (0.95 + 0.1 * r('pace')));
      const elevationM = Math.round(km * p.elevPerKm * (0.7 + 0.6 * r('elev')));
      const segments = p.league && km >= 8 ? ['s1', 's2'] : p.league && km >= 5 ? ['s1'] : [];
      runs.push({ id: `${p.id}-${ds}`, userId: p.id, date: ds, startedAt: start.toISOString(), distanceM: Math.round(km * 1000), durationS, elevationM, segments });
    }
  }
  runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  cache = { key, runs };
  return runs;
}

export const runsOf = (userId: string) => allRuns().filter((r) => r.userId === userId);
export const findRun = (id: string) => allRuns().find((r) => r.id === id) ?? null;

/** 期間の範囲（日付の文字列）。untilが指定されていれば、その日までで切る */
export function rangeOf(period: Period, offset = 0, until?: string) {
  const { start, end } = periodRange(period);
  let s = start, e = end;
  if (offset) {
    if (period === 'day') { s = new Date(s.getTime() + offset * 86400_000); e = s; }
    else if (period === 'week') { s = new Date(s.getTime() + offset * 7 * 86400_000); e = new Date(s.getTime() + 6 * 86400_000); }
    else if (period === 'month') { s = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + offset, 1)); e = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 0)); }
    else { s = new Date(Date.UTC(s.getUTCFullYear() + offset, 0, 1)); e = new Date(Date.UTC(s.getUTCFullYear(), 11, 31)); }
  }
  const from = isoDate(s);
  let to = isoDate(e);
  if (until && until < to) to = until;
  return { from, to };
}

export function totals(userId: string, from: string, to: string) {
  let distanceM = 0, elevationM = 0, count = 0;
  const days = new Set<string>();
  for (const r of allRuns()) {
    if (r.userId !== userId || r.date < from || r.date > to) continue;
    distanceM += r.distanceM;
    elevationM += r.elevationM;
    count++;
    days.add(r.date);
  }
  return { distanceM, elevationM, count, days: days.size };
}

export const valueOf = (t: ReturnType<typeof totals>, metric: Metric) => (metric === 'distance' ? t.distanceM : metric === 'elevation' ? t.elevationM : t.count);

export function isRookie(userId: string) {
  const p = person(userId);
  return p?.since !== undefined && p.since <= ROOKIE_DAYS;
}

/** ある範囲の順位表（0の人は順位なし。新人は順位を付けずに別に出す） */
export function standings(ids: string[], metric: Metric, from: string, to: string) {
  const rows = ids.map((id) => ({ id, value: valueOf(totals(id, from, to), metric), rookie: isRookie(id), rank: null as number | null }));
  rows.sort((a, b) => b.value - a.value || (a.id === ME ? -1 : 1));
  let rank = 0, shown = 0;
  let prev: number | null = null;
  for (const r of rows) {
    if (r.value <= 0 || r.rookie) continue;
    shown++;
    if (prev === null || r.value !== prev) rank = shown;
    r.rank = rank;
    prev = r.value;
  }
  return rows;
}

/** チームの1人あたり平均距離（km） */
export function leagueAvgKm(from: string, to: string) {
  const ids = leagueIds();
  return Math.round((ids.reduce((a, id) => a + totals(id, from, to).distanceM, 0) / ids.length / 1000) * 10) / 10;
}

export const leagueIds = () => PEOPLE.filter((p) => p.league).map((p) => p.id);
export const followIds = () => [ME, ...FOLLOWING];

/** 直近n週（今週を除く）のある値の中央値。大会など1回だけの大きな週に引っぱられないように中央値にする */
export function medianWeeks(userId: string, n: number, pick: (t: ReturnType<typeof totals>) => number) {
  const vals: number[] = [];
  for (let i = 1; i <= n; i++) {
    const { from, to } = rangeOf('week', -i);
    vals.push(pick(totals(userId, from, to)));
  }
  vals.sort((a, b) => a - b);
  return vals[Math.floor(vals.length / 2)] ?? 0;
}

/** 連続日数（今日まだ走っていなければ昨日まで） */
export function streakOf(userId: string) {
  const dates = new Set(runsOf(userId).map((r) => r.date));
  const { today } = periodRange('day');
  let d = dates.has(isoDate(today)) ? 0 : 1;
  let n = 0;
  while (dates.has(isoDate(new Date(today.getTime() - (d + n) * 86400_000)))) n++;
  return n;
}

/** チーム対抗戦の組み分け（今月の距離で「蛇行」に分ける。管理者メニューの自動分けと同じ） */
export function battleSplit(): [string[], string[]] {
  const { from, to } = rangeOf('month');
  const sorted = leagueIds().map((id) => ({ id, km: totals(id, from, to).distanceM })).sort((a, b) => b.km - a.km);
  const a: string[] = [], b: string[] = [];
  sorted.forEach((m, i) => ((i % 4 === 0 || i % 4 === 3) ? a : b).push(m.id));
  return [a, b];
}
