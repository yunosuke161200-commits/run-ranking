/**
 * 城レイドの見本データ（試作）。決まったこと（2026-12-26）：
 * - 部屋なし。その日（18時リセット）にその城のコースを走った全員のダメージで城の主を削る
 * - ゲージは1本＋目盛り。30%が最低報酬、50%は城門突破、そのあと10%ごとに宝箱、100%だけが「討伐」
 * - 報酬は削った量で差をつけず、その日1km以上走った全員に同じ。目盛りに届いた時点ですぐ受け取れる
 * - 弱点は照準マークで示す（攻撃タイプと属性）。マルチ（友だちと）は廃止
 */
export type Mark = { pct: number; label: string; rewards: string[] };

export const CASTLE = {
  id: 'futako',
  name: '二子玉川の城',
  boss: '石垣の主',
  stars: 4,
  /** 弱点：攻撃タイプ（打が効く、斬・射は効きにくい）と属性（草） */
  weakAttack: { good: '打', bad: ['斬', '射'], normal: ['魔'] },
  weakElement: '草',
  runnersToday: 128,
  damage: 6840,
  hp: 12000,
  resetAt: '18:00',
  marks: [
    { pct: 30, label: '30%', rewards: ['城ポイント 30'] },
    { pct: 50, label: '城門突破', rewards: ['城ポイント +30', '60コイン'] },
    { pct: 60, label: '60%', rewards: ['城ポイント +12'] },
    { pct: 70, label: '70%', rewards: ['城ポイント +12'] },
    { pct: 80, label: '80%', rewards: ['城ポイント +12'] },
    { pct: 90, label: '90%', rewards: ['城ポイント +12'] },
    { pct: 100, label: '討伐', rewards: ['城ポイント +12', '城の素材'] },
  ] as Mark[],
  teams: [
    { name: '二子玉ランナーズ', value: 41200, me: false },
    { name: '多摩川あさラン部', value: 33960, me: false },
    { name: 'はしる会社員の会', value: 21480, me: true },
    { name: 'よるはしりーず', value: 18020, me: false },
    { name: 'せたがやRC', value: 9310, me: false },
  ],
};

export const ELEMENT_COLOR: Record<string, string> = { 水: '#3E78B8', 炎: '#C2492F', 草: '#5E9A3E', 地: '#9A7440', 雷: '#C9A22A' };
