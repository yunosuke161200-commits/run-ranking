import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FolderTabs, Win } from '@/components/gui';
import { NotificationsScreen } from '@/features/notifications/notifications-screen';
import { useUnreadCount } from '@/features/notifications/data';
import { useInboxCount } from '@/features/rewards/data';
import { InboxBox } from '@/features/rewards/inbox-box';

/** 受信箱（受け取り・お知らせ）。?tab=get で受け取りを開く。受け取れるものがあれば受け取りから */
export default function Inbox() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const unread = useUnreadCount();
  const claimable = useInboxCount();
  const [tab, setTab] = useState<'get' | 'news'>(params.tab === 'news' ? 'news' : params.tab === 'get' || claimable > 0 ? 'get' : 'news');
  return (
    <Win title="受信箱" scroll={false}>
      <View style={{ paddingHorizontal: 18, paddingTop: 16 }}>
        <FolderTabs
          items={[
            { key: 'get', label: '受け取り', count: claimable },
            { key: 'news', label: 'お知らせ', count: unread },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === 'get' ? <InboxBox /> : <NotificationsScreen />}
    </Win>
  );
}
