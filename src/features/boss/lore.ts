/**
 * ボスの名前と設定（2026-12-26 時点・試作）。出どころ：ボスのキャラ設定 v1 と boss-lore/*。
 * 見た目は絵ができているボスだけ（岩甲竜ガルゴダイン・炎獄獣ケルヴォルグ・ポフォン・嵐竜ヴァルゼフィス）。
 * ごほうびボスの見た目の作り直しとアバターは絵待ちなので入れていない。
 */
export type Lore = { name: string; title?: string; group: string; element?: string; rarity?: string; note?: string; art?: number; weapons?: string[] };

export const GROUPS = ['ハム系', 'ほかのボス', '大物', 'ごほうびボス'] as const;

export const LORE: Lore[] = [
  { name: 'ハムリン', group: 'ハム系', element: '草', rarity: 'ふつう', note: '最初に出会う。ランナーの落とし物を頬袋にくすねる太っちょ。素材「ハムリンの毛玉」で剣が作れる。', weapons: ['剣（最初の武器）'] },
  { name: 'ヒノハム', group: 'ハム系', element: '炎', rarity: 'ふつう', note: '属性ハム。ハムリンの剣を強化するとき枝分かれして武器になる。' },
  { name: 'ミズハム', group: 'ハム系', element: '水', rarity: 'ふつう' },
  { name: 'ライハム', group: 'ハム系', element: '雷', rarity: 'ふつう' },
  { name: 'イシハム', group: 'ハム系', element: '地', rarity: 'ふつう' },
  { name: 'ハムシーフ', group: 'ハム系', element: '闇', rarity: 'ふつう', note: '闇だが例外でふつうのボス。' },
  { name: 'ハムライ', group: 'ハム系', rarity: 'レア', note: '侍。' },
  { name: 'ハムバーサク', group: 'ハム系', rarity: 'レア', note: '狂戦士。' },
  { name: 'ハムタウロス', group: 'ハム系', rarity: 'レア', note: 'ケンタウロス。' },
  { name: 'ハムリンキング', group: 'ハム系', rarity: '超レア', note: '王様。' },
  { name: 'キメハムリン', group: 'ハム系', rarity: '超レア', note: 'キメラ。' },
  { name: 'ドラハムリン', group: 'ハム系', rarity: '超レア', note: 'ドラゴン。' },
  { name: 'ハムリンナイト', group: 'ハム系', rarity: '超レア', note: '騎士が乗る大ハム。' },

  { name: 'ピュンター', group: 'ほかのボス', note: '走り鳥。' },
  { name: 'ドカモグラ', group: 'ほかのボス', note: 'モグラの親方。' },
  { name: 'ヨミアカリ', group: 'ほかのボス', note: '夜のランタンおばけ。' },
  { name: 'ネムリダケ', group: 'ほかのボス', note: 'ねむりキノコ。' },
  { name: 'ガブロッグ', group: 'ほかのボス', note: '給水所のカエル。' },
  { name: 'ユキミミ', group: 'ほかのボス', note: '雪うさぎ。' },
  { name: 'ハリヤマーン', group: 'ほかのボス', note: 'ヤマアラシの槍兵。' },
  { name: 'ドスコッパ', group: 'ほかのボス', note: '河童。装備なし、強化用の鉱石が多めに落ちる。' },
  { name: 'カマイタチ', group: 'ほかのボス' },
  { name: 'イシシルベ', group: 'ほかのボス', note: '石の槍兵。装備なし、魔石・鉱石が少し落ちやすい。' },
  { name: 'ビョウヨミズク', group: 'ほかのボス', note: '時計フクロウ。' },
  { name: 'チャッカラ', group: 'ほかのボス', note: '火打ち石のサラマンダー。' },
  { name: 'ミチマドカリ', group: 'ほかのボス', note: '結晶ヤドカリ。' },

  { name: 'ガルゴダイン', title: '岩甲竜', group: '大物', element: '地', art: 1, note: '崩れた古い城を背負う竜。動くのは一日に数歩だけ。', weapons: ['岩甲槌（ハンマー）', '岩甲シリーズ5部位'] },
  { name: 'ケルヴォルグ', title: '炎獄獣', group: '大物', art: 2, weapons: ['獄炎の斧', '獄炎シリーズ5部位'] },
  { name: 'ポフォン', group: '大物', element: '草', art: 3, note: 'たんぽぽの綿毛のボス。' },
  { name: 'ヴァルゼフィス', title: '嵐竜', group: '大物', art: 4, weapons: ['弓・槍', '5部位'] },
  { name: 'ゴウライ', title: '雷雲鯨', group: '大物', element: '雷＋闇', weapons: ['杖', '5部位'] },
  { name: 'ユラギドン', title: '地揺主', group: '大物', note: '大ナマズ。武器はハンマーだけ。', weapons: ['ハンマー'] },
  { name: 'テンタゴン', title: '天凧竜', group: '大物', note: '武器は槍だけ。', weapons: ['槍'] },

  { name: 'ドウハム → ギンハム → キンハムリン → ゴールデンハムリン', group: 'ごほうびボス', note: '黄金像の4段階。見た目は「ハムリンが像を抱えた形」に作り直し中（絵待ち）。' },
  { name: 'ガラクタハム → オタカラハム → ザイホウハムリン → ヒホウハムリン', group: 'ごほうびボス', note: '宝箱の4段階。こちらも絵待ち。' },
];

export const WEAPON_TYPES = [
  { t: '剣', a: '斬' }, { t: '斧', a: '斬・打' }, { t: 'ハンマー', a: '打' }, { t: '槍', a: '斬・射' }, { t: '弓', a: '射' }, { t: '杖', a: '魔' },
];
