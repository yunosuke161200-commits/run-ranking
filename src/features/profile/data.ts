import { supabase } from '@/lib/supabase';

export type ProfilePage = {
  id: string; name: string; avatar_url: string | null; avatar_color: number; is_private: boolean; level: number; is_me: boolean;
  title: string | null; frame: string | null; name_color: string | null;
  followers: number; following: number; leagues: number;
  follow_status: 'pending' | 'accepted' | null; can_view: boolean;
  year: { km: number; count: number; elev: number } | null;
  hall: { rank: number; period: 'week' | 'month' | 'year'; period_start: string; metric: 'distance' | 'elevation' | 'count'; place: string }[] | null;
  recent: { id: string; started_at: string; distance_m: number; duration_s: number; status: string }[] | null;
  points: number | null; home_mask_m: number | null; equipped_frame: string | null;
};
export type Frame = { id: string; code: string; name: string; price: number; owned: boolean };

export const FRAME_STYLE: Record<string, { color: string; label: string }> = {
  f_simple: { color: '#0B7F73', label: 'ティール' },
  f_double: { color: '#09665D', label: 'ダブル' },
  f_laurel: { color: '#FFC83D', label: 'ゴールド' },
};

const iso = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();
const sampleMe: ProfilePage = {
  id: 'me', name: 'ゆう', avatar_url: null, avatar_color: 7, is_private: false, level: 14, is_me: true,
  title: '30日連続', frame: 'f_simple', name_color: '#0B7F73', followers: 24, following: 31, leagues: 2,
  follow_status: null, can_view: true, year: { km: 1890, count: 240, elev: 17010 },
  hall: [
    { rank: 1, period: 'month', period_start: '2026-11-01', metric: 'distance', place: '多摩川ランナーズ' },
    { rank: 1, period: 'week', period_start: '2026-12-01', metric: 'distance', place: '多摩川ランナーズ' },
    { rank: 2, period: 'month', period_start: '2026-10-01', metric: 'distance', place: 'フォロー中' },
  ],
  recent: [
    { id: 'a1', started_at: iso(0), distance_m: 10200, duration_s: 3300, status: 'accepted' },
    { id: 'a2', started_at: iso(1), distance_m: 5100, duration_s: 1800, status: 'accepted' },
  ],
  points: 860, home_mask_m: 500, equipped_frame: 'sample-f_simple',
};

export async function loadProfile(userId: string | null): Promise<ProfilePage> {
  if (!supabase) {
    if (!userId || userId === 'me') return sampleMe;
    return { ...sampleMe, id: userId, is_me: false, name: 'みさき', avatar_color: 1, level: 18, title: '多摩川堤防の区間王', frame: null, name_color: '#6A4FD0', followers: 58, following: 40, leagues: 1, points: null, home_mask_m: null };
  }
  let uid = userId;
  if (!uid) uid = (await supabase.auth.getUser()).data.user!.id;
  const { data, error } = await supabase.rpc('profile_page', { uid });
  if (error) throw error;
  return data as ProfilePage;
}

export async function loadFrames(): Promise<Frame[]> {
  const all = Object.entries(FRAME_STYLE).map(([code], i) => ({ id: `sample-${code}`, code, name: FRAME_STYLE[code].label, price: [300, 700, 1500][i], owned: i === 0 }));
  if (!supabase) return all;
  const uid = (await supabase.auth.getUser()).data.user!.id;
  const [c, uc] = await Promise.all([
    supabase.from('cosmetics').select('id, code, name, price_points').eq('kind', 'frame').order('price_points'),
    supabase.from('user_cosmetics').select('cosmetic_id').eq('user_id', uid),
  ]);
  const owned = new Set((uc.data ?? []).map((x) => x.cosmetic_id));
  return (c.data ?? []).map((x) => ({ id: x.id, code: x.code, name: FRAME_STYLE[x.code]?.label ?? x.name, price: x.price_points, owned: owned.has(x.id) }));
}

export async function updateMyProfile(patch: Partial<{ is_private: boolean; home_mask_m: number; equipped_frame: string | null; nickname: string; avatar_color: number; onboarded: boolean }>) {
  if (!supabase) return;
  const uid = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('profiles').update(patch).eq('id', uid);
  if (error) throw error;
}

export async function buyCosmetic(id: string) {
  if (!supabase) return;
  const { error } = await supabase.rpc('buy_cosmetic', { cid: id });
  if (error) throw error;
}

export async function follow(userId: string) {
  if (!supabase) return 'accepted' as const;
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { data, error } = await supabase.from('follows').insert({ follower_id: me, followee_id: userId }).select('status').single();
  if (error) throw error;
  return data.status as 'pending' | 'accepted';
}

export async function unfollow(userId: string) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('follows').delete().eq('follower_id', me).eq('followee_id', userId);
  if (error) throw error;
}

const METRIC: Record<string, string> = { distance: '距離', elevation: '獲得標高', count: '回数' };
/** 殿堂入りの説明。例「11月の月間距離」「12/1〜12/7 の週間距離」 */
export function hallLabel(h: NonNullable<ProfilePage['hall']>[number]) {
  const d = new Date(`${h.period_start}T00:00:00Z`);
  if (h.period === 'year') return `${d.getUTCFullYear()}年の年間${METRIC[h.metric]}`;
  if (h.period === 'month') return `${d.getUTCMonth() + 1}月の月間${METRIC[h.metric]}`;
  const e = new Date(d.getTime() + 6 * 86400_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}〜${e.getUTCMonth() + 1}/${e.getUTCDate()} の週間${METRIC[h.metric]}`;
}

// ---- ブロック ----
export type Blocked = { id: string; name: string; avatar_color: number; avatar_url: string | null };
let sampleBlocked: Blocked[] = [];

export async function blockUser(userId: string) {
  if (!supabase) {
    sampleBlocked = [...sampleBlocked.filter((b) => b.id !== userId), { id: userId, name: 'みさき', avatar_color: 1, avatar_url: null }];
    return;
  }
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('blocks').insert({ blocker_id: me, blocked_id: userId });
  if (error && error.code !== '23505') throw error;
}

export async function unblockUser(userId: string) {
  if (!supabase) {
    sampleBlocked = sampleBlocked.filter((b) => b.id !== userId);
    return;
  }
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', userId);
  if (error) throw error;
}

export async function loadBlocked(): Promise<Blocked[]> {
  if (!supabase) return sampleBlocked.map((b) => ({ ...b }));
  const { data, error } = await supabase
    .from('blocks')
    .select('blocked:profiles!blocks_blocked_id_fkey(id, nickname, avatar_color, avatar_url)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  type R = { blocked: { id: string; nickname: string; avatar_color: number; avatar_url: string | null } | null };
  return ((data as unknown as R[]) ?? []).filter((r) => r.blocked).map((r) => ({ id: r.blocked!.id, name: r.blocked!.nickname, avatar_color: r.blocked!.avatar_color, avatar_url: r.blocked!.avatar_url }));
}

export async function reportUser(userId: string, reason: string) {
  if (!supabase) return;
  const me = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('reports').insert({ reporter_id: me, target_type: 'profile', target_id: userId, reason });
  if (error && error.code !== '23505') throw error;
}
