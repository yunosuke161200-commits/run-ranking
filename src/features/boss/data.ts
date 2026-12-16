import { LEAGUE_NAME } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

import { type Mode, type Rarity, type Strength } from './engine';
import { BOSSES, bossById, inSeason } from './master';

export type BossStats = { konjou: number; stamina: number; kire: number };

export type BossHome = {
  level: number;
  stats: BossStats & { run_days: number; km: number; fast_days: number };
  small_boss: { target_km: number; done_km: number; run_days: number; first_week: boolean };
  map_pieces: number;
  weakness_boss: string | null;
  challenges_today: number;
  daily_limit: number;
  active: Challenge | null;
  leagues: { id: string; name: string }[];
};

export type BossListItem = {
  id: string; spot_name: string; name: string; course_kind: 'loop' | 'oneway'; lap_m: number;
  lat: number; lng: number; intro: boolean; in_season: boolean;
  defeats: number; solo_medal: boolean; item_stars: number | null; team_defeated: boolean; team_damage: number;
};

export type RaidStatus = {
  league_id: string; league_name: string; damage: number; defeated: boolean; participants: number; hp: number; team_started: boolean;
};

export type BossDetail = {
  id: string; spot_name: string; name: string; blurb: string; course_kind: 'loop' | 'oneway'; lap_m: number; intro: boolean;
  in_season: boolean;
  solo_hp: Record<Strength, number>;
  level: number; stats: BossStats;
  item: { id: string; name: string; slot: string; rarity: Rarity };
  my_item: { stars: number; shards: number } | null;
  defeats: number; solo_medal: boolean; solo_medal_holders: number; weakness: boolean;
  challenges_today: number; daily_limit: number;
  raids: RaidStatus[];
};

export type Challenge = {
  id: string; boss_id: string; mode: Mode; strength: Strength | null; league_id: string | null;
  started_at: string; expires_at: string;
  status: 'active' | 'defeated' | 'failed' | 'done' | 'expired' | 'cancelled';
  hp: number | null; distance_m: number | null; on_course_m: number | null; damage: number | null;
  breakdown: { base: number; level_and_stats: number; gear: number; on_course: number; multiplier: number; total: number } | null;
  reward: { item_id: string; stars: number; shard: boolean; owned_stars: number; medal?: boolean } | null;
  boss_name?: string; spot_name?: string; item_name?: string; item_rarity?: Rarity;
  raid?: { damage: number; defeated_at: string | null } | null;
};

const todayMmdd = () => {
  const j = new Date(Date.now() + 9 * 3600_000);
  return `${String(j.getUTCMonth() + 1).padStart(2, '0')}-${String(j.getUTCDate()).padStart(2, '0')}`;
};

// ---------- 見本データ（Supabase未設定のとき） ----------
const sampleStats = { konjou: 0.75, stamina: 0.52, kire: 0.38, run_days: 12, km: 52, fast_days: 3 };
const sampleHome: BossHome = {
  level: 14, stats: sampleStats,
  small_boss: { target_km: 10, done_km: 4, run_days: 2, first_week: false },
  map_pieces: 3, weakness_boss: null, challenges_today: 0, daily_limit: 1, active: null,
  leagues: [{ id: 'demo', name: LEAGUE_NAME }],
};
const sampleList = (): BossListItem[] =>
  BOSSES.map((b, i) => ({
    id: b.id, spot_name: b.spotName, name: b.name, course_kind: b.course, lap_m: Math.round(b.lapKm * 1000),
    lat: b.center.lat, lng: b.center.lng, intro: !!b.intro, in_season: inSeason(b, todayMmdd()),
    defeats: b.id === 'kokyo' ? 4 : b.id === 'yoyogi' ? 1 : 0, solo_medal: b.id === 'kokyo',
    item_stars: b.id === 'kokyo' ? 2 : b.id === 'yoyogi' ? 1 : null,
    team_defeated: i < 2, team_damage: i < 2 ? 320 : 0,
  }));

function sampleDetail(id: string): BossDetail {
  const b = bossById(id) ?? BOSSES[0];
  const m = inSeason(b, todayMmdd()) ? 1.2 : 1;
  return {
    id: b.id, spot_name: b.spotName, name: b.name, blurb: b.blurb, course_kind: b.course, lap_m: Math.round(b.lapKm * 1000),
    intro: !!b.intro, in_season: m > 1,
    solo_hp: { yururi: Math.round(30 * m), futsuu: Math.round(80 * m), honki: Math.round(150 * m) },
    level: 14, stats: sampleStats,
    item: { id: b.item.id, name: b.item.name, slot: b.item.slot, rarity: b.item.rarity },
    my_item: b.id === 'kokyo' ? { stars: 2, shards: 1 } : null,
    defeats: b.id === 'kokyo' ? 4 : 0, solo_medal: false, solo_medal_holders: 37, weakness: false,
    challenges_today: [...demoChallenges.values()].filter((c) => c.status !== 'cancelled').length, daily_limit: 1,
    raids: [{ league_id: 'demo', league_name: LEAGUE_NAME, damage: 120, defeated: false, participants: 4, hp: 321, team_started: true }],
  };
}

