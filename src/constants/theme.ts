/**
 * デザインの部品（基本設計書 5章、/mnt/project-files/brand/brand.md）
 * ブランド色はティール1色。黒い背景に白い文字。金銀銅・上下の色は順位の表示だけに使う。
 */
export const Colors = {
  // 黒い背景に、明るいティールを差し色として使う
  brand: '#22C9B1',
  brandDark: '#0E8C7E',
  brandTint: '#0F2A27',
  background: '#07090A',
  card: '#121718',
  cardBorder: '#1F2829',
  track: '#1C2425',
  line: '#2A3536',
  text: '#F3F7F7',
  textSub: '#C2CCCC',
  textMuted: '#8D9A9A',
  textFaint: '#56625F',
  onBrand: '#032521',
  // ヒーローカード（グラデーションの面）の上の文字
  onHero: '#FFFFFF',
  heroFrom: '#139A89',
  heroTo: '#062F2B',
  // 順位を伝える色
  gold: '#FFC83D',
  silver: '#A9B4B3',
  bronze: '#E0A070',
  goldText: '#FFD46B',
  silverText: '#C2CCCC',
  bronzeText: '#EDB083',
  up: '#3DDC8F',
  down: '#FF6B6B',
} as const;

/** アバターの背景に使うカラフルな色 */
export const AvatarColors = ['#7FD1FF', '#FFB4D2', '#FFC48A', '#9FE3C1', '#B69CFF', '#A0E7FF', '#E0A070', '#BFE5E0'] as const;

export const Space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const Radius = { card: 16, button: 12, pill: 999 } as const;
export const FontSize = { hero: 34, h1: 28, h2: 20, h3: 17, body: 15, small: 13, tiny: 11 } as const;

/** 押せる部分の最小サイズ（Apple 44pt / Android 48dp） */
export const MinTouch = 48;

export const tabular = { fontVariant: ['tabular-nums'] as const };
