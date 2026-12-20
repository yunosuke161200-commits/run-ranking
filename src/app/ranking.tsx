import { Win } from '@/components/gui';
import { RankingScreen } from '@/features/ranking/ranking-screen';

/** ランキング（地図の上のウィンドウ） */
export default function Ranking() {
  return (
    <Win title="ランキング" scroll={false}>
      <RankingScreen />
    </Win>
  );
}
