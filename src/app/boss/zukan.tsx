import { Win } from '@/components/gui';
import { ZukanScreen } from '@/features/boss/zukan-screen';

/** ボス図鑑（ウィンドウ） */
export default function Zukan() {
  return (
    <Win title="ボス図鑑" scroll={false}>
      <ZukanScreen />
    </Win>
  );
}
