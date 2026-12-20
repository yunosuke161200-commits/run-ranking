import { useEffect, useState } from 'react';

import { isoDate, periodRange } from '@/lib/period';
import { supabase } from '@/lib/supabase';

/** 受け取りボックスの1件 */
export type InboxItem = {
  id: number;
  kind: 'login_bonus' | 'mission' | 'ranking' | 'boss' | 'event' | 'other';
  title: string;
  detail: string | null;
  points: number;
  xp: number;
  shards: number;
  created_at: string;
  expires_at: string;
  claimed_at: string | null;
};
export type ClaimResult = { count: number; points: number; xp: number; shards: number; level_up: number | null };

/** ログインボーナスの報酬（曜日ごと。サーバーの login_bonus_reward と同じ） */
export type BonusReward = { points: number; shards: number; box?: boolean };
export const BONUS_REWARDS: BonusReward[] = [
  { points: 5, shards: 0 },
  { points: 0, shards: 1 },
  { points: 10, shards: 0 },
  { points: 5, shards: 0 },
  { points: 0, shards: 1 },
  { points: 10, shards: 0 },
  { points: 30, shards: 3, box: true },
];
/** スタンプの下の小さな文字（5pt／かけら1／宝箱） */
export const bonusLabel = (r: BonusReward) => (r.box ? '宝箱' : r.shards ? `かけら${r.shards}` : `${r.points}pt`);
/** 報酬の中身を1行で（かけら3・30pt） */
export const rewardText = (r: { points: number; shards: number; xp?: number }) =>
  [r.shards ? `かけら${r.shards}` : null, r.points ? `${r.points}pt` : null, r.xp ? `${r.xp}XP` : null].filter(Boolean).join('・');

/** weekday: 1=月 … 7=日。days: 今週来た曜日 */
export type LoginBonus = { is_new: boolean; weekday: number; count: number; days: number[]; reward: BonusReward };

/* ---------- 見本（Supabase未接続のとき） ---------- */
const todayWd = () => ((periodRange('day').today.getUTCDay() + 6) % 7) + 1;
let sampleBonusShown = false;
let sampleInbox: InboxItem[] | null = null;
function sampleItems(): InboxItem[] {
  if (sampleInbox) return sampleInbox;
  const now = Date.now();
  const at = (h: number) => new Date(now - h * 3600_000).toISOString();
  const exp = (h: number) => new Date(now - h * 3600_000 + 30 * 86400_000).toISOString();
  const wd = todayWd();
  const r = BONUS_REWARDS[wd - 1];
  sampleInbox = [
    { id: 1, kind: 'login_bonus', title: 'ログインボーナス', detail: `${wd > 3 ? wd - 1 : wd}日目 ・ ${rewardText(r)}`, points: r.points, xp: 0, shards: r.shards, created_at: at(0.1), expires_at: exp(0.1), claimed_at: null },
    { id: 2, kind: 'mission', title: 'ミッション報酬', detail: '仲間におうえんを送る ・ 5pt', points: 5, xp: 20, shards: 0, created_at: at(2), expires_at: exp(2), claimed_at: null },
    { id: 3, kind: 'ranking', title: '先週の全国ランキング', detail: '上位25% ・ 100pt', points: 100, xp: 0, shards: 0, created_at: at(30), expires_at: exp(30), claimed_at: null },
    { id: 4, kind: 'login_bonus', title: 'ログインボーナス', detail: '3日目 ・ 10pt', points: 10, xp: 0, shards: 0, created_at: at(50), expires_at: exp(50), claimed_at: at(49) },
  ];
  return sampleInbox;
}

/* ---------- ログインボーナス ---------- */
/** アプリを開いたときに呼ぶ。今日がまだなら記録して、報酬を受け取りボックスへ届ける */
export async function checkLoginBonus(): Promise<LoginBonus> {
  if (!supabase) {
    const wd = todayWd();
    const days = Array.from({ length: wd }, (_, i) => i + 1).filter((d) => d !== 3 || wd === 3);
    const is_new = !sampleBonusShown;
    sampleBonusShown = true;
    return { is_new, weekday: wd, count: days.length, days, reward: BONUS_REWARDS[wd - 1] };
  }
  const { data, error } = await supabase.rpc('login_bonus');
  if (error) throw error;
  if ((data as LoginBonus).is_new) refreshInboxCount();
  return data as LoginBonus;
}

/* ---------- 受け取りボックス ---------- */
export async function loadInbox(history: boolean): Promise<InboxItem[]> {
  if (!supabase) {
    const all = sampleItems();
    return history ? all.filter((x) => x.claimed_at) : all.filter((x) => !x.claimed_at);
  }
  const { data, error } = await supabase.rpc('my_inbox', { history });
  if (error) throw error;
  return data as InboxItem[];
}

/** ids を省くとまとめて受け取る */
export async function claimInbox(ids?: number[]): Promise<ClaimResult> {
  if (!supabase) {
    const now = new Date().toISOString();
    const got = sampleItems().filter((x) => !x.claimed_at && (!ids || ids.includes(x.id)));
    got.forEach((x) => (x.claimed_at = now));
    notifyCount(sampleItems().filter((x) => !x.claimed_at).length);
    return { count: got.length, points: got.reduce((a, b) => a + b.points, 0), xp: got.reduce((a, b) => a + b.xp, 0), shards: got.reduce((a, b) => a + b.shards, 0), level_up: null };
  }
  const { data, error } = await supabase.rpc('claim_inbox', { ids: ids ?? null });
  if (error) throw error;
  refreshInboxCount();
  return data as ClaimResult;
}

// ---- 受け取れる件数（受信箱ボタンの数字）----
const listeners = new Set<(n: number) => void>();
let lastCount = 0;
function notifyCount(n: number) {
  lastCount = n;
  listeners.forEach((f) => f(n));
}
export async function refreshInboxCount() {
  if (!supabase) return notifyCount(sampleItems().filter((x) => !x.claimed_at).length);
  const { data } = await supabase.rpc('inbox_count');
  notifyCount((data as number) ?? 0);
}
export function useInboxCount() {
  const [n, setN] = useState(lastCount);
  useEffect(() => {
    listeners.add(setN);
    refreshInboxCount().catch(() => {});
    return () => {
      listeners.delete(setN);
    };
  }, []);
  return n;
}

/** 「今日」「昨日」「12/16」（日本時間） */
export function dayLabel(iso: string) {
  const today = periodRange('day').today;
  const jst = new Date(new Date(iso).getTime() + 9 * 3600_000);
  const local = jst.toISOString().slice(0, 10);
  if (local === isoDate(today)) return '今日';
  if (local === isoDate(new Date(today.getTime() - 86400_000))) return '昨日';
  return `${jst.getUTCMonth() + 1}/${jst.getUTCDate()}`;
}
