import { supabase } from '@/lib/supabase';

export type Join = { id: string; name: string; avatar_color: number; avatar_url: string | null; league_id: string; league: string; joined_at: string; welcomed: boolean; welcomes: number };

let sample: Join[] = [
  { id: 'u9', name: 'なお', avatar_color: 2, avatar_url: null, league_id: 'sample', league: '多摩川ランナーズ', joined_at: new Date(Date.now() - 18 * 86400_000).toISOString(), welcomed: false, welcomes: 7 },
  { id: 'u13', name: 'まこと', avatar_color: 6, avatar_url: null, league_id: 'sample', league: '多摩川ランナーズ', joined_at: new Date(Date.now() - 5 * 3600_000).toISOString(), welcomed: false, welcomes: 1 },
];

export async function loadJoins(): Promise<Join[]> {
  if (!supabase) return sample.map((j) => ({ ...j }));
  const { data, error } = await supabase.rpc('recent_joins');
  if (error) throw error;
  return data as Join[];
}

export async function sendWelcome(j: Join) {
  if (!supabase) {
    sample = sample.map((x) => (x.id === j.id ? { ...x, welcomed: true, welcomes: x.welcomes + 1 } : x));
    return;
  }
  const { error } = await supabase.rpc('send_welcome', { lg: j.league_id, target: j.id });
  if (error) throw error;
}
