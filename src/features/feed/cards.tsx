import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { fmtDuration, fmtKm, fmtPace, fmtWhen } from '@/components/ui';
import { cardColorOf, Colors, FontSize, Fonts, tabular } from '@/constants/theme';
import type { FeedItem, Geo } from '@/features/activity/data';
import { MapLines, RouteSketch } from '@/features/activity/route-map';
import { runTitle } from '@/features/profile/profile-screen';

import type { Course, FeaturedTeam, SuggestedRunner } from './data';

const PAD = 16;

/** 見出し＋横スクロールの列 */
export function Shelf({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children: ReactNode }) {
  return (
    <View style={styles.shelf}>
      <View style={styles.shelfHead}>
        <Text style={styles.shelfTitle} accessibilityRole="header">
          {title}
        </Text>
        {action ? (
          <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
            <Text style={styles.shelfAction}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} decelerationRate="fast">
        {children}
      </ScrollView>
    </View>
  );
}

function HeartIcon({ filled, color }: { filled: boolean; color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill={filled ? color : 'none'} stroke={color} strokeWidth={2.4} strokeLinejoin="round">
      <Path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6C19 16.5 12 21 12 21z" />
    </Svg>
  );
}

/** ランの正方形カード：上が地図、下が記録。カードの下に名前とチーム名。ボスと戦った記録は金の縁・リボン・紋章で飾る */
export function RunCard({ f, onPress, onLike }: { f: FeedItem; onPress: () => void; onLike: () => void }) {
  const S = 240;
  const b = f.boss;
  const won = !!b && (b.status === 'defeated' || !!b.raid_defeated);
  const title = b
    ? b.status === 'defeated' ? `${b.name}を撃破` : `${b.name}に${Math.round(b.damage ?? 0)}ダメージ`
    : runTitle(f.started_at, f.distance_m, f.elevation_gain_m);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${f.nickname}の${title} ${fmtKm(f.distance_m)}キロ`}
      style={({ pressed }) => [{ width: S }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
      <View style={[styles.run, { width: S, height: S, backgroundColor: cardColorOf(f.id) }]}>
        <View style={{ height: 134 }}>
          <MapLines width={S} height={134} />
          {b ? <Emblem /> : null}
          <View style={{ position: 'absolute', top: 24 }}>
            <RouteSketch route={f.route} width={S} height={82} pad={22} />
          </View>
          {b ? (
            <View style={styles.ribbonRow}>
              <View style={styles.ribbon}>
                <Swords />
                <Text style={styles.ribbonText}>{b.status === 'defeated' ? 'ボス討伐' : 'ボス戦に参加'}</Text>
              </View>
              <Text style={[styles.when, { position: 'relative', top: 0, left: 0 }]}>{fmtWhen(f.started_at)}</Text>
            </View>
          ) : (
            <Text style={styles.when}>{fmtWhen(f.started_at)}</Text>
          )}
          {f.first_run ? <Text style={styles.first}>はじめてのラン</Text> : null}
          <Text style={[styles.runTitle, b && { right: 56 }]} numberOfLines={1}>
            {title}
          </Text>
          <Pressable
            onPress={onLike}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityState={{ selected: f.liked }}
            accessibilityLabel={`いいね ${f.likes}件`}
            style={styles.like}>
            <HeartIcon filled={f.liked} color="#FFFFFF" />
            <Text style={[styles.likeText, tabular]}>{f.likes}</Text>
          </Pressable>
        </View>
        <View style={styles.stats}>
          <Stat label="距離" value={fmtKm(f.distance_m)} unit="km" />
          <Stat label="時間" value={fmtDuration(f.duration_s)} />
          <Stat label="平均ペース" value={fmtPace(f.duration_s, f.distance_m)} unit="/km" />
          <Stat label="獲得標高" value={String(Math.round(f.elevation_gain_m))} unit="m" />
        </View>
        {b ? <View pointerEvents="none" style={styles.goldEdge} /> : null}
      </View>
      <Text style={styles.who} numberOfLines={1}>
        {f.nickname}
      </Text>
      <Text style={styles.sub} numberOfLines={1}>
        {f.team ?? 'フォロー中'}
      </Text>
      {b ? (
        <Text style={styles.loot} numberOfLines={1}>
          {b.status === 'defeated' && b.item
            ? `★ ${b.item} ★${b.stars ?? 1} を入手`
            : won
              ? 'チームで撃破しました'
              : b.mode === 'solo'
                ? 'あと少しで倒せそう'
                : 'チームで撃破まであと少し'}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** うしろに薄く出す紋章（丸に交差した剣） */
function Emblem() {
  return (
    <Svg width={170} height={170} viewBox="0 0 100 100" style={{ position: 'absolute', right: -30, top: -26, opacity: 0.2 }}>
      <Circle cx={50} cy={50} r={46} fill="none" stroke={Colors.gold} strokeWidth={4} />
      <Circle cx={50} cy={50} r={38} fill="none" stroke={Colors.gold} strokeWidth={1.5} />
      <Path d="M30 70L66 34M62 30l8 8M34 66l-6 6M26 64l10 10" stroke={Colors.gold} strokeWidth={5} strokeLinecap="round" />
      <Path d="M70 70L34 34M38 30l-8 8M66 66l6 6M74 64L64 74" stroke={Colors.gold} strokeWidth={5} strokeLinecap="round" />
    </Svg>
  );
}

function Swords() {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="#000000" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M5 19L17 7M15 5l4 4M7 17l-2 2M4 16l4 4" />
    </Svg>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, tabular]} numberOfLines={1}>
        {value}
        {unit ? <Text style={styles.statUnit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

/** 丸いアイコンの人（おすすめのランナー、新しく入った仲間） */
export function PersonCard({
  name, colorIndex, url, reason, button, buttonOn, onButton, onPress,
}: {
  name: string; colorIndex: number; url: string | null; reason: string; button: string; buttonOn?: boolean; onButton: () => void; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${name}、${reason}`} style={{ width: 128 }}>
      <Avatar name={name} size={128} colorIndex={colorIndex} url={url} />
      <Text style={styles.who} numberOfLines={1}>
        {name}
      </Text>
      <Text style={[styles.sub, { minHeight: 34 }]} numberOfLines={2}>
        {reason}
      </Text>
      <Pressable
        onPress={onButton}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityState={{ selected: !!buttonOn }}
        style={[styles.pill, buttonOn && { borderColor: Colors.brand }]}>
        <Text style={[styles.pillText, buttonOn && { color: Colors.brand }]}>{button}</Text>
      </Pressable>
    </Pressable>
  );
}

