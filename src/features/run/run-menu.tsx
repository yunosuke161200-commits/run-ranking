import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { g, GIcon, Tile, Win } from '@/components/gui';
import { Colors } from '@/constants/theme';

/** 「走る」を押したときのメニュー（動作モックと同じ3つ）。中身はまだ準備中 */
export function RunMenu() {
  const soon = (title: string, what: string) => router.push({ pathname: '/soon', params: { title, what } });
  return (
    <Win title="走る" short>
      <Text style={{ fontSize: 13, color: Colors.textSub }}>どう走りますか？</Text>
      <Opt icon={<GIcon.run size={20} />} name="フリーラン" sub="コースに関係なく、距離をかせぐ" onPress={() => soon('フリーラン', 'アプリでのランの計測')} />
      <Opt icon={<GIcon.map size={20} />} name="コースを走る" sub="ストックしたコースで、ボスに挑む" onPress={() => soon('コースを走る', 'コースのストック')} />
      <Opt icon={<GIcon.flag size={20} />} name="コースを作る" sub="新しいコースを作って、ストックする" onPress={() => soon('コースを作る', 'コースづくり')} />
      <Text style={{ fontSize: 11, color: Colors.textSub, marginTop: 12 }}>いまは時計やヘルスケアの記録を自動で取り込んでいます。ボスには地図のボスを押して挑めます。</Text>
    </Win>
  );
}

function Opt({ icon, name, sub, onPress }: { icon: ReactNode; name: string; sub: string; onPress: () => void }) {
  return (
    <Tile onPress={onPress} style={{ marginTop: 10, padding: 16 }}>
      <View style={[g.cb, { width: 46, height: 46, borderRadius: 23 }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: Colors.text }}>{name}</Text>
        <Text style={{ fontSize: 12, color: Colors.textSub }}>{sub}</Text>
      </View>
      <GIcon.chev size={16} />
    </Tile>
  );
}
