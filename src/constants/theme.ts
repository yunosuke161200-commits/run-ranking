/**
 * デザインの部品（基本設計書 5章、/mnt/project-files/brand/brand.md）
 * ブランド色はティール1色＋白。金銀銅・上下の色は順位の表示だけに使う。
 */
export const Colors = {
  brand: '#0B7F73',
  brandDark: '#09665D',
  brandTint: '#E3F3F1',
  background: '#F5F8F8',
  card: '#FFFFFF',
  cardBorder: '#E6ECEB',
  track: '#E9EEEE',
  line: '#DCE3E2',
  text: '#16201F',
  textSub: '#465150',
  textMuted: '#5E6B6A',
  textFaint: '#9AA5A4',
  onBrand: '#FFFFFF',
  // 順位を伝える色
  gold: '#FFC83D',
  silver: '#A9B4B3',
  bronze: '#E0A070',
  goldText: '#A6780A',
  silverText: '#5E6B6A',
  bronzeText: '#A0622A',
  up: '#1E9E62',
  down: '#D64545',
} as const;

/** アバターの背景に使うカラフルな色 */
export const AvatarColors = ['#7FD1FF', '#FFB4D2', '#FFC48A', '#9FE3C1', '#B69CFF', '#A0E7FF', '#E0A070', '#BFE5E0'] as const;

export const Space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const Radius = { card: 16, button: 12, pill: 999 } as const;
export const FontSize = { hero: 34, h1: 28, h2: 20, h3: 17, body: 15, small: 13, tiny: 11 } as const;

/** 押せる部分の最小サイズ（Apple 44pt / Android 48dp） */
export const MinTouch = 48;

export const tabular = { fontVariant: ['tabular-nums'] as const };
