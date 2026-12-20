import { useLocalSearchParams } from 'expo-router';

import { Win } from '@/components/gui';
import { ChallengeScreen } from '@/features/boss/challenge-screen';

/** 挑戦中と結果（地図の上のウィンドウ） */
export default function ChallengeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Win title="ボス戦" scroll={false}>
      <ChallengeScreen id={id} />
    </Win>
  );
}
