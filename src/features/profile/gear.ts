import { STAR_BONUS, type Rarity } from '@/features/boss/engine';
import { BOSSES, type ItemCondition, type ItemSlot } from '@/features/boss/master';
import { supabase } from '@/lib/supabase';

export type GearSlot = Exclude<ItemSlot, 'pet'>;
export type GearItem = {
  id: string; name: string; slot: GearSlot; rarity: Rarity; cond: ItemCondition;
  bossId: string; bossName: string; owned: boolean; stars: number | null; shards: number | null;
  /** 効き目（0.04 = +4%）。持っていなければ null */
  bonus: number | null;
};
export type Gear = { spareShards: number; equipped: Partial<Record<GearSlot, string>>; items: GearItem[] };

/** 効く条件の説明（boss master の conditionLabel と同じ） */
export function condLabel(c: ItemCondition) {
  switch (c.kind) {
    case 'any': return 'どんなランでも';
    case 'laps': return c.laps === 1 ? '周回コースを1周以上' : `同じコースを${c.laps}周以上`;
    case 'min_km': return `1回で${c.km}km以上`;
    case 'months': return `${c.months[0]}月〜${c.months[c.months.length - 1]}月に走る`;
    case 'start_after': return `夜${c.hour > 12 ? c.hour - 12 : c.hour}時以降に走る`;
    case 'start_before': return `朝${c.hour}時前に走りはじめる`;
  }
}

/** 部位で付けている装備（選んでいなければ「おまかせ」＝持っている中で一番効くもの） */
export function wornItem(g: Gear, slot: GearSlot): { item: GearItem | null; auto: boolean } {
  const id = g.equipped[slot];
  if (id) return { item: g.items.find((x) => x.id === id) ?? null, auto: false };
  const best = g.items.filter((x) => x.slot === slot && x.owned).sort((a, b) => (b.bonus ?? 0) - (a.bonus ?? 0))[0];
  return { item: best ?? null, auto: true };
}

/* ---------- 見本 ---------- */
const sampleOwned: Record<string, number> = { kokyo_band: 3, yoyogi_cap: 2, gaien_wind: 2, kiba_shoes: 1 };
let sampleEquipped: Partial<Record<GearSlot, string>> = {};
function sampleGear(): Gear {
  return {
    spareShards: 4,
    equipped: { ...sampleEquipped },
    items: BOSSES.filter((b) => b.item.slot !== 'pet').map((b) => {
      const st = sampleOwned[b.item.id] ?? null;
      return {
        id: b.item.id, name: b.item.name, slot: b.item.slot as GearSlot, rarity: b.item.rarity, cond: b.item.condition,
        bossId: b.id, bossName: b.name, owned: st != null, stars: st, shards: st != null ? 2 : null,
        bonus: st != null ? STAR_BONUS[b.item.rarity][st - 1] : null,
      };
    }),
  };
}

type RpcItem = { id: string; name: string; slot: GearSlot; rarity: Rarity; cond: ItemCondition; boss_id: string; boss_name: string; owned: boolean; stars: number | null; shards: number | null; bonus: number | string | null };

export async function loadGear(): Promise<Gear> {
  if (!supabase) return sampleGear();
  const { data, error } = await supabase.rpc('my_gear');
  if (error) throw error;
  const d = data as { spare_shards: number; equipped: Gear['equipped']; items: RpcItem[] };
  return {
    spareShards: d.spare_shards ?? 0,
    equipped: d.equipped ?? {},
    items: d.items.map((x) => ({
      id: x.id, name: x.name, slot: x.slot, rarity: x.rarity, cond: x.cond, bossId: x.boss_id, bossName: x.boss_name,
      owned: x.owned, stars: x.stars, shards: x.shards, bonus: x.bonus == null ? null : Number(x.bonus),
    })),
  };
}

/** item を null にすると「おまかせ」 */
export async function equipGear(slot: GearSlot, item: string | null) {
  if (!supabase) {
    sampleEquipped = { ...sampleEquipped };
    if (item) sampleEquipped[slot] = item;
    else delete sampleEquipped[slot];
    return;
  }
  const { error } = await supabase.rpc('equip_gear', { p_slot: slot, p_item: item });
  if (error) throw error;
}

/* ---------- 二つ名 ---------- */
export type TitleWord = { id: string; part: 'pre' | 'post'; word: string; hint: string; unlocked: boolean };
export type TitleWords = { pre: string | null; post: string | null; words: TitleWord[] };
/** いま付けている二つ名（なければ null） */
export const titleText = (t: TitleWords) => (t.pre && t.post ? (t.words.find((w) => w.id === t.pre)?.word ?? '') + (t.words.find((w) => w.id === t.post)?.word ?? '') : null);

let sampleTitle: { pre: string | null; post: string | null } = { pre: 'p_hayate', post: 's_bosskari' };
type Raw = [string, string, string, boolean];
const mk = (part: TitleWord['part'], rows: Raw[]): TitleWord[] => rows.map(([id, word, hint, unlocked]) => ({ id, part, word, hint, unlocked }));
const SAMPLE_WORDS: TitleWord[] = [
  ...mk('pre', [
    ['p_hajimari', 'はじまりの', 'はじめから持っている', true], ['p_mainichi', '毎日の', '10回走る', true], ['p_asayake', '朝焼けの', '朝7時前に5回走りはじめる', true],
    ['p_yoru', '真夜中の', '夜9時以降に5回走りはじめる', false], ['p_hayate', '疾風の', 'Lv.10になる', true], ['p_tetsu', '鉄脚の', '合計300km走る', true],
    ['p_mugen', '無限の', '合計1,000km走る', false], ['p_nakama', '仲間思いの', 'チームに入る', true], ['p_ikari', '怒涛の', 'ボスを10回倒す', false], ['p_densetsu', '伝説の', 'Lv.30になる', false],
  ]),
  ...mk('post', [
    ['s_runner', 'ランナー', 'はじめから持っている', true], ['s_hashiriya', '走り屋', '30回走る', true], ['s_tabibito', '旅人', '合計100km走る', true],
    ['s_bosskari', 'ボス狩り', 'ボスを1回倒す', true], ['s_hunter', '討伐者', 'ソロの本気でボスを倒す', false], ['s_yusha', '勇者', 'ボスを30回倒す', false],
    ['s_ou', '王', 'Lv.20になる', false], ['s_nakama', '相棒', 'チームに入る', true],
  ]),
];

export async function loadTitleWords(): Promise<TitleWords> {
  if (!supabase) return { ...sampleTitle, words: SAMPLE_WORDS };
  const { data, error } = await supabase.rpc('my_title_words');
  if (error) throw error;
  return data as TitleWords;
}

/** 二つ名を付ける（両方 null で外す）。付けた二つ名を返す */
export async function setTitle(pre: string | null, post: string | null): Promise<string | null> {
  if (!supabase) {
    sampleTitle = { pre, post };
    const w = (id: string | null) => SAMPLE_WORDS.find((x) => x.id === id)?.word ?? '';
    return pre && post ? w(pre) + w(post) : null;
  }
  const { data, error } = await supabase.rpc('set_title', { p_pre: pre, p_post: post });
  if (error) throw error;
  return data as string | null;
}
