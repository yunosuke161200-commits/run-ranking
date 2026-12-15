/**
 * デザインの部品（基本設計書 5章、/mnt/project-files/brand/brand.md）
 * 黒とグレーの背景に白い文字。色はカードと小さな差し色だけ。金銀銅・上下の色は順位の表示だけに使う。
 */
export const Colors = {
  // 黒とグレーが基本。色はカードと、ごく小さな差し色（ティール）にだけ使う
  brand: '#2BC4A9',
  brandDark: '#1E9C86',
  brandTint: '#1E2A28',
  background: '#121212',
  card: '#1E1E1E',
  cardBorder: '#1E1E1E',
  track: '#2A2A2A',
  line: '#3A3A3A',
  text: '#FFFFFF',
  textSub: '#C8C8C8',
  textMuted: '#A7A7A7',
  textFaint: '#6A6A6A',
  onBrand: '#000000',
  // 目立たせる面（自分の順位、目標の追い込みなど）。くすんだ単色、文字は白
  hero: '#1F6F62',
  onHero: '#FFFFFF',
  // 順位を伝える色
  gold: '#F2C14E',
  silver: '#B3B3B3',
  bronze: '#D9925B',
  goldText: '#F2C14E',
  silverText: '#C8C8C8',
  bronzeText: '#E3A273',
  up: '#4FD18B',
  down: '#F2665B',
} as const;

/**
 * カードの色（1枚ごとに違う色。どれもくすませて、明るさをそろえる。グラデーションは使わない）
 * 同じ記録・同じ人には、いつも同じ色が出るように id から選ぶ
 */
export const CardColors = ['#2D7D6B', '#8C5A9E', '#C1622F', '#3B5998', '#A2384F', '#5F7F3A', '#2F7EA6', '#9A7B2F'] as const;
export function cardColorOf(key: string) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return CardColors[h % CardColors.length];
}

/** アバターの背景に使うカラフルな色 */
export const AvatarColors = ['#7FD1FF', '#FFB4D2', '#FFC48A', '#9FE3C1', '#B69CFF', '#A0E7FF', '#E0A070', '#BFE5E0'] as const;

export const Space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const Radius = { card: 16, button: 12, pill: 999 } as const;
export const FontSize = { hero: 34, h1: 28, h2: 20, h3: 17, body: 15, small: 13, tiny: 11 } as const;

/** 押せる部分の最小サイズ（Apple 44pt / Android 48dp） */
export const MinTouch = 48;

/** 数字は欧文の書体（Figtree）で。日本語はシステムの書体（ヒラギノ）のまま */
export const Fonts = { num: 'Figtree_700Bold', numMedium: 'Figtree_600SemiBold' } as const;
export const tabular = { fontVariant: ['tabular-nums'] as const, fontFamily: Fonts.num };
