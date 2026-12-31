// 走った距離 → ボスへのダメージ（RNに依存しないのでテストできる）
// 数字は WAKKA-write/02_project/boss-balance.md「ボス戦の数値設計 v1」より：
//   1kmごとに「10×［(1+レベル・ステータス)(1+装備)＋型ボーナス］」を足す。
// レベル・装備・型ボーナスはまだ入っていないので、いまは 0 のまま（基本の 10/km だけ）。

export const BASE_DAMAGE_PER_KM = 10;

export type DamageBonus = {
  levelStat?: number; // レベル・ステータスの上乗せ（0〜）
  gear?: number; // 装備の上乗せ（0〜）
  style?: number; // 型ボーナス（1kmあたり最大0.5）
};

/** 走った距離（m）から、ここまでに入ったダメージ */
export function damageFromMeters(meters: number, b: DamageBonus = {}): number {
  const km = Math.max(0, meters) / 1000;
  const perKm = BASE_DAMAGE_PER_KM * ((1 + (b.levelStat ?? 0)) * (1 + (b.gear ?? 0)) + (b.style ?? 0));
  return km * perKm;
}

/** ボスの残りHP（0未満にはしない） */
export const remainingHp = (hpMax: number, damage: number) => Math.max(0, hpMax - damage);
