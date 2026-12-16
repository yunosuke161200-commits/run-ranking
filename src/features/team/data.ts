import { battleSplit, LEAGUE_ID, LEAGUE_NAME, leagueIds, ME, person, rangeOf, totals } from '@/lib/demo-world';
import { supabase } from '@/lib/supabase';

export type Overview = {
  league: { id: string; name: string; area: string | null; description: string | null; invite_code: string; member_count: number; my_role: 'owner' | 'admin' | 'member' };
  goal: null | { title: string; metric: 'distance' | 'elevation' | 'count'; target: number; ends_on: string; reward_points: number; contributions: { name: string; is_me: boolean; avatar_color: number; value: number }[] };
  battle: null | { name: string; metric: 'sum' | 'avg'; ends_on: string; win_points: number; teams: { name: string; color: string; mine: boolean; members: number; total_km: number }[] };
  segments: { id: string; name: string; distance_m: number; king: { name: string; time: number } | null; mine: { time: number; rank: number } | null }[];
  checkpoint: null | { name: string; bonus_points: number; visitors: number; visited: boolean };
  members: { id: string; name: string; avatar_color: number; avatar_url: string | null }[];
};

/** 見本：チームの数字も、ランキングと同じ記録の一覧から計算する */
function sampleOverview(): Overview {
  const ids = leagueIds();
  const m = rangeOf('month');
  const km = (id: string) => Math.round(totals(id, m.from, m.to).distanceM / 100) / 10;
  const contributions = ids
    .map((id) => ({ name: person(id)!.name, is_me: id === ME, avatar_color: person(id)!.color, value: km(id) }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);
  // 目標はみんなのふだんの月間距離の合計くらい（少し背伸び）
  const dim = Number(m.to.slice(8));
  const target = Math.round((ids.reduce((a, id) => a + person(id)!.weeklyKm, 0) * dim) / 7 / 50) * 50;
  const [a, b] = battleSplit();
  const sum = (l: string[]) => Math.round(l.reduce((x, id) => x + km(id), 0) * 10) / 10;
  return {
    league: { id: LEAGUE_ID, name: LEAGUE_NAME, area: '二子玉川〜丸子橋', description: '土曜朝7時に二子玉川で練習会。平日は各自で走って、このランキングで競っています。', invite_code: 'tama2026', member_count: ids.length, my_role: 'admin' },
    goal: { title: `${Number(m.from.slice(5, 7))}月の共通目標`, metric: 'distance', target, ends_on: m.to, reward_points: 200, contributions },
    battle: {
      name: '冬のチーム対抗戦', metric: 'avg', ends_on: rangeOf('week').to, win_points: 150,
      teams: [
        { name: 'チーム堤防', color: '#1F7FC4', mine: a.includes(ME), members: a.length, total_km: sum(a) },
        { name: 'チーム坂道', color: '#D9661F', mine: b.includes(ME), members: b.length, total_km: sum(b) },
      ],
    },
    segments: [
      { id: 's1', name: '多摩川堤防 2km', distance_m: 2000, king: { name: 'みさき', time: 505 }, mine: { time: 511, rank: 2 } },
      { id: 's2', name: '二子玉の坂 0.6km', distance_m: 600, king: { name: 'りょう', time: 161 }, mine: { time: 182, rank: 5 } },
      { id: 's3', name: '丸子橋往復 5km', distance_m: 5000, king: { name: 'たけし', time: 1318 }, mine: { time: 1360, rank: 3 } },
    ],
    checkpoint: { name: '丸子橋', bonus_points: 50, visitors: 6, visited: true },
    members: ids.map((id) => ({ id, name: person(id)!.name, avatar_color: person(id)!.color, avatar_url: null })),
  };
}

export async function loadMyLeagues(): Promise<{ id: string; name: string }[]> {
  if (!supabase) return [{ id: 'sample', name: '多摩川ランナーズ' }];
  const { data, error } = await supabase.from('leagues').select('id, name').order('created_at');
  if (error) throw error;
  return data ?? [];
}

export async function loadOverview(id: string): Promise<Overview> {
  if (!supabase) return sampleOverview();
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
