import { useState } from 'react';
import { View } from 'react-native';

import { FolderTabs, Soon, Win } from '@/components/gui';
import { NotificationsScreen } from '@/features/notifications/notifications-screen';
import { useUnreadCount } from '@/features/notifications/data';

/** 受信箱（受け取り・お知らせ）。受け取りは裏の仕組みがまだないので準備中 */
export default function Inbox() {
  const [tab, setTab] = useState<'get' | 'news'>('news');
  const unread = useUnreadCount();
  return (
    <Win title="受信箱" scroll={false}>
      <View style={{ paddingHorizontal: 18, paddingTop: 16 }}>
        <FolderTabs
          items={[
            { key: 'get', label: '受け取り' },
            { key: 'news', label: 'お知らせ', count: unread },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === 'get' ? <Soon what="もらったアイテムの受け取り" /> : <NotificationsScreen />}
    </Win>
  );
}
