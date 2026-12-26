/**
 * 「細いふち線」の部品（動作モックと同じ見た目）
 * 影なしの白い面に 1.5pt のグレーの線。強調は黒。ウィンドウは少し透けて後ろの地図が見える。
 */
import { router, useNavigation } from 'expo-router';
import { createContext, type ReactNode, useContext } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Colors, Fonts, Line } from '@/constants/theme';

/* ---------- アイコン（線 2pt、モックと同じ形） ---------- */
type IP = { size?: number; color?: string; strokeWidth?: number };
const ico = (d: ReactNode) =>
  function Icon({ size = 22, color = Colors.text, strokeWidth = 2 }: IP) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {d}
      </Svg>
    );
  };
export const GIcon = {
  box: ico(<Path d="M3.5 10.5h17v8.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM3.5 10.5V8A3.5 3.5 0 0 1 7 4.5h10A3.5 3.5 0 0 1 20.5 8v2.5M10.3 10.5v3.2h3.4v-3.2" />),
  mission: ico(<Path d="M8.5 4.5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-14a1 1 0 0 0-1-1h-2.5M8.5 3h7v3.2h-7zM8.5 13.2l2.4 2.4 4.6-4.8" />),
  feed: ico(<Path d="M4 5h16v11H9l-5 4zM8 9h8M8 12h5" />),
  crown: ico(<Path d="M4 8l4 3.5L12 5l4 6.5L20 8l-1.5 10h-13z" />),
  run: ico(
    <>
      <Circle cx={13.5} cy={4} r={1.8} />
      <Path d="M9 21l2.5-5.5 3 2.5v4.5M6.5 11.5l3.5-3 4 1 2 3.5 3 .8M11.5 15.5l1-5.5" />
    </>,
  ),
  people: ico(
    <>
      <Circle cx={9} cy={8} r={3} />
      <Circle cx={17} cy={9} r={2.4} />
      <Path d="M3 19a6 6 0 0 1 12 0M15 14a5 5 0 0 1 6.5 4.5" />
    </>,
  ),
  team: ico(
    <>
      <Circle cx={12} cy={7} r={2.6} />
      <Circle cx={5.5} cy={9} r={2.1} />
      <Circle cx={18.5} cy={9} r={2.1} />
      <Path d="M7.5 19v-2a4.5 4.5 0 0 1 9 0v2M2 18v-1a3.5 3.5 0 0 1 4-3.4M22 18v-1a3.5 3.5 0 0 0-4-3.4" />
    </>,
  ),
  person: ico(
    <>
      <Circle cx={12} cy={7.5} r={3.5} />
      <Path d="M5 20a7 7 0 0 1 14 0" />
    </>,
  ),
  x: ico(<Path d="M6 6l12 12M18 6L6 18" />),
  back: ico(<Path d="M15 5l-7 7 7 7" />),
  chev: ico(<Path d="M9 5l7 7-7 7" />),
  map: ico(<Path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" />),
  flag: ico(<Path d="M6 21V4M6 4h11l-2 4 2 4H6" />),
  book: ico(<Path d="M3 5.5c3-1.2 6-1.2 9 .8 3-2 6-2 9-.8V19c-3-1.2-6-1.2-9 .8-3-2-6-2-9-.8zM12 6.3v13.5" />),
  gear: ico(
    <>
      <Circle cx={12} cy={12} r={3} />
      <Path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </>,
  ),
  bell: ico(<Path d="M6 10a6 6 0 0 1 12 0v5l2 3H4l2-3zM10 21h4" />),
  chat: ico(<Path d="M4 5h16v11h-9l-5 4v-4H4zM8 9.5h8M8 12.5h5" />),
  cal: ico(<Path d="M4 6h16v14H4zM4 10h16M8 3.5v4M16 3.5v4" />),
  chart: ico(<Path d="M4 20h16M7 16v-5M12 16V7M17 16v-8" />),
  link: ico(<Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />),
  personAdd: ico(
    <>
      <Circle cx={10} cy={8} r={3.5} />
      <Path d="M3 20a7 7 0 0 1 14 0M19 8v6M16 11h6" />
    </>,
  ),
};

/** 現在地ボタンのアイコン（ふつう／現在地に合わせ中／向いている方向が上） */
export function LocIcon({ mode }: { mode: 'free' | 'center' | 'heading' }) {
  if (mode === 'heading')
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill={Colors.me} stroke={Colors.me} strokeWidth={1.6} strokeLinejoin="round">
        <Path d="M12 3l6.5 17-6.5-4-6.5 4z" />
      </Svg>
    );
  const on = mode === 'center';
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill={on ? Colors.me : 'none'} stroke={on ? Colors.me : Colors.text} strokeWidth={2} strokeLinejoin="round">
      <Path d="M20 4L4 11l7 2 2 7z" />
    </Svg>
  );
}

