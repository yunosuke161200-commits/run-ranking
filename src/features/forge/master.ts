/**
 * 工房の武器データ（見本）。数はすべて仮。素材・コインの持ち数はまだ裏の仕組みがないので見本の値。
 * 属性ハムの剣は、ハムリンの剣を強化して枝分かれ（派生）させて作る。
 */
export type WeaponKind = 'sword' | 'axe';
export const KIND_LABEL: Record<WeaponKind, string> = { sword: '剣', axe: '斧' };

export type Cost = { label: string; have: number; need: number };
export type Branch = { id: string; element: string; icon: string; name: string; costs: Cost[] };
export type Weapon = { id: string; kind: WeaponKind; name: string; from: string; stars?: number; maxStars?: number; branches?: Branch[] };

/** この星まで強化すると派生できる */
export const BRANCH_STARS = 3;

const branch = (id: string, element: string, icon: string, name: string, mat: string): Branch => ({
  id, element, icon, name,
  costs: [{ label: `ハムリンの剣 ★${BRANCH_STARS}`, have: 2, need: BRANCH_STARS }, { label: mat, have: 0, need: 3 }, { label: 'コイン', have: 120, need: 400 }],
});

export const WEAPONS: Weapon[] = [
  {
    id: 'hamlin_sword', kind: 'sword', name: 'ハムリンの剣', from: 'ハムリン', stars: 2, maxStars: 5,
    branches: [
      branch('hino', '炎', '🔥', 'ヒノハムの剣', '燃える頬袋'),
      branch('mizu', '水', '💧', 'ミズハムの剣', 'たぷたぷ頬袋'),
      branch('rai', '雷', '⚡', 'ライハムの剣', '帯電した頬袋'),
      branch('ishi', '地', '🪨', 'イシハムの剣', '石の頬袋'),
      branch('thief', '闇', '🌙', 'ハムシーフの剣', '盗賊のずきん'),
    ],
  },
  { id: 'samurai_sword', kind: 'sword', name: '侍の刀', from: 'ハムライ' },
  { id: 'knight_sword', kind: 'sword', name: '騎士の剣', from: 'ハムリンナイト' },
  { id: 'kama_sword', kind: 'sword', name: '鎌の剣', from: 'カマイタチ' },
  { id: 'berserk_axe', kind: 'axe', name: '狂戦士の斧', from: 'ハムバーサク' },
];