// ---------- 読み込み ----------
export async function loadBossHub(): Promise<{ home: BossHome; list: BossListItem[] }> {
  if (!supabase) {
    // 見本：この端末で始めた挑戦を、今日の回数と挑戦中に反映する
    const mine = [...demoChallenges.values()].filter((c) => c.status !== 'cancelled');
    const active = mine.find((c) => c.status === 'active') ?? null;
    return { home: { ...structuredClone(sampleHome), challenges_today: mine.length, active }, list: sampleList() };
  }
  await supabase.rpc('resolve_my_boss_challenges');
  const [h, l] = await Promise.all([supabase.rpc('boss_home'), supabase.rpc('boss_list')]);
  if (h.error) throw h.error;
  if (l.error) throw l.error;
  return { home: h.data as BossHome, list: l.data as BossListItem[] };
}

export async function loadBossDetail(id: string): Promise<BossDetail> {
  if (!supabase) return sampleDetail(id);
  const { data, error } = await supabase.rpc('boss_detail', { p_boss: id });
  if (error) throw error;
  return data as BossDetail;
}

export async function loadChallenge(id: string): Promise<Challenge> {
  if (!supabase) return demoChallenges.get(id) ?? Promise.reject(new Error('not_found'));
  const { data, error } = await supabase.rpc('boss_challenge', { p_id: id });
  if (error) throw error;
  if (!data) throw new Error('not_found');
  return data as Challenge;
}

// ---------- 操作 ----------
const demoChallenges = new Map<string, Challenge>();

export async function startChallenge(input: {
  bossId: string; mode: Mode; strength: Strength | null; leagueId: string | null; lat: number | null; lng: number | null;
}): Promise<Challenge> {
  if (!supabase) {
    const b = bossById(input.bossId) ?? BOSSES[0];
    const c: Challenge = {
      id: `demo-${Date.now()}`, boss_id: b.id, mode: input.mode, strength: input.strength, league_id: input.leagueId,
      started_at: new Date().toISOString(), expires_at: new Date(Date.now() + 6 * 3600_000).toISOString(),
      status: 'active', hp: input.strength ? { yururi: 30, futsuu: 80, honki: 150 }[input.strength] : null,
      distance_m: null, on_course_m: null, damage: null, breakdown: null, reward: null,
      boss_name: b.name, spot_name: b.spotName, item_name: b.item.name, item_rarity: b.item.rarity,
    };
    demoChallenges.set(c.id, c);
    return c;
  }
  const { data, error } = await supabase.rpc('start_boss_challenge', {
    p_boss: input.bossId, p_mode: input.mode, p_strength: input.strength,
    p_lat: input.lat, p_lng: input.lng, p_league: input.leagueId,
  });
  if (error) throw error;
  return data as Challenge;
}

export async function cancelChallenge(id: string) {
  if (!supabase) {
    demoChallenges.delete(id);
    return;
  }
  const { error } = await supabase.rpc('cancel_boss_challenge', { p_id: id });
  if (error) throw error;
}

/** 取り込んだ記録を挑戦に結びつける（取り込みのあとに呼ぶ） */
export async function resolveChallenges() {
  if (!supabase) return;
  const { error } = await supabase.rpc('resolve_my_boss_challenges');
  if (error) throw error;
}

export async function spendMapPieces(bossId: string) {
  if (!supabase) return;
  const { error } = await supabase.rpc('use_map_pieces', { p_boss: bossId });
  if (error) throw error;
}

export async function upgradeItem(itemId: string) {
  if (!supabase) return;
  const { error } = await supabase.rpc('upgrade_boss_item', { p_item: itemId });
  if (error) throw error;
}

/** サーバーのエラーを画面の文に */
export function challengeErrorText(e: unknown): string {
  const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (msg.includes('too_far_from_start')) return 'スタート地点から300m以内で始めてください。';
  if (msg.includes('too_far')) return 'コースの近く（2km以内）で始めてください。';
  if (msg.includes('daily_limit')) return '今日の挑戦はもう使いました。明日また挑めます。';
  if (msg.includes('already_active')) return 'ほかの挑戦が続いています。先に終えるか、やめてください。';
  if (msg.includes('no_team_challenge')) return '近所から参加できるのは、仲間が現地で挑戦している週だけです。';
  if (msg.includes('not_league_member')) return 'チームに入ると、チームで挑めます。';
  if (msg.includes('location_required')) return '場所の確認を許可してください。';
  return '始められませんでした。時間をおいてもう一度お試しください。';
}
