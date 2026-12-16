import { battleSplit, LEAGUE_ID, LEAGUE_NAME, leagueIds, ME, person, rangeOf, runsOf, totals } from '@/lib/demo-world';
import { isoDate } from '@/lib/period';
import { supabase } from '@/lib/supabase';

import { type ContribBreakdown, contribution, usualPaceOf } from './contribution';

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
    league: { id: LEAGUE_ID, name: LEAGUE_NAME, area: '二子玉川〜丸子橋', description: '土曜朝7時に二子玉川で練習会。平日は各自で走って、チームのボスを一緒に倒しています。', invite_code: 'tama2026', member_count: ids.length, my_role: 'admin' },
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

// ---------- 貢献ポイント・全国ランキング ----------
export type ContribMember = {
  user_id: string; nickname: string; avatar_color: number; avatar_url: string | null; is_me: boolean; role: 'owner' | 'admin' | 'member';
  points: ContribBreakdown; last_week: number;
};
export type Contribution = { week_start: string; members: ContribMember[] };
export type NationalRow = { id: string; name: string; area: string | null; members: number; avg_pt: number; rank: number; mine: boolean };
export type National = { teams: number; rows: NationalRow[] };

/** 見本：記録の一覧から、サーバーと同じ式で計算する（ボスと練習会は見本の値） */
const SAMPLE_BOSS: Record<string, number> = { u3: 214, me: 131, u6: 96, u1: 60, u9: 74, u4: 30 };
const SAMPLE_EVENT: Record<string, number> = { u3: 1, me: 1, u9: 1 };
function sampleContribution(): Contribution {
  const today = new Date(`${rangeOf('day').from}T00:00:00Z`);
  const sameDayLastWeek = isoDate(new Date(today.getTime() - 7 * 86400_000));
  const weekPts = (id: string, offset: number) => {
    // 先週は「同じ曜日まで」で比べる
    const w = rangeOf('week', offset, offset ? sameDayLastWeek : undefined);
    const before = rangeOf('week', offset - 4);
    // いつものペースは、その週より前の4週で決める
    const runs = runsOf(id);
    const toRun = (r: { date: string; distanceM: number; durationS: number }) => ({ date: r.date, distanceM: r.distanceM, durationS: r.durationS });
    const usualPace = usualPaceOf(runs.filter((r) => r.date >= before.from && r.date < w.from).map(toRun));
    return contribution({
      runs: runs.filter((r) => r.date >= w.from && r.date <= w.to).map(toRun),
      usualPace,
      bossDamage: offset === 0 ? SAMPLE_BOSS[id] ?? 0 : 0,
      bossDefeated: offset === 0 && (SAMPLE_BOSS[id] ?? 0) > 0,
      events: offset === 0 ? SAMPLE_EVENT[id] ?? 0 : 0,
    });
  };
  const members = leagueIds()
    .map((id): ContribMember => ({
      user_id: id, nickname: person(id)!.name, avatar_color: person(id)!.color, avatar_url: null, is_me: id === ME,
      role: id === 'u1' ? 'owner' : id === ME ? 'admin' : 'member', points: weekPts(id, 0), last_week: weekPts(id, -1).total,
    }))
    .sort((a, b) => b.points.total - a.points.total);
  return { week_start: rangeOf('week').from, members };
}

const SAMPLE_TEAMS = ['皇居ランナーズ', '駒沢朝ラン部', 'お台場ナイトラン', '荒川河川敷RC', '代々木ジョグ', '石神井走友会', '光が丘ファンラン', '木場ランクラブ'];
function sampleNational(): National {
  const c = sampleContribution();
  const mine = Math.round(c.members.reduce((a, m) => a + m.points.total, 0) / c.members.length);
  const rows: NationalRow[] = SAMPLE_TEAMS.map((name, i) => ({
    id: `t${i}`, name, area: null, members: 6 + ((i * 7) % 20), avg_pt: Math.round(Math.max(mine, 300) * (2.4 - i * 0.1)), rank: i + 1, mine: false,
  }));
  rows.push({ id: LEAGUE_ID, name: LEAGUE_NAME, area: '二子玉川〜丸子橋', members: c.members.length, avg_pt: mine, rank: 128, mine: true });
  return { teams: 2341, rows };
}

export async function loadContribution(lg: string): Promise<Contribution> {
  if (!supabase) return sampleContribution();
  const { data, error } = await supabase.rpc('league_contribution', { lg });
  if (error) throw error;
  return data as Contribution;
}

export async function loadNational(lg: string): Promise<National> {
  if (!supabase) return sampleNational();
  const { data, error } = await supabase.rpc('national_team_ranking', { lg });
  if (error) throw error;
  return data as National;
}
