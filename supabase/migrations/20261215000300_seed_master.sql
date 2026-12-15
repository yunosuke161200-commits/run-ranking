-- ミッションと装飾の初期データ（詳細設計書 3-2、3-3）
insert into public.missions (cadence, code, title, rule, xp, points) values
  ('daily',   'd_run_once',   '1回走る',                 '{"type":"runs","target":1}', 20, 5),
  ('daily',   'd_early',      '朝7時までに走り始める',    '{"type":"start_before","hour":7}', 40, 10),
  ('daily',   'd_cheer',      '仲間を1人応援する',        '{"type":"cheers","target":1}', 20, 5),
  ('daily',   'd_30min',      '30分以上走る',             '{"type":"duration_min","target":30}', 30, 5),
  ('weekly',  'w_runs3',      '3回走る',                  '{"type":"runs","target":3}', 80, 20),
  ('weekly',  'w_dist_up',    'いつもの1.1倍の距離',      '{"type":"distance_vs_avg","ratio":1.1}', 120, 40),
  ('weekly',  'w_elev300',    '獲得標高300m',             '{"type":"elevation","target":300}', 100, 30),
  ('weekly',  'w_segment',    'リーグの区間を1つ走る',    '{"type":"segments","target":1}', 100, 30),
  ('monthly', 'm_days20',     '20日走る',                 '{"type":"run_days","target":20}', 300, 100),
  ('monthly', 'm_distance',   '月間距離',                 '{"type":"distance_vs_avg","ratio":1.0}', 250, 80),
  ('monthly', 'm_elevation',  '月間獲得標高',             '{"type":"elevation_vs_avg","ratio":1.0}', 200, 60),
  ('monthly', 'm_team_goal',  'チーム目標に貢献する',     '{"type":"goal_contribution","target":1}', 200, 60)
on conflict (code) do nothing;

insert into public.cosmetics (kind, code, name, price_points, unlock_rule, style) values
  ('color', 'c_teal',   'ティール',     200, null, '{"color":"#0B7F73"}'),
  ('color', 'c_sky',    'スカイ',       300, null, '{"color":"#2B8BD6"}'),
  ('color', 'c_coral',  'コーラル',     500, null, '{"color":"#D9604A"}'),
  ('color', 'c_gold',   'ゴールド',     800, null, '{"color":"#A6780A"}'),
  ('frame', 'f_simple', 'シンプル枠',   300, null, '{"ring":"#0B7F73","width":2}'),
  ('frame', 'f_double', 'ダブル枠',     700, null, '{"ring":"#0B7F73","width":2,"double":true}'),
  ('frame', 'f_laurel', '月桂樹の枠',  1500, null, '{"ring":"#FFC83D","width":3,"laurel":true}'),
  ('title', 't_first',  'はじめの一歩', null, '{"type":"runs_total","target":1}', '{}'),
  ('title', 't_early',  '朝ラン常連',   null, '{"type":"early_runs","target":20}', '{}'),
  ('title', 't_climber','坂の人',       null, '{"type":"elevation_total","target":10000}', '{}'),
  ('title', 't_weekly1','週間王者',     null, '{"type":"period_rank","period":"week","rank":1}', '{}'),
  ('title', 't_kom',    '区間王',       null, '{"type":"segment_king"}', '{}')
on conflict (code) do nothing;
