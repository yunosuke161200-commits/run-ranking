import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconBoss, IconFeed, IconMe, IconTeam } from '@/components/icons';
import { Colors, MinTouch } from '@/constants/theme';

const TABS: Record<string, { label: string; Icon: typeof IconBoss }> = {
  index: { label: 'ボス', Icon: IconBoss },
  feed: { label: 'フィード', Icon: IconFeed },
  team: { label: 'チーム', Icon: IconTeam },
  me: { label: 'マイページ', Icon: IconMe },
};

/** 黒いタブバー。選ばれたタブは白（ボスのタブはアイコンだけティール） */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === i;
        const color = focused ? Colors.text : Colors.textMuted;
        const iconColor = focused && route.name === 'index' ? Colors.brand : color;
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
            <tab.Icon color={iconColor} />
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
    backgroundColor: '#000000',
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  item: { flex: 1, minHeight: MinTouch, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 11, fontWeight: '600' },
});
