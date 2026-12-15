import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconFeed, IconMe, IconMission, IconRanking, IconTeam } from '@/components/icons';
import { Colors, MinTouch } from '@/constants/theme';

const TABS: Record<string, { label: string; Icon: typeof IconRanking }> = {
  index: { label: 'ランキング', Icon: IconRanking },
  feed: { label: 'フィード', Icon: IconFeed },
  missions: { label: 'ミッション', Icon: IconMission },
  team: { label: 'チーム', Icon: IconTeam },
  me: { label: 'マイページ', Icon: IconMe },
};

/** 試作どおりの白いタブバー（選ばれたタブだけティール） */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === i;
        const color = focused ? Colors.brand : Colors.textMuted;
        const onPress = () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !e.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.label}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}>
            <tab.Icon color={color} />
            <Text style={[styles.label, { color }]} numberOfLines={1}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderTopColor: Colors.track,
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  item: { flex: 1, minHeight: MinTouch, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 11, fontWeight: '700' },
});
