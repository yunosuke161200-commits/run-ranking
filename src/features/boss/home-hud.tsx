/**
 * ホームの上下の帯と、地図の上の道具（ホーム試作6 で決定）。
 * 上：顔の枠とレベルの札、名前と経験値、コイン。その下にめくれるお知らせの札と、右にメニュー。
 * 下：なかま・工房・走る（金のメダル）・チーム・近くのボス。左に天気と現在地の丸いボタン。
 */
import { Image } from 'expo-image';
import { type ReactNode, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop, SvgXml } from 'react-native-svg';

import { EMBLEM, type EmblemName } from '@/components/emblems';
import { Fonts, headFont } from '@/constants/theme';

const C = {
  band: '#4E4036',
  bandTop: '#5A4A3F',
  bandBot: '#43372F',
  edge: '#2C221C',
  ink: '#2C1F16',
  paper: '#F6EEDF',
  gold: '#D3A548',
  goldLight: '#F3D88E',
  plate: '#43372F',
  plateEdge: '#241A15',
  red: '#D2402F',
} as const;

export function Emblem({ name, size, color = C.goldLight }: { name: EmblemName; size: number; color?: string }) {
  return <SvgXml xml={EMBLEM[name]} width={size} height={size} color={color} />;
}

/**
 * 親いっぱいに敷くSVG。iPhone では width/height を "100%" にすると一部しか塗られないことがあったので、
 * 大きさを測ってから数字で描く。
 */
