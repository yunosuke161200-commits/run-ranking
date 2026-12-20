import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { GIcon, Num } from '@/components/gui';
import { Colors, Line } from '@/constants/theme';

import { BONUS_REWARDS, bonusLabel, dayLabel, type InboxItem } from './data';

const DAYS = ['月', '火', '水', '木', '金', '土', '日'];

/** チェックの丸（黒地に白いチェック） */
function Done({ size }: { size: number }) {
  return (
    <View style={[s.stamp, { width: size, height: size, borderRadius: size / 2, backgroundColor: Colors.text, borderColor: Colors.text }]}>
      <Svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M5 12.5l4.5 4.5L19 7.5" />
      </Svg>
    </View>
  );
}

/**
 * 今週のログインボーナスの7つの丸（月〜日）。来た日は黒地にチェック、今日は太い線、
 * まだの日は報酬の数字（日曜は宝箱）。下に報酬の小さな文字。
 */
export function BonusWeek({ days, today, size = 36 }: { days: number[]; today: number; size?: number }) {
  const got = new Set(days);
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessibilityLabel={`今週${got.size}日ログイン`}>
      {DAYS.map((d, i) => {
        const wd = i + 1;
        const r = BONUS_REWARDS[i];
        const isToday = wd === today;
        // 今日の分は「受け取った日」としてチェックではなく太い線で見せる（モックと同じ）
        const on = got.has(wd) && !isToday;
        return (
          <View key={d} style={{ alignItems: 'center', gap: 4 }}>
            <Text style={{ fontSize: 11, color: isToday ? Colors.text : Colors.textSub, fontWeight: isToday ? '700' : '400' }}>{d}</Text>
            {on ? (
              <Done size={size} />
            ) : (
              <View style={[s.stamp, { width: size, height: size, borderRadius: size / 2 }, isToday && { borderColor: Colors.text, borderWidth: 2 }]}>
                {r.box ? (
                  <GIcon.box size={size * 0.45} color={isToday ? Colors.text : Colors.textSub} />
                ) : r.shards ? (
                  <Shard size={size * 0.45} color={isToday ? Colors.text : Colors.textSub} />
                ) : (
                  <Num style={{ fontSize: 12, color: isToday ? Colors.text : Colors.textSub }}>{r.points}</Num>
                )}
              </View>
            )}
            <Text style={{ fontSize: 9.5, color: Colors.textSub }}>{bonusLabel(r)}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** かけらの形（ひし形） */
export function Shard({ size = 16, color = Colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round">
      <Path d="M12 3l6 7-6 11-6-11zM6 10h12M12 3l-2 7 2 11 2-11z" />
    </Svg>
  );
}

function KindIcon({ kind }: { kind: InboxItem['kind'] }) {
  return (
    <View style={s.icon}>
      {kind === 'login_bonus' ? (
        <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.text }}>pt</Text>
      ) : kind === 'mission' ? (
        <GIcon.mission size={18} />
      ) : kind === 'ranking' ? (
        <GIcon.crown size={18} />
      ) : kind === 'boss' ? (
        <Shard size={18} />
      ) : (
        <GIcon.box size={18} />
      )}
    </View>
  );
}

/** 受け取りボックスの1行 */
export function InboxRow({ item, onPress }: { item: InboxItem; onPress?: () => void }) {
  const when = dayLabel(item.claimed_at ?? item.created_at);
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`${item.title}、${item.detail ?? ''}${onPress ? '、受け取る' : ''}`} style={s.row}>
      <KindIcon kind={item.kind} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: item.claimed_at ? Colors.textSub : Colors.text }} numberOfLines={1}>
          {item.title}
        </Text>
        {item.detail ? (
          <Text style={{ fontSize: 11, color: Colors.textSub, marginTop: 2 }} numberOfLines={1}>
            {item.detail}
          </Text>
        ) : null}
      </View>
      <Text style={{ fontSize: 11, color: Colors.textSub }}>{when}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  stamp: { borderWidth: Line, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  icon: { width: 40, height: 40, borderRadius: 10, borderWidth: Line, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.rule },
});
