/** 期間の計算（日本時間・週は月曜始まり。詳細設計書 1章） */
export type Period = 'day' | 'week' | 'month' | 'year';
export type Metric = 'distance' | 'elevation' | 'count';

const DOW = ['日', '月', '火', '水', '木', '金', '土'];

/** 日本時間の「今日」を年月日で返す */
export function jstToday(now = new Date()): { y: number; m: number; d: number } {
  const t = new Date(now.getTime() + 9 * 3600_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const days = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400_000);

export function isoDate(dt: Date) {
  return dt.toISOString().slice(0, 10);
}

export function periodRange(period: Period, now = new Date()): { start: Date; end: Date; today: Date } {
  const { y, m, d } = jstToday(now);
  const today = utc(y, m, d);
  switch (period) {
    case 'day':
      return { start: today, end: today, today };
    case 'week': {
      const offset = (today.getUTCDay() + 6) % 7; // 月曜=0
      const start = utc(y, m, d - offset);
      return { start, end: utc(y, m, d - offset + 6), today };
    }
    case 'month':
      return { start: utc(y, m, 1), end: utc(y, m + 1, 0), today };
    case 'year':
      return { start: utc(y, 1, 1), end: utc(y, 12, 31), today };
  }
}

/** 期間の残り日数（今日も数える。どの画面もこれを使う） */
export function daysLeft(period: Period, now = new Date()): number {
  const { end, today } = periodRange(period, now);
  return days(today, end) + 1;
}

/** ある日（YYYY-MM-DD）までの残り日数（今日も数える。過ぎていれば0） */
export function daysLeftUntil(endsOn: string, now = new Date()): number {
  const { today } = periodRange('day', now);
  return Math.max(0, days(today, new Date(`${endsOn}T00:00:00Z`)) + 1);
}

/** 画面の上に出す期間の説明。例「12/14（月）〜12/20（日）・残り6日」（残りは今日を含む） */
export function periodCaption(period: Period, now = new Date()): string {
  const { start, end, today } = periodRange(period, now);
  const left = daysLeft(period, now);
  const md = (dt: Date) => `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}（${DOW[dt.getUTCDay()]}）`;
  switch (period) {
    case 'day':
      return `${today.getUTCMonth() + 1}月${today.getUTCDate()}日（${DOW[today.getUTCDay()]}）・今日の順位は0時に確定`;
    case 'week':
      return `${md(start)}〜${md(end)}・残り${left}日`;
    case 'month':
      return `${today.getUTCMonth() + 1}月・残り${left}日`;
    case 'year':
      return `${today.getUTCFullYear()}年・残り${left}日`;
  }
}

export const PeriodLabels: Record<Period, string> = { day: '今日', week: '今週', month: '今月', year: '今年' };
export const MetricLabels: Record<Metric, string> = { distance: '距離', elevation: '獲得標高', count: '回数' };
export const MetricUnits: Record<Metric, string> = { distance: 'km', elevation: 'm', count: '回' };

/** 値の表示。距離は0.1km単位で切り捨て、標高と回数は3桁区切り */
export function formatValue(metric: Metric, value: number): string {
  if (metric === 'distance') return (Math.floor(value / 100) / 10).toFixed(1);
  return Math.round(value).toLocaleString('ja-JP');
}