/** 正方形のタイル（チーム・コース・区間王）。名前は左下 */
function Tile({ size, color, top, name, children }: { size: number; color: string; top?: string; name: string; children?: ReactNode }) {
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: color }]}>
      {children}
      {top ? <Text style={styles.tileTop}>{top}</Text> : null}
      <Text style={styles.tileName} numberOfLines={2}>
        {name}
      </Text>
    </View>
  );
}

export function TeamTile({ t, onPress }: { t: FeaturedTeam; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width: 168 }, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${t.name}、${t.members}人、${t.trend}`}>
      <Tile size={168} color={cardColorOf(t.id + 'team')} name={t.name}>
        <Text style={styles.bigInitial}>{t.name[0]}</Text>
        <Text style={styles.tag}>{t.tag}</Text>
      </Tile>
      <Text style={styles.sub} numberOfLines={1}>
        <Text style={{ color: Colors.text, fontWeight: '600' }}>{t.members}人</Text>・{t.trend}
      </Text>
    </Pressable>
  );
}

function SketchArea({ route, size }: { route: Geo; size: number }) {
  return (
    <>
      <MapLines width={size} height={size} />
      <View style={{ position: 'absolute', top: 26 }}>
        <RouteSketch route={route} width={size} height={size * 0.5} pad={18} />
      </View>
    </>
  );
}

export function CourseTile({ c, onPress }: { c: Course; onPress: () => void }) {
  const km = c.distance_m >= 1000 ? `${(c.distance_m / 1000).toFixed(1)}km` : `${Math.round(c.distance_m)}m`;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width: 168 }, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${c.name}、${km}、最近${c.runners}人が走りました`}>
      <Tile size={168} color={cardColorOf(c.id + 'course')} top={km} name={c.name}>
        <SketchArea route={c.route} size={168} />
      </Tile>
      <Text style={styles.sub} numberOfLines={1}>
        {c.runners > 0 ? `今月 ${c.runners}人が走りました` : c.league_name}
      </Text>
    </Pressable>
  );
}