function Fill({ children, color }: { children: ReactNode; color?: string }) {
  const [sz, setSz] = useState<{ w: number; h: number } | null>(null);
  return (
    <View style={[StyleSheet.absoluteFill, color ? { backgroundColor: color } : null]} pointerEvents="none" onLayout={(e) => setSz({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {sz && sz.w > 0 ? (
        <Svg width={sz.w} height={sz.h} viewBox="0 0 100 100" preserveAspectRatio="none">
          {children}
        </Svg>
      ) : null}
    </View>
  );
}

/** 帯の面（上が明るく下が暗いこげ茶） */
function BandFill({ id }: { id: string }) {
  return (
    <Fill color={C.band}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={C.bandTop} />
          <Stop offset="1" stopColor={C.bandBot} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={100} height={100} fill={`url(#${id})`} />
    </Fill>
  );
}

function Badge({ n, style }: { n: number; style?: StyleProp<ViewStyle> }) {
  if (!n) return null;
  return (
    <View style={[s.badge, style]} pointerEvents="none">
      <Text style={s.badgeT}>{n > 99 ? '99+' : n}</Text>
    </View>
  );
}

/* ---------- レベルの札：1〜24 銅、25〜49 銀、50〜74 金、75〜99 白金、100 虹 ---------- */
type Tier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'rainbow';
export const tierOf = (lv: number): Tier => (lv >= 100 ? 'rainbow' : lv >= 75 ? 'platinum' : lv >= 50 ? 'gold' : lv >= 25 ? 'silver' : 'bronze');
const TIER: Record<Tier, { stops: string[]; text: string; dir: 'v' | 'h' }> = {
  bronze: { stops: ['#F0BC92', '#B8713F', '#7F4320'], text: '#fff', dir: 'v' },
  silver: { stops: ['#D5D9DE', '#9AA1AA', '#646B75'], text: C.ink, dir: 'v' },
  gold: { stops: ['#FFF0A8', '#E3AE2E', '#96650C'], text: C.ink, dir: 'v' },
  platinum: { stops: ['#FFFFFF', '#B5D4FF', '#F4F9FF', '#8DB6F2', '#DCEBFF'], text: C.ink, dir: 'h' },
  rainbow: { stops: ['#ff5d5d', '#ffb340', '#ffe95a', '#5fdc7a', '#4fc4f5', '#8f7bf5', '#f56fd0'], text: C.ink, dir: 'h' },
};
function LevelPlate({ level }: { level: number | null }) {
  const t = TIER[tierOf(level ?? 1)];
  return (
    <View style={s.lv} pointerEvents="none">
      <Fill color={t.stops[1]}>
        <Defs>
          <LinearGradient id="lvg" x1="0" y1="0" x2={t.dir === 'h' ? '1' : '0'} y2={t.dir === 'h' ? '0' : '1'}>
            {t.stops.map((c, i) => <Stop key={i} offset={i / (t.stops.length - 1)} stopColor={c} />)}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={100} height={100} fill="url(#lvg)" />
      </Fill>
      <Text style={[s.lvT, { color: t.text }, t.text === '#fff' ? s.lvShadowDark : s.lvShadowLight]}>{level ?? '–'}</Text>
    </View>
  );
}

/* ---------- 上の帯 ---------- */
export function TopBand({ insetTop, name, level, coins, exp, onMe }: { insetTop: number; name: string; level: number | null; coins: number; exp: number; onMe: () => void }) {
  return (
    <View style={[s.top, { paddingTop: insetTop }]}>
      <BandFill id="topband" />
      <View style={s.topRow}>
        <Pressable onPress={onMe} accessibilityRole="button" accessibilityLabel={`ステータス ${name} レベル${level ?? ''}`} hitSlop={8} style={({ pressed }) => [s.face, pressed && { transform: [{ translateY: 1 }] }]}>
          <Image source={require('@/assets/images/rpg/face-h1.webp')} style={s.faceImg} contentFit="cover" contentPosition="top" />
          <View style={s.faceFrame} pointerEvents="none">
            <SvgXml xml={EMBLEM.frame} width={64} height={64} />
          </View>
          <LevelPlate level={level} />
        </Pressable>
        <View style={s.who}>
          <Text style={s.name} numberOfLines={1}>
            {name}
          </Text>
          <View style={s.xp}>
            <Text style={s.xpT}>EXP</Text>
            <View style={s.xpRing}>
              <View style={s.xpBar}>
                <View style={[s.xpFill, { width: `${Math.round(Math.min(1, Math.max(0, exp)) * 100)}%` }]}>
                  <Fill color="#86B03C">
                    <Defs>
                      <LinearGradient id="xpg" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor="#C4E07A" />
                        <Stop offset="0.55" stopColor="#86B03C" />
                        <Stop offset="1" stopColor="#5F8628" />
                      </LinearGradient>
                    </Defs>
                    <Rect x={0} y={0} width={100} height={100} fill="url(#xpg)" />
                  </Fill>
                </View>
              </View>
            </View>
          </View>
        </View>
        <View style={s.coin} accessibilityRole="text" accessibilityLabel={`持っているコイン ${coins}`}>
          <View style={s.coinIco}>
            <Emblem name="coin" size={36} />
          </View>
          <Text style={s.coinT}>{coins.toLocaleString('ja-JP')}</Text>
        </View>
      </View>
    </View>
  );
}

/* ---------- お知らせの札（横にめくる） ---------- */
export type Notice = { key: string; title: string; sub: ReactNode; color: string; icon: EmblemName; label: string; onPress: () => void };
export function NoticeCards({ items, style }: { items: Notice[]; style?: StyleProp<ViewStyle> }) {
  const [page, setPage] = useState(0);
  const W = 224;
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / (W + 10)));
  return (
    <View style={[{ width: W }, style]}>
      <ScrollView horizontal pagingEnabled={false} snapToInterval={W + 10} decelerationRate="fast" showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onEnd} contentContainerStyle={{ gap: 10 }}>
        {items.map((n) => (
          <Pressable key={n.key} onPress={n.onPress} accessibilityRole="button" accessibilityLabel={n.label} style={({ pressed }) => [s.card, { width: W, backgroundColor: n.color }, pressed && { opacity: 0.85 }]}>
            <Fill>
              <Defs>
                <RadialGradient id={`ng${n.key}`} cx="0.17" cy="0.6" rx="0.28" ry="1">
                  <Stop offset="0" stopColor="#fff" stopOpacity={0.35} />
                  <Stop offset="1" stopColor="#fff" stopOpacity={0} />
                </RadialGradient>
                <LinearGradient id={`nd${n.key}`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0.55" stopColor="#000" stopOpacity={0} />
                  <Stop offset="1" stopColor="#000" stopOpacity={0.22} />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={100} height={100} fill={`url(#ng${n.key})`} />
              <Rect x={0} y={0} width={100} height={100} fill={`url(#nd${n.key})`} />
            </Fill>
            <View style={s.cardPic}>
              <Emblem name={n.icon} size={50} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.cardH} numberOfLines={1} adjustsFontSizeToFit>
                {n.title}
              </Text>
              <Text style={s.cardS} numberOfLines={1}>
                {n.sub}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      {items.length > 1 ? (
        <View style={s.dots} pointerEvents="none">
          {items.map((n, i) => (
            <View key={n.key} style={[s.dot, i === page && s.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/* ---------- 右上のメニュー（押すと下に開く） ---------- */
export type MenuItem = { key: string; label: string; icon: EmblemName; badge?: number; onPress: () => void };
export function MenuButton({ items, style }: { items: MenuItem[]; style?: StyleProp<ViewStyle> }) {
  const [open, setOpen] = useState(false);
  const total = items.reduce((a, b) => a + (b.badge ?? 0), 0);
  return (
    <View style={[{ alignItems: 'center', gap: 9 }, style]}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityLabel="メニュー" accessibilityState={{ expanded: open }} style={({ pressed }) => [s.sq, { width: 58, height: 58 }, pressed && { transform: [{ translateY: 2 }] }]}>
        <View style={[s.sqIn, { gap: 1 }]}>
          <Emblem name="menu" size={27} />
          <Text style={[s.label, { fontSize: 12 }]}>メニュー</Text>
        </View>
        {!open ? <Badge n={total} style={{ top: -7, right: -7 }} /> : null}
      </Pressable>
      {open ? (
        <View style={s.menuList}>
          {items.map((m) => (
            <Pressable
              key={m.key}
              onPress={() => {
                setOpen(false);
                m.onPress();
              }}
              accessibilityRole="button"
              accessibilityLabel={m.badge ? `${m.label}（${m.badge}件）` : m.label}
              style={({ pressed }) => [s.menuItem, pressed && { transform: [{ translateY: 2 }] }]}>
              <Emblem name={m.icon} size={40} />
              <Text style={[s.label, { fontSize: m.label.length > 4 ? 11 : 12 }]}>{m.label}</Text>
              <Badge n={m.badge ?? 0} style={{ top: -2, right: 0 }} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/* ---------- 地図の道具（小さな丸） ---------- */
export function MapTool({ icon, label, onPress, on }: { icon: EmblemName; label: string; onPress: () => void; on?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [s.tool, on && s.toolOn, pressed && { transform: [{ translateY: 2 }] }]}>
      <View style={s.toolIn}>
        <Emblem name={icon} size={32} />
      </View>
    </Pressable>
  );
}

/* ---------- 下の帯 ---------- */
export type NavItem = { key: string; label: string; icon: EmblemName; badge?: number; wide?: boolean; onPress: () => void };
export function BottomNav({ insetBottom, left, right, onRun }: { insetBottom: number; left: NavItem[]; right: NavItem[]; onRun: () => void }) {
  const item = (n: NavItem) => (
    <Pressable key={n.key} onPress={n.onPress} accessibilityRole="button" accessibilityLabel={n.badge ? `${n.label}（${n.badge}）` : n.label} style={({ pressed }) => [s.navItem, n.wide && { flex: 1.1 }, pressed && { transform: [{ translateY: 2 }] }]}>
      <View style={{ marginBottom: -3 }}>
        <Emblem name={n.icon} size={54} />
        <Badge n={n.badge ?? 0} style={{ top: -7, right: -12 }} />
      </View>
      <Text style={[s.label, s.navLabel, n.label.length > 4 && { fontSize: 12 }]} numberOfLines={1}>
        {n.label}
      </Text>
    </Pressable>
  );
  return (
    <View style={[s.nav, { paddingBottom: navPad(insetBottom) }]}>
      <BandFill id="navband" />
      {left.map(item)}
      <Pressable onPress={onRun} accessibilityRole="button" accessibilityLabel="走る" style={({ pressed }) => [s.runOuter, pressed && { transform: [{ translateY: 2 }] }]}>
        <View style={s.runGold}>
          <View style={s.run}>
            <Fill color="#4E3D33">
              <Defs>
                <RadialGradient id="rung" cx="50%" cy="35%" r="65%">
                  <Stop offset="0" stopColor="#6E5747" />
                  <Stop offset="1" stopColor="#3A2D25" />
                </RadialGradient>
              </Defs>
              <Rect x={0} y={0} width={100} height={100} fill="url(#rung)" />
            </Fill>
            <View style={s.runRing} pointerEvents="none" />
            <View style={{ zIndex: 1 }}>
              <Emblem name="boot" size={80} />
            </View>
          </View>
        </View>
      </Pressable>
      {right.map(item)}
    </View>
  );
}

/** 下の帯の下の余白。iPhone の下の黒い棒に少しかかってよいので、できるだけ下に寄せる */
const navPad = (insetBottom: number) => Math.max(insetBottom - 22, 6);
/** 下の帯の高さ（走るのメダルのはみ出しは含まない） */
export const navHeight = (insetBottom: number) => 7 + 74 + navPad(insetBottom) + 3;
/** 上の帯の高さ */
export const topHeight = (insetTop: number) => insetTop + 62 + 3;

const s = StyleSheet.create({
  badge: { position: 'absolute', minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, backgroundColor: C.red, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontFamily: Fonts.num, fontSize: 12, lineHeight: 15, color: '#fff' },
  label: { ...headFont, color: C.paper, textShadowColor: C.ink, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },

  top: { borderBottomWidth: 3, borderColor: C.edge, shadowColor: '#2a1a10', shadowOpacity: 0.35, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, elevation: 6, overflow: 'visible' },
  topRow: { height: 62, flexDirection: 'row', alignItems: 'center', paddingLeft: 17, paddingRight: 8, paddingBottom: 6 },
  face: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#EAD7AE' },
  faceImg: { width: 48, height: 48, borderRadius: 24 },
  faceFrame: { position: 'absolute', left: -8, top: -8, width: 64, height: 64 },
  lv: { position: 'absolute', bottom: -8, alignSelf: 'center', minWidth: 36, height: 17, paddingHorizontal: 5, borderRadius: 3, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  lvT: { fontFamily: Fonts.num, fontSize: 14, lineHeight: 17 },
  lvShadowDark: { textShadowColor: '#3a1c0a', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  lvShadowLight: { textShadowColor: 'rgba(255,255,255,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  who: { marginLeft: 19, width: 160, gap: 5 },
  name: { fontSize: 15, lineHeight: 18, fontWeight: '700', color: C.paper },
  xp: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  xpT: { fontFamily: Fonts.num, fontSize: 12, lineHeight: 14, color: C.paper },
  xpRing: { flex: 1, borderRadius: 8.5, borderWidth: 1.5, borderColor: C.gold },
  xpBar: { height: 14, borderRadius: 7, borderWidth: 2, borderColor: C.ink, backgroundColor: '#241A15', overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: 4, overflow: 'hidden' },
  coin: { marginLeft: 'auto', marginTop: 8, height: 28, borderRadius: 14, paddingLeft: 29, paddingRight: 11, backgroundColor: '#2F2620', borderWidth: 1.5, borderColor: '#8E6424', justifyContent: 'center' },
  coinIco: { position: 'absolute', left: -10, top: -6 },
  coinT: { fontFamily: Fonts.num, fontSize: 16, color: C.paper },

  card: { height: 60, borderRadius: 4, borderWidth: 2, borderColor: C.plateEdge, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingRight: 8, shadowColor: '#2a1a10', shadowOpacity: 0.25, shadowRadius: 3, shadowOffset: { width: 0, height: 2 } },
  cardPic: { width: 76, alignItems: 'center', justifyContent: 'center' },
  cardH: { ...headFont, fontSize: 17, lineHeight: 21, color: '#fff', textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  cardS: { fontSize: 12, fontWeight: '700', color: '#fff' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(62,44,32,0.5)', borderWidth: 1, borderColor: '#fff' },
  dotOn: { backgroundColor: '#fff', borderColor: C.ink },

  sq: { borderRadius: 5, borderWidth: 2.5, borderColor: C.plateEdge, backgroundColor: C.plate, shadowColor: '#2a1a10', shadowOpacity: 0.4, shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  sqIn: { flex: 1, borderRadius: 3, borderWidth: 1.5, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  menuList: { backgroundColor: C.plate, borderWidth: 2, borderColor: C.plateEdge, borderRadius: 6, paddingTop: 4, paddingBottom: 6, paddingHorizontal: 2, gap: 2, shadowColor: '#2a1a10', shadowOpacity: 0.35, shadowRadius: 4, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  menuItem: { width: 58, height: 62, alignItems: 'center', justifyContent: 'center', gap: 1 },

  tool: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: C.plateEdge, backgroundColor: C.plate, shadowColor: '#2a1a10', shadowOpacity: 0.4, shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  toolOn: { borderColor: '#4FA3F7' },
  toolIn: { flex: 1, borderRadius: 19, borderWidth: 1.5, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },

  nav: { flexDirection: 'row', alignItems: 'flex-end', paddingTop: 7, paddingHorizontal: 8, borderTopWidth: 3, borderColor: C.edge, shadowColor: '#2a1a10', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: -3 }, elevation: 8 },
  navItem: { flex: 1, height: 74, alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  navLabel: { fontSize: 14, lineHeight: 18 },
  runOuter: { width: 118, height: 118, marginTop: -47, marginBottom: -4, borderRadius: 59, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', shadowColor: '#1a100a', shadowOpacity: 0.45, shadowRadius: 7, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
  runGold: { width: 112, height: 112, borderRadius: 56, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  run: { width: 104, height: 104, borderRadius: 52, borderWidth: 3, borderColor: C.plateEdge, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  runRing: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 52, borderWidth: 2.5, borderColor: C.goldLight },
});
