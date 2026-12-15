import { Pressable, StyleSheet, Text } from 'react-native';

import { showDialog } from '@/components/dialog';
import { Colors } from '@/constants/theme';

/** 走り始めの人がつまずきやすい言葉の説明 */
export const TERMS = {
  segment: ['区間', 'よく走る道の一部を、管理者が「区間」として登録したものです。そこを通ると自動でタイムが測られ、チームの中で速さを比べられます。'],
  king: ['区間王', 'その区間をいちばん速く走った人です。抜かれると通知が届きます。'],
  spot: ['スポット', '今月の目印になる場所です。走ってそこを通るとポイントがもらえます。速さは関係ありません。'],
  elevation: ['獲得標高', '走っている間に登った高さの合計です。坂や山を多く走るほど増えます。'],
  hall: ['殿堂入り', '週・月・年のランキングで1位になった記録です。プロフィールにずっと残ります。'],
  cadence: ['ケイデンス', '1分間の歩数です。ランニングでは170〜180くらいが目安と言われます。'],
  rookie: ['新人', '走り始めて4週間以内の人です。順位ではなく、自分の先週からの伸びを見せています。'],
  team_rank: ['チーム順位', 'アプリ全体の公開チームを、1人あたりの平均距離で比べた順位です。'],
} as const;

export function Term({ k, color = Colors.textMuted }: { k: keyof typeof TERMS; color?: string }) {
  const [title, body] = TERMS[k];
  return (
    <Pressable onPress={() => showDialog(title, body)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${title}とは`} style={[styles.q, { borderColor: color }]}>
      <Text style={[styles.qText, { color }]}>?</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  q: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.2, alignItems: 'center', justifyContent: 'center' },
  qText: { fontSize: 10, fontWeight: '800', lineHeight: 12 },
});
