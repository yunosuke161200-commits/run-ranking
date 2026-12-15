import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { showDialog } from '@/components/dialog';
import { Card, PrimaryButton } from '@/components/ui';
import { AvatarColors, Colors, FontSize, Radius, Space, tabular } from '@/constants/theme';

import { loadProfile, updateMyProfile } from './data';

/** S-01 はじめの設定（ニックネームとアイコンの色）。設定からも開ける */
export function WelcomeScreen() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const isFirst = first === '1';
  const [name, setName] = useState('');
  const [color, setColor] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    loadProfile(null)
      .then((p) => {
        setName(p.name === 'ランナー' ? '' : p.name);
        setColor(p.avatar_color);
      })
      .catch(() => {});
  }, []);
  const trimmed = name.trim();
  const ok = trimmed.length >= 1 && trimmed.length <= 20;

  const save = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      await updateMyProfile({ nickname: trimmed, avatar_color: color, onboarded: true });
      if (isFirst) router.replace('/');
      else router.back();
    } catch {
      showDialog('保存できませんでした', 'しばらくしてからもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: Colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {isFirst ? (
          <View style={{ gap: 6 }}>
            <Text style={styles.h1} accessibilityRole="header">
              ようこそ
            </Text>
            <Text style={styles.lead}>仲間のランキングに出る名前と色を決めましょう。あとから変えられます。</Text>
          </View>
        ) : null}

        <Card style={{ gap: 14 }}>
          <Text style={styles.label}>ニックネーム</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="例：ゆう"
            placeholderTextColor={Colors.textFaint}
            maxLength={20}
            autoFocus={isFirst}
            style={styles.input}
            accessibilityLabel="ニックネーム"
          />
          <Text style={styles.hint}>本名でなくてOK。仲間が見てわかる名前がおすすめです（20文字まで）</Text>

          <Text style={[styles.label, { marginTop: 6 }]}>アイコンの色</Text>
          <View style={styles.colors}>
            {AvatarColors.map((c, i) => {
              const on = i === color;
              return (
                <Pressable
                  key={c}
                  onPress={() => setColor(i)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`色 ${i + 1}`}
                  style={[styles.color, { borderColor: on ? Colors.brand : 'transparent' }]}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c }} />
                </Pressable>
              );
            })}
          </View>
        </Card>

        <View style={{ gap: 8 }}>
          <Text style={styles.label}>ランキングではこう見えます</Text>
          <View style={styles.preview}>
            <Text style={[styles.rank, tabular]}>2</Text>
            <Avatar name={trimmed || '？'} size={40} colorIndex={color} ring={Colors.brand} />
            <Text style={styles.previewName} numberOfLines={1}>
              {trimmed || 'ニックネーム'}
            </Text>
            <Text style={[styles.previewVal, tabular]}>
              45.4<Text style={styles.unit}> km</Text>
            </Text>
          </View>
        </View>

        <PrimaryButton label={busy ? '保存中…' : isFirst ? 'はじめる' : '保存する'} onPress={save} disabled={!ok || busy} style={{ height: 50 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Space.l, paddingTop: Space.xl, gap: Space.l },
  h1: { fontSize: FontSize.h1, fontWeight: '900', color: Colors.text },
  lead: { fontSize: FontSize.body, color: Colors.textSub, lineHeight: 22 },
  label: { fontSize: FontSize.small, fontWeight: '800', color: Colors.textMuted },
  input: { height: 50, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line, paddingHorizontal: 14, fontSize: 17, fontWeight: '700', color: Colors.text, backgroundColor: Colors.card },
  hint: { fontSize: FontSize.tiny, color: Colors.textMuted, marginTop: -6 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  color: { width: 48, height: 48, borderRadius: 24, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.brandTint, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderColor: Colors.brand },
  rank: { width: 20, fontSize: FontSize.h3, fontWeight: '900', color: Colors.text, textAlign: 'center' },
  previewName: { flex: 1, fontSize: FontSize.body, fontWeight: '800', color: Colors.brand },
  previewVal: { fontSize: FontSize.h3, fontWeight: '800', color: Colors.text },
  unit: { fontSize: FontSize.tiny, color: Colors.textMuted },
});
