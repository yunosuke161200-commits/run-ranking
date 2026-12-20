import { Win } from '@/components/gui';
import { MissionsScreen } from '@/features/missions/missions-screen';

/** ミッション（地図の上のウィンドウ） */
export default function Missions() {
  return (
    <Win title="ミッション" scroll={false}>
      <MissionsScreen />
    </Win>
  );
}
