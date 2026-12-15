import type { Metric, Period } from '@/lib/period';

export type Scope = 'league' | 'following';

export type RankingRow = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  avatarColor: number;
  level: number;
  title: string | null;
  /** 装飾の枠の色（なければnull） */
  frameColor: string | null;
  /** 装飾の名前の色（なければnull） */
  nameColor: string | null;
  /** 距離はm、標高はm、回数は回 */
  value: number;
  /** 0の人はnull（順位を付けない） */
  rank: number | null;
  /** 前日からの順位の変化（＋で上がった）。わからなければnull */
  delta: number | null;
  simple: boolean;
  isMe: boolean;
  /** 走り始めて4週間以内（順位を付けず「新人」と出す） */
  rookie?: boolean;
  /** 前の期間（先週・先月など）の自分の値。新人の「自分の伸び」に使う */
  prevValue?: number | null;
};

export type League = { id: string; name: string };

export type RankingQuery = { scope: Scope; leagueId: string | null; period: Period; metric: Metric };
