import { supabase } from '@/lib/supabase';

export type Overview = {
  league: { id: string; name: string; area: string | null; description: string | null; invite_code: string; member_count: number; my_role: 'owner' | 'admin' | 'member' };
  goal: null | { title: string; metric: 'distance' | 'elevation' | 'count'; target: number; ends_on: string; reward_points: number; contributions: { name: string; is_me: boolean; avatar_color: number; value: number }[] };
  battle: null | { name: string; metric: 'sum' | 'avg'; ends_on: string; win_points: number; teams: { name: string; color: string; mine: boolean; members: number; total_km: number }[] };
  segments: { id: string; name: string; distance_m: number; king: { name: string; time: number } | null; mine: { time: number; rank: number } | null }[];
  checkpoint: null | { name: string; bonus_points: number; visitors: number; visited: boolean };
  members: { id: string; name: string; avatar_color: number; avatar_url: string | null }[];
};

const sample: Overview = {
  league: { id: 'sample', name: '多摩川ランナーズ', area: '二子玉川〜丸子橋', description: '土曜朝7時に二子玉川で練習会。平日は各自で走って、このランキングで競っています。', invite_code: 'tama2026', member_count: 9, my_role: 'admin' },
  goal: {
    title: '12月の共通目標', metric: 'distance', target: 1000, ends_on: '2026-12-31', reward_points: 200,
    contributions: [
      { name: 'みさき', is_me: false, avatar_color: 1, value: 190.2 }, { name: 'たけし', is_me: false, avatar_color: 0, value: 182.4 },
      { name: 'ゆう', is_me: true, avatar_color: 7, value: 171.0 }, { name: 'ケンタ', is_me: false, avatar_color: 2, value: 150.5 },
      { name: 'さとみ', is_me: false, avatar_color: 3, value: 48.0 },
    ],
  },
  battle: {
    name: '冬のチーム対抗戦', metric: 'avg', ends_on: '2026-12-21', win_points: 150,
    teams: [
      { name: 'チーム堤防', color: '#1F7FC4', mine: true, members: 5, total_km: 441.6 },
      { name: 'チーム坂道', color: '#D9661F', mine: false, members: 4, total_km: 369.6 },
    ],
  },
  segments: [
    { id: 's1', name: '多摩川堤防 2km', distance_m: 2000, king: { name: 'みさき', time: 505 }, mine: { time: 511, rank: 2 } },
    { id: 's2', name: '二子玉の坂 0.6km', distance_m: 600, king: { name: 'りょう', time: 161 }, mine: { time: 182, rank: 5 } },
    { id: 's3', name: '丸子橋往復 5km', distance_m: 5000, king: { name: 'たけし', time: 1318 }, mine: { time: 1360, rank: 3 } },
  ],
  checkpoint: { name: '丸子橋', bonus_points: 50, visitors: 6, visited: true },
  members: ['たけし', 'ゆう', 'みさき', 'ケンタ', 'さとみ', 'りょう', 'あや', 'こうじ', 'なお'].map((n, i) => ({ id: `u${i}`, name: n, avatar_color: i % 8, avatar_url: null })),
};

export async function loadMyLeagues(): Promise<{ id: string; name: string }[]> {
  if (!supabase) return [{ id: 'sample', name: '多摩川ランナーズ' }];
  const { data, error } = await supabase.from('leagues').select('id, name').order('created_at');
  if (error) throw error;
  return data ?? [];
}

export async function loadOverview(id: string): Promise<Overview> {
  if (!supabase) return sample;
  const { data, error } = await supabase.rpc('league_overview', { lg: id });
  if (error) throw error;
  return data as Overview;
}

export async function createLeague(name: string, area: string) {
  if (!supabase) throw new Error('not_configured');
  const { data: u } = await supabase.auth.getUser();
  const { data, error } = await supabase.from('leagues').insert({ name, area: area || null, created_by: u.user!.id }).select('id').single();
  if (error) throw error;
  return data.id as string;
}

export async function previewLeague(code: string) {
  if (!supabase) return { id: 'sample', name: '多摩川ランナーズ', area: '二子玉川〜丸子橋', member_count: 9 };
  const { data, error } = await supabase.rpc('preview_league', { code });
  if (error) throw error;
  return (data as { id: string; name: string; area: string | null; member_count: number }[])[0] ?? null;
}

export async function joinLeague(code: string) {
  if (!supabase) return 'sample';
  const { data, error } = await supabase.rpc('join_league', { code });
  if (error) throw error;
  return data as string;
}

export const fmtSegTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
