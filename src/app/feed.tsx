import { Win } from '@/components/gui';
import { FeedScreen } from '@/features/feed/feed-screen';

/** みんなのラン（地図の上のウィンドウ） */
export default function Feed() {
  return (
    <Win title="みんなのラン" scroll={false}>
      <FeedScreen />
    </Win>
  );
}