/** コイン（黒い丸の印） */
export function Coin({ size = 12 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={10} fill={Colors.text} />
      <Circle cx={12} cy={12} r={6.6} fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={1.4} />
      <Path d="M9.6 8.6v6.8M14.4 8.6v6.8" stroke="#fff" strokeOpacity={0.5} strokeWidth={1.4} strokeLinecap="round" />
    </Svg>
  );
}

/* ---------- 文字 ---------- */
/** 数字は Figtree の太字 */
export function Num({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[g.num, style]}>{children}</Text>;
}

/* ---------- 面とボタン ---------- */
export const plate: ViewStyle = { backgroundColor: Colors.card, borderWidth: Line, borderColor: Colors.line };

/** 丸いボタン（白い面に細い線。dark で黒の正円） */
export function CircleBtn({
  size = 60, dark, label, onPress, children, style, badge, accessibilityLabel,
}: {
  size?: number; dark?: boolean; label?: string; onPress: () => void; children?: ReactNode; style?: StyleProp<ViewStyle>; badge?: number | string | null; accessibilityLabel?: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} hitSlop={4} style={style}>
      {({ pressed }) => (
        <View
          style={[
            g.cb,
            { width: size, height: size, borderRadius: size / 2 },
            dark && g.cbDark,
            pressed && { backgroundColor: dark ? '#333' : Colors.pressed, transform: [{ translateY: 1.5 }] },
          ]}>
          {children}
          {label ? <Text numberOfLines={1} adjustsFontSizeToFit style={[g.cbLabel, { maxWidth: size - 2 }, dark && { color: '#fff', fontSize: size > 80 ? 17 : 10, fontWeight: '700' }]}>{label}</Text> : null}
          {badge ? (
            <View style={g.badge}>
              <Text style={g.badgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/** 横長のボタン（丸い端）。pri で黒 */
export function Btn({
  label, onPress, pri, sm, disabled, icon, style, danger,
}: { label: string; onPress: () => void; pri?: boolean; sm?: boolean; disabled?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle>; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        g.btn,
        sm && g.btnSm,
        pri && g.btnPri,
        danger && { backgroundColor: Colors.down, borderColor: Colors.down },
        pressed && !disabled && { backgroundColor: pri ? '#333' : Colors.pressed, transform: [{ translateY: 1.5 }] },
        disabled && { opacity: 0.4 },
        style,
      ]}>
      {icon}
      <Text style={[g.btnText, sm && { fontSize: 13 }, (pri || danger) && { color: '#fff' }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** 押せる白い札（アイコン＋見出し＋説明） */
export function Tile({ onPress, children, style, disabled, selected }: { onPress: () => void; children: ReactNode; style?: StyleProp<ViewStyle>; disabled?: boolean; selected?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      style={({ pressed }) => [g.tile, selected && { backgroundColor: Colors.text, borderColor: Colors.text }, pressed && !disabled && { backgroundColor: Colors.pressed, transform: [{ translateY: 1.5 }] }, disabled && { opacity: 0.4 }, style]}>
      {children}
    </Pressable>
  );
}

/** HPなどの細いバー */
export function Hp({ ratio, low, height = 6, style }: { ratio: number; low?: boolean; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: Colors.track, overflow: 'hidden' }, style]}>
      <View style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%`, height: '100%', borderRadius: height / 2, backgroundColor: low ? Colors.down : Colors.text }} />
    </View>
  );
}

/** ボスの丸い顔（絵はあとで差し替える。今は色の丸に名前の頭文字） */
export function Face({ color, label, size = 44 }: { color: string; label: string; size?: number }) {
  return (
    <View style={[g.face, { width: size, height: size, borderRadius: size / 2 }]}>
      <View style={{ width: size * 0.72, height: size * 0.72, borderRadius: size, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: Math.max(10, size * 0.28) }} numberOfLines={1}>
          {label.slice(0, 2)}
        </Text>
      </View>
    </View>
  );
}

/** フォルダのタブ（えらんでいるタブだけ線で囲う） */
export function FolderTabs<T extends string>({ items, value, onChange }: { items: { key: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={g.tabs} accessibilityRole="tablist">
      <View style={g.tabEdge} />
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} onPress={() => onChange(it.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[g.tab, on && g.tabOn]}>
            <Text style={[g.tabText, on && { color: Colors.text, fontWeight: '700' }]}>{it.label}</Text>
            {it.count ? (
              <View style={g.tabCount}>
                <Text style={g.badgeText}>{it.count}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
      <View style={g.tabEdge} />
    </View>
  );
}

/** 小さな見出し */
export function Cap({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[g.cap, style]}>{children}</Text>;
}

/* ---------- ウィンドウ ---------- */
/** ウィンドウとして開く画面（地図の上に重なる）。src/app/_layout.tsx の WINDOW_ROUTES と同じ */
export const WINDOW_ROUTES = new Set([
  'feed', 'team', 'ranking', 'missions', 'inbox', 'run', 'soon', 'bonus', 'gear', 'title', 'notifications', 'boss/zukan', 'boss/lore', 'boss/hunt', 'boss/castle/[id]', 'boss/w/[id]', 'boss/challenge/[id]', 'settings',
]);

const InWindow = createContext(false);
/** ウィンドウの中に出ているか（中の画面は背景を透明にする） */
export const useInWindow = () => useContext(InWindow);

type NavState = { index: number; routes: { name: string }[] };

/** 後ろに積まれているウィンドウの数（自分を含む） */
function useWindowDepth() {
  const nav = useNavigation();
  const st = nav.getState() as NavState | undefined;
  if (!st) return { depth: 1, hasBack: false };
  let n = 0;
  for (let i = st.index; i >= 0 && WINDOW_ROUTES.has(st.routes[i].name); i--) n++;
  return { depth: Math.max(1, n), hasBack: n > 1 };
}

/** ウィンドウをすべて閉じて、開く前の画面（地図かステータス）に戻る */
export function useCloseWindows() {
  const { depth } = useWindowDepth();
  return () => (router.canDismiss() ? router.dismiss(depth) : router.replace('/'));
}

/**
 * 地図の上に重なるウィンドウ。先へ進むと中身が入れ替わり、左上に「＜ もどる」、右上に×。
 * 外側を押しても閉じる。short のときは下に寄せた短いウィンドウ。
 * scroll=false のときは中の画面が自分でスクロールする。
 */
export function Win({
  title, children, short, scroll = true, footer, onBack,
}: { title: string; children: ReactNode; short?: boolean; scroll?: boolean; footer?: ReactNode; onBack?: () => void }) {
  const insets = useSafeAreaInsets();
  const { hasBack } = useWindowDepth();
  const close = useCloseWindows();
  const back = onBack ?? (hasBack ? () => router.back() : undefined);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: Colors.scrim }]} onPress={close} accessibilityRole="button" accessibilityLabel="閉じる" />
      <View
        style={[
          g.win,
          short ? { maxHeight: '86%' } : { top: insets.top + 48 },
          { bottom: Math.max(insets.bottom, 12) + 12 },
        ]}
        accessibilityViewIsModal>
        <View style={g.wh}>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>
            {back ? (
              <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="もどる" style={g.bk} hitSlop={6}>
                <GIcon.back size={18} />
                <Text style={{ fontSize: 13, color: Colors.text }}>もどる</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={g.wt} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <CircleBtn size={40} onPress={close} accessibilityLabel="閉じる">
              <GIcon.x size={18} />
            </CircleBtn>
          </View>
        </View>
        <InWindow.Provider value>
          {scroll ? (
            <ScrollView style={short ? undefined : { flex: 1 }} contentContainerStyle={g.body} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          ) : (
            <View style={{ flex: 1 }}>{children}</View>
          )}
        </InWindow.Provider>
        {footer ? <View style={g.foot}>{footer}</View> : null}
      </View>
    </View>
  );
}

/** まだ裏の仕組みがない機能の中身 */
export function Soon({ what, children }: { what: string; children?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, gap: 10 }}>
      <View style={[g.cb, { width: 64, height: 64, borderRadius: 32 }]}>
        <GIcon.gear size={26} />
      </View>
      <Text style={{ fontSize: 18, fontWeight: '700', color: Colors.text }}>準備中</Text>
      <Text style={{ fontSize: 13, color: Colors.textSub, textAlign: 'center', lineHeight: 20 }}>{what}は、いま作っているところです。{'\n'}できあがったら、ここから使えます。</Text>
      {children}
    </View>
  );
}

export const g = StyleSheet.create({
  num: { fontFamily: Fonts.num, fontVariant: ['tabular-nums'], color: Colors.text },
  cb: { ...plate, alignItems: 'center', justifyContent: 'center', gap: 1 },
  cbDark: { backgroundColor: Colors.text, borderColor: Colors.text },
  cbLabel: { fontSize: 9, fontWeight: '500', color: Colors.text, letterSpacing: -0.3 },
  badge: {
    position: 'absolute', right: -4, top: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: Colors.text, borderWidth: 2, borderColor: '#fff',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
  },
  badgeText: { color: '#fff', fontFamily: Fonts.num, fontSize: 11 },
  btn: { ...plate, minHeight: 52, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  btnSm: { minHeight: 40, alignSelf: 'flex-start' },
  btnPri: { backgroundColor: Colors.text, borderColor: Colors.text },
  btnText: { fontSize: 15, fontWeight: '700', color: Colors.text },
  tile: { ...plate, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20 },
  face: { backgroundColor: '#EDEDED', borderWidth: Line, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tabs: { flexDirection: 'row', marginBottom: 14 },
  tabEdge: { width: 8, borderBottomWidth: Line, borderColor: Colors.line },
  tab: {
    flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: Line, borderColor: 'transparent',
    borderBottomColor: Colors.line, borderTopLeftRadius: 12, borderTopRightRadius: 12,
  },
  tabOn: { borderColor: Colors.line, borderBottomColor: 'transparent', backgroundColor: 'rgba(255,255,255,0.75)' },
  tabText: { fontSize: 13, fontWeight: '500', color: Colors.textSub },
  tabCount: { minWidth: 18, height: 18, borderRadius: 9, marginLeft: 6, backgroundColor: Colors.text, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  cap: { fontSize: 11, color: Colors.textSub, fontWeight: '500', letterSpacing: 0.4 },
  win: { position: 'absolute', left: 12, right: 12, backgroundColor: Colors.window, borderWidth: Line, borderColor: Colors.line, borderRadius: 20, overflow: 'hidden' },
  wh: { flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingLeft: 8, paddingRight: 10, borderBottomWidth: 1, borderColor: Colors.rule },
  wt: { fontSize: 16, fontWeight: '700', color: Colors.text, flexShrink: 1 },
  bk: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, paddingHorizontal: 6 },
  body: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 18 },
  foot: { borderTopWidth: 1, borderColor: Colors.rule, backgroundColor: '#fff', paddingHorizontal: 18, paddingVertical: 12 },
});
