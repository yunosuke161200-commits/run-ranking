/**
 * ご当地ボスの計算（企画書「ご当地ランスポット ボス戦 企画案」の数字）
 * 画面での見込み表示に使う。正式な判定はサーバー（supabase/migrations/*_gotochi_boss.sql）で同じ式を使う。
 * ここは他のファイルに依存させない（node --test で直接テストするため）。
 */

export type Strength = 'yururi' | 'futsuu' | 'honki';
export type Mode = 'solo' | 'team' | 'remote';
export type Rarity = 'rare' | 'epic';

/** 1kmあたりの基本ダメージ */
export const BASE_DAMAGE_PER_KM = 10;

/** ソロのHP（上乗せなしで 3km / 8km / 15km） */
export const SOLO_HP: Record<Strength, number> = { yururi: 30, futsuu: 80, honki: 150 };
export const STRENGTH_LABEL: Record<Strength, string> = { yururi: 'ゆるり', futsuu: 'ふつう', honki: '本気' };

/** チームのHP：ソロ本気の2倍（3人以下）〜3倍（10人以上）。その間は人数で直線に増える */
export function teamHp(participants: number): number {
  const n = Math.max(1, Math.floor(participants));
  const mult = n <= 3 ? 2 : n >= 10 ? 3 : 2 + (n - 3) / 7;
  return Math.round(SOLO_HP.honki * mult);
}

/** 季節で強くなる期間はHPを1.2倍 */
export const SEASON_HP_MULT = 1.2;

// ---------- 上乗せ ----------
export const LEVEL_BONUS_PER_LV = 0.002;
export const LEVEL_BONUS_MAX_LV = 30;
export const STAT_MAX_BONUS = 0.08;
export const GEAR_BONUS_CAP = 0.3;
export const ON_COURSE_BONUS = 0.1;
export const WEAKNESS_BONUS = 0.1;
export const ROOKIE_TEAM_MULT = 1.5;
export const ROOKIE_DAYS = 30;
export const REMOTE_FACTOR = 1 / 3;

export const levelBonus = (level: number) => Math.min(Math.max(level, 0), LEVEL_BONUS_MAX_LV) * LEVEL_BONUS_PER_LV;

/** 直近4週間の記録から決まるステータス（0〜1。1で満タン） */
export type Stats = { konjou: number; stamina: number; kire: number };
export function computeStats(input: { runDays28: number; km28: number; fastDays28: number }): Stats {
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return {
    konjou: clamp(input.runDays28 / 16), // 週4日 × 4週
    stamina: clamp(input.km28 / 100),
    kire: clamp(input.fastDays28 / 8),
  };
}

/** ★ごとの効果（割合） */
export const STAR_BONUS: Record<Rarity, readonly number[]> = {
  rare: [0.03, 0.035, 0.04, 0.05, 0.06],
  epic: [0.04, 0.045, 0.05, 0.06, 0.07],
};
/** その土地のボスと戦うときに、ご当地アイテムに足す分 */
export const HOME_SPOT_ITEM_BONUS = 0.03;

export function itemBonus(rarity: Rarity, stars: number, atHomeSpot: boolean): number {
  const s = Math.max(1, Math.min(5, Math.round(stars)));
  return STAR_BONUS[rarity][s - 1] + (atHomeSpot ? HOME_SPOT_ITEM_BONUS : 0);
}

export type DamageInput = {
  distanceKm: number;
  onCourseKm: number; // 周回コースの上を走った距離（近所からの参加は0）
  fast: boolean; // 普段のペースより速かったか（キレが効く）
  level: number;
  stats: Stats;
  gearBonus: number; // 条件を満たした装備の合計（上限前）
  mode: Mode;
  weakness: boolean; // 地図のかけらで弱点が分かっている
  rookie: boolean; // 始めて30日以内（チーム戦だけ効く）
};

export type DamageBreakdown = {
  base: number;
  levelAndStats: number; // 上乗せの割合（レベル＋こんじょう＋スタミナ平均＋キレ平均、最大0.3）
  gear: number; // 装備の割合（最大0.3）
  onCourse: number;
  multiplier: number; // 弱点・ルーキー・近所から の掛け算
  total: number;
};

