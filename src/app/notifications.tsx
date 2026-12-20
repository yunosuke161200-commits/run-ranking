import { Win } from '@/components/gui';
import { NotificationsScreen } from '@/features/notifications/notifications-screen';

/** 通知（ウィンドウ） */
export default function Notifications() {
  return (
    <Win title="通知" scroll={false}>
      <NotificationsScreen />
    </Win>
  );
}
