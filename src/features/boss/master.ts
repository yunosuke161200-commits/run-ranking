/**
 * 都内10か所の試し公開版のマスター（サーバーの boss_spots / bosses / boss_items と同じ内容）
 * コースの線は仮（名所の中心から1周の長さの円）。正式な線は地図で引き直す。
 */
import type { Rarity } from './engine';

export type ItemSlot = 'head' | 'tops' | 'hands' | 'pants' | 'shoes' | 'pet';
export const SLOT_LABEL: Record<ItemSlot, string> = { head: '頭', tops: 'トップス', hands: '手袋', pants: 'パンツ', shoes: '靴', pet: 'ペット' };

/** アイテムが効く条件（サーバーの boss_item_condition_met と同じ） */
export type ItemCondition =
  | { kind: 'any' }
  | { kind: 'laps'; laps: number }
  | { kind: 'min_km'; km: number }
  | { kind: 'months'; months: number[] }
  | { kind: 'start_after'; hour: number }
  | { kind: 'start_before'; hour: number };

export type BossMaster = {
  id: string;
  spotName: string;
  name: string;
  blurb: string;
  course: 'loop' | 'oneway';
  lapKm: number; // 周回は1周、片道は区間の長さ
  center: { lat: number; lng: number };
  color: string; // 仮の絵の背景
  intro?: boolean; // 入門向け
  season?: { from: string; to: string; label: string }; // MM-DD
  item: { id: string; name: string; slot: ItemSlot; rarity: Rarity; condition: ItemCondition; conditionLabel: string };
};

export const BOSSES: BossMaster[] = [
  { id: 'kokyo', spotName: '皇居', name: '皇居の大鯉', blurb: 'お濠の底に何百年もいる大きな鯉。', course: 'loop', lapKm: 5, center: { lat: 35.6852, lng: 139.7528 }, color: '#2F7EA6',
    item: { id: 'kokyo_band', name: '錦鯉のハチマキ', slot: 'head', rarity: 'rare', condition: { kind: 'laps', laps: 1 }, conditionLabel: '周回コースを1周以上' } },
  { id: 'komazawa', spotName: '駒沢オリンピック公園', name: '駒沢の塔番', blurb: '広場に立つ塔が目をさました姿。周回を数えるのが得意。', course: 'loop', lapKm: 2.145, center: { lat: 35.6255, lng: 139.6615 }, color: '#3B5998',
    item: { id: 'komazawa_wrist', name: '記念塔のリストバンド', slot: 'hands', rarity: 'rare', condition: { kind: 'laps', laps: 2 }, conditionLabel: '同じコースを2周以上' } },
  { id: 'yoyogi', spotName: '代々木公園', name: '代々木の大もみ', blurb: '代々木の名のもとになった、森で一番古いもみの木。はじめての人にもやさしい入門ボス。', course: 'loop', lapKm: 1.2, center: { lat: 35.6717, lng: 139.6949 }, color: '#5F7F3A', intro: true,
    item: { id: 'yoyogi_cap', name: 'もみの葉キャップ', slot: 'head', rarity: 'rare', condition: { kind: 'any' }, conditionLabel: 'どんなランでも' } },
  { id: 'gaien', spotName: '明治神宮外苑', name: '外苑のいちょう狐', blurb: 'いちょう並木に住む狐。秋の並木が金色になると力が増す。', course: 'loop', lapKm: 1.325, center: { lat: 35.6762, lng: 139.7178 }, color: '#9A7B2F',
    season: { from: '11-20', to: '12-10', label: '秋で強化' },
    item: { id: 'gaien_wind', name: 'いちょうのウインドブレーカー', slot: 'tops', rarity: 'epic', condition: { kind: 'months', months: [11, 12] }, conditionLabel: '11月〜12月に走る' } },
  { id: 'sumida', spotName: '隅田川テラス', name: '隅田川の大うなぎ', blurb: '川を上って下る長いうなぎ。片道コースのボス。', course: 'oneway', lapKm: 9, center: { lat: 35.7106, lng: 139.7966 }, color: '#2D7D6B',
    item: { id: 'sumida_tights', name: '川風のランタイツ', slot: 'pants', rarity: 'rare', condition: { kind: 'min_km', km: 5 }, conditionLabel: '1回で5km以上' } },
  { id: 'odaiba', spotName: 'お台場海浜公園', name: 'お台場の砲台ガニ', blurb: '砲台の跡に住みついた大ガニ。はさみは大砲の形。', course: 'loop', lapKm: 5, center: { lat: 35.6297, lng: 139.7753 }, color: '#C1622F',
    item: { id: 'odaiba_glove', name: '砲台ガニのグローブ', slot: 'hands', rarity: 'rare', condition: { kind: 'start_after', hour: 20 }, conditionLabel: '夜8時以降に走る' } },
  { id: 'kiba', spotName: '木場公園', name: '木場の丸太天狗', blurb: '材木の町に住む天狗。丸太の上でも転ばない、バランスの達人。', course: 'loop', lapKm: 3.5, center: { lat: 35.6739, lng: 139.8071 }, color: '#A2384F',
    item: { id: 'kiba_shoes', name: '丸太シューズ', slot: 'shoes', rarity: 'epic', condition: { kind: 'min_km', km: 8 }, conditionLabel: '1回で8km以上' } },
  { id: 'hikarigaoka', spotName: '光が丘公園', name: '光が丘の大もぐら', blurb: '原っぱの下にトンネルを掘りめぐらせている。', course: 'loop', lapKm: 2.8, center: { lat: 35.7633, lng: 139.6286 }, color: '#5F7F3A',
    item: { id: 'hikari_mole', name: 'ちびもぐら', slot: 'pet', rarity: 'rare', condition: { kind: 'start_before', hour: 7 }, conditionLabel: '朝7時前に走りはじめる' } },
  { id: 'kinuta', spotName: '砧公園', name: '砧の足あと巨人', blurb: '世田谷に足あとの伝説が残る大男。', course: 'loop', lapKm: 1.75, center: { lat: 35.6322, lng: 139.6232 }, color: '#8C5A9E',
    item: { id: 'kinuta_feet', name: '足あと巨人の大足', slot: 'shoes', rarity: 'epic', condition: { kind: 'min_km', km: 10 }, conditionLabel: '1回で10km以上' } },
  { id: 'mizumoto', spotName: '水元公園', name: '水元のしょうぶ蛙', blurb: '花しょうぶの池のぬし。6月は満開になって強くなる。', course: 'loop', lapKm: 7.8, center: { lat: 35.7867, lng: 139.8667 }, color: '#2F7EA6',
    season: { from: '06-01', to: '06-30', label: '6月は強化' },
    item: { id: 'mizumoto_frog', name: 'ちびがえる', slot: 'pet', rarity: 'rare', condition: { kind: 'any' }, conditionLabel: 'どんなランでも' } },
];

export const bossById = (id: string) => BOSSES.find((b) => b.id === id);

/** 季節で強くなっている期間か（日本時間の日付 MM-DD で判定） */
export function inSeason(b: BossMaster, mmdd: string): boolean {
  if (!b.season) return false;
  const { from, to } = b.season;
  return from <= to ? mmdd >= from && mmdd <= to : mmdd >= from || mmdd <= to;
}

/** 2点間の距離（m） */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
