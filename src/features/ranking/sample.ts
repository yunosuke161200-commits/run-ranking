/** Supabase未接続のときに出す見本データ（承認済みの試作と同じ顔ぶれ） */
import type { Metric, Period } from '@/lib/period';

import type { League, RankingRow, Scope } from './types';

type P = {
  id: string; name: string; me?: boolean; d: number[]; e: number; c: number[];
  title: string; frame: string | null; color: string | null; bg: number; delta: number;
};

const league: P[] = [
  { id: 'u1', name: 'たけし', d: [12.0, 48.6, 182.4, 2104], e: 12, c: [1, 5, 19, 221], title: '坂の鬼', frame: '#FFC83D', color: null, bg: 0, delta: 0 },
  { id: 'me', name: 'ゆう', me: true, d: [10.2, 45.4, 171.0, 1890], e: 9, c: [1, 6, 22, 240], title: '30日連続', frame: '#0B7F73', color: null, bg: 7, delta: 1 },
  { id: 'u3', name: 'みさき', d: [0, 41.8, 190.2, 2230], e: 22, c: [0, 4, 17, 198], title: '多摩川堤防の区間王', frame: '#B69CFF', color: '#6A4FD0', bg: 1, delta: -1 },
  { id: 'u4', name: 'ケンタ', d: [15.0, 38.0, 150.5, 1650], e: 6, c: [1, 4, 16, 180], title: '', frame: null, color: null, bg: 2, delta: 0 },
  { id: 'u5', name: 'さとみ', d: [8.0, 31.5, 120.3, 1420], e: 15, c: [1, 5, 20, 230], title: '早起きランナー', frame: '#1E9E62', color: null, bg: 3, delta: 2 },
  { id: 'u6', name: 'りょう', d: [0, 27.2, 98.0, 1210], e: 30, c: [0, 3, 12, 150], title: 'トレイル好き', frame: null, color: null, bg: 6, delta: -1 },
  { id: 'u7', name: 'あや', d: [6.5, 22.4, 88.6, 980], e: 8, c: [1, 4, 15, 170], title: '', frame: null, color: null, bg: 5, delta: 0 },
  { id: 'u8', name: 'こうじ', d: [5.0, 18.0, 70.2, 860], e: 10, c: [1, 3, 11, 130], title: '', frame: null, color: null, bg: 4, delta: -1 },
  { id: 'u9', name: 'なお', d: [0, 12.5, 52.0, 610], e: 5, c: [0, 2, 9, 95], title: 'はじめて1か月', frame: null, color: null, bg: 2, delta: 0 },
];
const follow: P[] = [
  league[0], league[1], league[3],
  { id: 'u10', name: 'ジョー', d: [21.1, 52.3, 160.0, 1500], e: 4, c: [1, 3, 10, 120], title: 'サブ3目標', frame: '#FFC83D', color: null, bg: 1, delta: 1 },
  { id: 'u11', name: 'はるか', d: [7.2, 36.1, 140.0, 1700], e: 14, c: [1, 5, 18, 200], title: '', frame: null, color: null, bg: 4, delta: -1 },
  { id: 'u12', name: 'ゆき', d: [0, 29.0, 110.0, 1300], e: 9, c: [0, 3, 13, 160], title: '', frame: null, color: null, bg: 0, delta: 0 },
];

const PI: Record<Period, number> = { day: 0, week: 1, month: 2, year: 3 };

export const sampleLeagues: League[] = [{ id: 'sample', name: '多摩川ランナーズ' }];

export function sampleRanking(scope: Scope, period: Period, metric: Metric): RankingRow[] {
  const p = PI[period];
  const list = scope === 'league' ? league : follow;
  const rows = list.map((r) => {
    const value = metric === 'distance' ? r.d[p] * 1000 : metric === 'elevation' ? Math.round(r.d[p] * r.e) : r.c[p];
    return {
      userId: r.id, name: r.name, avatarUrl: null, avatarColor: r.bg, level: 10, title: r.title || null,
      frameColor: r.frame, nameColor: r.color, value, rank: null as number | null,
      delta: period === 'day' ? null : r.delta, simple: false, isMe: !!r.me,
    };
  });
  rows.sort((a, b) => b.value - a.value || (a.isMe ? -1 : 1));
  let rank = 0;
  rows.forEach((r, i) => {
    if (r.value > 0) rank = i === 0 || rows[i - 1].value !== r.value ? i + 1 : rank;
    r.rank = r.value > 0 ? rank : null;
  });
  return rows;
}