export function KingTile({ id, name, king, time, route, onPress }: { id: string; name: string; king: string | null; time: number | null; route: Geo; onPress: () => void }) {
  const t = time ? `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}` : '';
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width: 150 }, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${name}、区間王 ${king ?? 'まだいません'} ${t}`}>
      <Tile size={150} color={cardColorOf(id + 'king')} top={t ? `区間王タイム ${t}` : 'まだ区間王はいません'} name={name}>
        <SketchArea route={route} size={150} />
      </Tile>
      <Text style={styles.sub} numberOfLines={1}>
        区間王 <Text style={{ color: Colors.text, fontWeight: '600' }}>{king ?? '―'}</Text>
      </Text>
    </Pressable>
  );
}

export function EventCard({ id, md, sub, title, going, onToggle }: { id: string; md: string; sub: string; title: string; going: boolean; onToggle: () => void }) {
  return (
    <View style={[styles.event, { backgroundColor: cardColorOf(id + 'event') }]} accessible accessibilityLabel={`${md} ${sub} ${title}`}>
      <Text style={[styles.eventDate, tabular]}>{md}</Text>
      <Text style={styles.eventSub}>{sub}</Text>
      <Text style={styles.eventTitle} numberOfLines={1}>
        {title}
      </Text>
      <Pressable onPress={onToggle} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: going }} style={styles.go}>
        <Text style={styles.goText}>{going ? '参加予定 ✓' : '参加する'}</Text>
      </Pressable>
    </View>
  );
}

export const CHIP_H = 32;

const styles = StyleSheet.create({
  shelf: { gap: 12 },
  shelfHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: PAD },
  shelfTitle: { fontSize: 22, fontWeight: '700', color: Colors.text, letterSpacing: -0.3 },
  shelfAction: { fontSize: FontSize.small, fontWeight: '600', color: Colors.textMuted },
  row: { paddingHorizontal: PAD, gap: 14 },

  run: { borderRadius: 8, overflow: 'hidden' },
  when: { position: 'absolute', top: 10, left: 12, fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  first: { position: 'absolute', top: 8, right: 10, fontSize: 11, fontWeight: '800', color: '#000000', backgroundColor: '#FFFFFF', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4, overflow: 'hidden' },
  runTitle: { position: 'absolute', left: 12, bottom: 8, fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  ribbonRow: { position: 'absolute', top: 8, left: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  ribbon: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.gold, borderRadius: 999, paddingLeft: 7, paddingRight: 9, paddingVertical: 3 },
  ribbonText: { fontSize: 11, fontWeight: '800', color: '#000000' },
  goldEdge: { ...StyleSheet.absoluteFill, borderRadius: 8, borderWidth: 2, borderColor: Colors.gold },
  loot: { marginTop: 3, fontSize: 12, fontWeight: '700', color: Colors.gold },
  like: { position: 'absolute', right: 12, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 4 },
  likeText: { fontSize: 12, color: 'rgba(255,255,255,0.9)', fontFamily: Fonts.numMedium },
  stats: { flex: 1, backgroundColor: 'rgba(0,0,0,0.22)', flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 10, rowGap: 6 },
  stat: { width: '50%', gap: 1 },
  statLabel: { fontSize: 10, fontWeight: '500', color: 'rgba(255,255,255,0.72)' },
  statValue: { fontSize: 18, color: '#FFFFFF' },
  statUnit: { fontSize: 11, color: 'rgba(255,255,255,0.75)', fontFamily: Fonts.numMedium },
  who: { marginTop: 9, fontSize: 14, fontWeight: '600', color: Colors.text },
  sub: { marginTop: 3, fontSize: 13, color: Colors.textMuted, lineHeight: 17 },

  pill: { marginTop: 8, alignSelf: 'flex-start', height: 30, paddingHorizontal: 14, borderRadius: 15, borderWidth: 1, borderColor: '#7C7C7C', justifyContent: 'center' },
  pillText: { fontSize: 12, fontWeight: '600', color: Colors.text },

  tile: { borderRadius: 8, overflow: 'hidden' },
  tileTop: { position: 'absolute', top: 10, left: 12, fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  tileName: { position: 'absolute', left: 12, right: 10, bottom: 10, fontSize: 17, fontWeight: '700', color: '#FFFFFF', lineHeight: 21, letterSpacing: -0.3 },
  bigInitial: { position: 'absolute', right: -8, top: -18, fontSize: 124, fontWeight: '800', color: 'rgba(0,0,0,0.18)' },
  tag: { position: 'absolute', top: 10, left: 12, fontSize: 11, fontWeight: '700', color: '#FFFFFF', backgroundColor: '#000000', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4, overflow: 'hidden' },

  event: { width: 280, height: 120, borderRadius: 8, padding: 14 },
  eventDate: { fontSize: 28, color: '#FFFFFF', letterSpacing: -0.5 },
  eventSub: { marginTop: 2, fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  eventTitle: { position: 'absolute', left: 14, right: 90, bottom: 13, fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  go: { position: 'absolute', right: 12, bottom: 10, height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#FFFFFF', justifyContent: 'center' },
  goText: { fontSize: 13, fontWeight: '600', color: Colors.onBrand },
});
