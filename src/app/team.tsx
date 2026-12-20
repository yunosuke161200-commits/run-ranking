import { Win } from '@/components/gui';
import { TeamScreen } from '@/features/team/team-screen';

/** チーム（地図の上のウィンドウ） */
export default function Team() {
  return (
    <Win title="チーム" scroll={false}>
      <TeamScreen />
    </Win>
  );
}
