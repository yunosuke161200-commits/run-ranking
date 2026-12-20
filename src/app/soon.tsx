import { useLocalSearchParams } from 'expo-router';

import { Btn, Soon, Win } from '@/components/gui';
import { router } from 'expo-router';

/** まだ裏の仕組みがない機能のウィンドウ。?title=見出し&what=機能の名前 */
export default function SoonWindow() {
  const { title, what } = useLocalSearchParams<{ title?: string; what?: string }>();
  return (
    <Win title={title || '準備中'} short>
      <Soon what={what || title || 'この機能'} />
      <Btn label="もどる" onPress={() => router.back()} />
    </Win>
  );
}
