/**
 * デザインの部品（ui-gui.md「案04 細いふち線」、動作モック）
 * 白・グレー・黒だけ。影なしの白い面に 1.5pt のグレーの線。「走る」だけ黒の正円。
 * 色が付くのはメダル（金銀銅）、昇格・降格、警告の赤だけ。
 */
export const Colors = {
  // 強調（黒）。以前のティールの差し色の代わり。上の文字は白
  brand: '#1E1E1E',
  brandDark: '#333333',
  brandTint: '#EDEDED',
  background: '#F5F5F5',
  card: '#FFFFFF',
  cardBorder: '#C9C9C9',
  track: '#EDEDED',
  line: '#C9C9C9',
  rule: '#E3E3E3',
  text: '#1E1E1E',
  textSub: '#767676',
  textMuted: '#767676',
  textFaint: '#9A9A9A',
  onBrand: '#FFFFFF',
  // 目立たせる面（自分の行など）。黒の地に白の文字
  hero: '#1E1E1E',
  onHero: '#FFFFFF',
  // 自分の場所・選択中の印（青）
  me: '#2F7EF6',
  // ウィンドウ（少し透けて地図が見える）と、ステータス画面の明るいグレー
  window: 'rgba(255,255,255,0.86)',
  scrim: 'rgba(0,0,0,0.12)',
  statusBg: '#E8E8E8',
  pressed: '#F0F0F0',
  // 順位を伝える色
  gold: '#F2C14E',
  silver: '#B3B3B3',
  bronze: '#D9925B',
  goldText: '#9A7414',
  silverText: '#767676',
  bronzeText: '#A3602B',
  up: '#2E9E62',
  down: '#E04B3F',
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
export const Radius = { card: 20, button: 999, pill: 999 } as const;

/** ふち線の太さ */
export const Line = 1.5;
export const FontSize = { hero: 34, h1: 28, h2: 20, h3: 17, body: 15, small: 13, tiny: 11 } as const;

/** 押せる部分の最小サイズ（Apple 44pt / Android 48dp） */
export const MinTouch = 48;

/** 数字は欧文の書体（Figtree）で。日本語はシステムの書体（ヒラギノ）のまま */
export const Fonts = { num: 'Figtree_700Bold', numMedium: 'Figtree_600SemiBold', head: 'RocknRollOne_400Regular' } as const;
/** 見出し・ボス名・演出の文字は RocknRoll One（1種類の太さしかないので fontWeight は付けない） */
export const headFont = { fontFamily: Fonts.head, fontWeight: 'normal' as const };
export const tabular = { fontVariant: ['tabular-nums'] as const, fontFamily: Fonts.num };