/** 1回の挑戦で入るダメージ */
export function computeDamage(i: DamageInput): DamageBreakdown {
  const km = Math.max(0, i.distanceKm);
  const onCourseKm = i.mode === 'remote' ? 0 : Math.min(Math.max(0, i.onCourseKm), km);
  const base = km * BASE_DAMAGE_PER_KM;

  // スタミナは5km目から先、キレは速く走った日だけ。km全体にならした割合にして、レベルと合わせて上限0.3
  const staminaShare = km > 0 ? (Math.max(km - 5, 0) / km) * i.stats.stamina * STAT_MAX_BONUS : 0;
  const kireShare = i.fast ? i.stats.kire * STAT_MAX_BONUS : 0;
  const levelAndStats = Math.min(
    levelBonus(i.level) + i.stats.konjou * STAT_MAX_BONUS + staminaShare + kireShare,
    LEVEL_BONUS_MAX_LV * LEVEL_BONUS_PER_LV + 3 * STAT_MAX_BONUS,
  );
  const gear = Math.min(Math.max(i.gearBonus, 0), GEAR_BONUS_CAP);
  const onCourse = onCourseKm * BASE_DAMAGE_PER_KM * ON_COURSE_BONUS;

  let multiplier = 1;
  if (i.weakness) multiplier *= 1 + WEAKNESS_BONUS;
  if (i.rookie && i.mode !== 'solo') multiplier *= ROOKIE_TEAM_MULT;
  if (i.mode === 'remote') multiplier *= REMOTE_FACTOR;

  const total = (base * (1 + levelAndStats) * (1 + gear) + onCourse) * multiplier;
  return { base, levelAndStats, gear, onCourse, multiplier, total: Math.round(total * 10) / 10 };
}

/** 1kmあたりのダメージの見込み（コース上・弱点なし） */
export function damagePerKm(level: number, stats: Stats, gearBonus: number): number {
  const lvSt = Math.min(levelBonus(level) + stats.konjou * STAT_MAX_BONUS, 0.3);
  return BASE_DAMAGE_PER_KM * (1 + lvSt) * (1 + Math.min(gearBonus, GEAR_BONUS_CAP)) + BASE_DAMAGE_PER_KM * ON_COURSE_BONUS;
}

/** HPを削りきるのに要る距離の見込み（km） */
export const kmToDefeat = (hp: number, perKm: number) => (perKm > 0 ? hp / perKm : Infinity);

// ---------- ★の抽選 ----------
/** ★1〜★5の確率。倒した回数が0〜4回は左、20回以上は右、その間は直線で近づく */
export const STAR_ODDS_START = [0.4, 0.3, 0.18, 0.09, 0.03] as const;
export const STAR_ODDS_END = [0.15, 0.25, 0.3, 0.2, 0.1] as const;

export function starOdds(previousDefeats: number): number[] {
  const t = Math.max(0, Math.min(1, (previousDefeats - 4) / 16));
  return STAR_ODDS_START.map((a, k) => a + (STAR_ODDS_END[k] - a) * t);
}

/** rand は [0,1) を返す関数。ソロ本気は2回引いて良い方 */
export function rollStars(previousDefeats: number, rand: () => number, twice = false): number {
  const odds = starOdds(previousDefeats);
  const once = () => {
    let r = rand();
    for (let k = 0; k < 5; k++) {
      if (r < odds[k]) return k + 1;
      r -= odds[k];
    }
    return 5;
  };
  const a = once();
  return twice ? Math.max(a, once()) : a;
}

/** 手に入ったアイテムの扱い：持っていない／★が上なら入れ替え、同じか下ならかけら1つ */
export function receiveItem(owned: number | null, rolled: number): { stars: number; shard: boolean } {
  if (owned == null || rolled > owned) return { stars: rolled, shard: false };
  return { stars: owned, shard: true };
}
export const SHARDS_PER_STAR = 5;

// ---------- 近所の小ボスと地図のかけら ----------
/** 今週の小ボスのHP（km）：直近4週の1週あたりの距離の半分、5〜30km。始めた週は3km */
export function smallBossKm(avgWeeklyKm: number, firstWeek: boolean): number {
  if (firstWeek) return 3;
  return Math.max(5, Math.min(30, Math.round((avgWeeklyKm / 2) * 10) / 10));
}
export const MAP_PIECES_FOR_WEAKNESS = 5;
/** その週にもらえる地図のかけら（小ボス撃破で1、3日以上走って1） */
export const weeklyMapPieces = (smallBossDefeated: boolean, runDays: number) =>
  (smallBossDefeated ? 1 : 0) + (runDays >= 3 ? 1 : 0);
