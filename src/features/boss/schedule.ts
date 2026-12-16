/**
 * ボスの出現する時間帯。決まった式で毎日の時間帯を出すので、通信なしで全員に同じ時間が見える。
 * 1日1回、朝5時〜夜9時ごろのどこかで現れて、3〜12時間いる（日本時間）。入門ボスはいつでもいる。
 * ここは他のファイルに依存させない（node --test で直接テストするため）。
 */

export type BossPhase = 'live' | 'hurry' | 'lock' | 'always';
export type BossWindow = { phase: BossPhase; start: number; end: number; msLeft: number };

const H = 3600_000;
const DAY = 24 * H;
const JST = 9 * H;
/** 残りがこれより短いと「もうすぐ消える」 */
export const HURRY_MS = H;

const dayIndex = (t: number) => Math.floor((t + JST) / DAY);
const dayStart = (d: number) => d * DAY - JST;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  // 下の桁まで散らす
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** d日目（日本時間）の出現時間帯 */
export function windowOfDay(bossId: string, d: number): { start: number; end: number } {
  const h = hash(`${bossId}:${d}`);
  const startH = 5 + (h % 17);
  const startQ = (h >>> 5) % 4;
  const lenH = 3 + ((h >>> 9) % 10);
  const start = dayStart(d) + startH * H + startQ * 15 * 60_000;
  return { start, end: start + lenH * H };
}

/** 今いるか、次はいつ出るか。重なった時間帯はつなげる */
export function bossWindow(bossId: string, now: number, always = false): BossWindow {
  if (always) {
    const end = dayStart(dayIndex(now) + 1);
    return { phase: 'always', start: dayStart(dayIndex(now)), end, msLeft: end - now };
  }
  const d = dayIndex(now);
  const ws = [-2, -1, 0, 1, 2, 3].map((k) => windowOfDay(bossId, d + k)).sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const w of ws) {
    const last = merged[merged.length - 1];
    if (last && w.start <= last.end) last.end = Math.max(last.end, w.end);
    else merged.push({ ...w });
  }
  const cur = merged.find((w) => w.start <= now && now < w.end);
  if (cur) {
    const msLeft = cur.end - now;
    return { phase: msLeft < HURRY_MS ? 'hurry' : 'live', start: cur.start, end: cur.end, msLeft };
  }
  const next = merged.find((w) => w.start > now)!;
  return { phase: 'lock', start: next.start, end: next.end, msLeft: next.start - now };
}

export const isOut = (w: BossWindow) => w.phase !== 'lock';

/** 1:02:03 / 12:03 / 2日5時間 */
export function fmtClock(ms: number): string {
  if (ms >= DAY) return `${Math.floor(ms / DAY)}日${Math.floor((ms % DAY) / H)}時間`;
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
}

/** 3時間12分 / 45分 / 2日5時間 */
export function fmtShort(ms: number): string {
  if (ms >= DAY) return `${Math.floor(ms / DAY)}日${Math.floor((ms % DAY) / H)}時間`;
  const m = Math.max(0, Math.ceil(ms / 60_000));
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}時間${m % 60}分` : `${m}分`;
}
