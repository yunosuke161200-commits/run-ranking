import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { showDialog } from '@/components/dialog';
import { Card, PrimaryButton } from '@/components/ui';
import { AvatarColors, Colors, FontSize, Radius, Space, tabular, headFont } from '@/constants/theme';

import { EXPERIENCES, type Experience, PACES, recommendTeams, saveProfileExtra } from '@/features/teams/data';
import { TeamBadges, TeamMark } from '@/features/teams/parts';
import { IconChevronRight } from '@/components/icons';
import { useAsync } from '@/lib/use-async';

import { loadProfile, updateMyProfile } from './data';
import { finishWelcome } from './onboarding';

/** S-01 はじめの設定（ニックネームとアイコンの色）。設定からも開ける */
export function WelcomeScreen() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const isFirst = first === '1';
  const [name, setName] = useState('');
  const [color, setColor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  // はじめの設定は、どの閉じ方でも「終わった」ことにする（ヘルスケアの許可や取り込みはこのあと）
  useEffect(() => (isFirst ? () => finishWelcome() : undefined), [isFirst]);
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
      if (isFirst) setStep(2);
      else router.back();
    } catch {
      showDialog('保存できませんでした', 'しばらくしてからもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  // はじめの設定の途中は、戻るボタンやスワイプで抜けられないようにする（各段の「あとで」で先へ進める）
  const lock = isFirst ? <Stack.Screen options={{ headerBackVisible: false, gestureEnabled: false }} /> : null;
  if (isFirst && step === 2)
    return (
      <>
        {lock}
        <AboutYou onDone={() => setStep(3)} />
      </>
    );
  if (isFirst && step === 3)
    return (
      <>
        {lock}
        <Suggest />
      </>
    );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: Colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {lock}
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
            // キーボードは入力欄をタップしたときだけ出す。右下の「完了」は、文字を入れると押せるようになる
            returnKeyType="done"
            enablesReturnKeyAutomatically
            enterKeyHint="done"
            submitBehavior="blurAndSubmit"
            onSubmitEditing={save}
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
            <Avatar name={trimmed || '？'} size={40} colorIndex={color} ring={Colors.brand} />
            <Text style={styles.previewName} numberOfLines={1}>
              {trimmed || 'ニックネーム'}
            </Text>
            {isFirst ? (
              <View style={styles.rookie}>
                <Text style={styles.rookieText}>新人</Text>
              </View>
            ) : null}
          </View>
          {isFirst ? <Text style={styles.hint2}>最初の4週間は順位ではなく「新人」として表示され、自分の伸びが見えます。</Text> : null}
        </View>

        <PrimaryButton label={busy ? '保存中…' : isFirst ? '次へ' : '保存する'} onPress={save} disabled={!ok || busy} style={{ height: 50 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** 2. 走歴・いつものペース・よく走る場所（合うチームを探すため） */
function AboutYou({ onDone }: { onDone: () => void }) {
  const [exp, setExp] = useState<Experience | null>(null);
  const [pace, setPace] = useState<number | null | undefined>(undefined);
  const [area, setArea] = useState('');
  const [busy, setBusy] = useState(false);
  const next = async () => {
    setBusy(true);
    try {
      await saveProfileExtra({ experience: exp, pace_s: pace ?? null, home_area: area.trim() || null });
    } catch {
      // 答えなくても使えるので、保存できなくても先へ進む
    } finally {
      setBusy(false);
      onDone();
    }
  };
  const Choice = <T,>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T | undefined; onChange: (v: T) => void }) => (
    <View style={styles.choices}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={String(it.key)} onPress={() => onChange(it.key)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.choice, on && styles.choiceOn]}>
            <Text style={[styles.choiceText, on && { color: Colors.onBrand }]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: Colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          <Text style={styles.step}>2 / 3</Text>
          <Text style={styles.h1} accessibilityRole="header">
            あなたのことを少しだけ
          </Text>
          <Text style={styles.lead}>一緒に走れそうなチームを探すのに使います。答えなくても大丈夫です。</Text>
        </View>
        <Card style={{ gap: 12 }}>
          <Text style={styles.label}>走りはじめてどれくらい？</Text>
          <Choice items={EXPERIENCES} value={exp ?? undefined} onChange={setExp} />
          <Text style={[styles.label, { marginTop: 6 }]}>いつものペースは？</Text>
          <Choice items={PACES} value={pace} onChange={setPace} />
          <Text style={[styles.label, { marginTop: 6 }]}>よく走る場所</Text>
          <TextInput value={area} onChangeText={setArea} placeholder="例：二子玉川、駒沢公園" placeholderTextColor={Colors.textFaint} maxLength={30} returnKeyType="done" enterKeyHint="done" enablesReturnKeyAutomatically style={styles.input} accessibilityLabel="よく走る場所" />
          <Text style={styles.hint}>ほかの人には見えません</Text>
        </Card>
        <PrimaryButton label={busy ? '保存中…' : '次へ'} onPress={next} disabled={busy} style={{ height: 50 }} />
        <Pressable onPress={onDone} accessibilityRole="button" style={{ alignItems: 'center', padding: 8 }}>
          <Text style={styles.skip}>あとで答える</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** 3. 合いそうなチームをすすめる */
function Suggest() {
  const q = useAsync(recommendTeams, []);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={{ gap: 6 }}>
        <Text style={styles.step}>3 / 3</Text>
        <Text style={styles.h1} accessibilityRole="header">
          一緒に走る仲間を見つけよう
        </Text>
        <Text style={styles.lead}>チームに入ると、仲間とのランキングや練習会が見られます。中身を見てから決められます。</Text>
      </View>
      {(q.data ?? []).map((t) => (
        <Pressable key={t.id} onPress={() => router.push({ pathname: '/teams/[id]', params: { id: t.id } })} accessibilityRole="button" style={styles.team}>
          <TeamMark id={t.id} name={t.name} size={52} />
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={styles.teamName} numberOfLines={1}>
              {t.name}
            </Text>
            <Text style={styles.hint} numberOfLines={1}>
              {[t.area, `${t.member_count}人`].filter(Boolean).join('・')}
            </Text>
            <TeamBadges t={t} showJoin={false} />
          </View>
          <IconChevronRight color={Colors.textMuted} />
        </Pressable>
      ))}
      <PrimaryButton label="ほかのチームも探す" onPress={() => router.push('/teams')} style={{ height: 50 }} />
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" style={{ alignItems: 'center', padding: 8 }}>
        <Text style={styles.skip}>あとで探す（ひとりで始める）</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  step: { fontSize: 12, fontWeight: '700', color: Colors.brand },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: '#2A2A2A', justifyContent: 'center' },
  choiceOn: { backgroundColor: Colors.brand },
  choiceText: { fontSize: 14, fontWeight: '600', color: Colors.text },
  skip: { fontSize: 14, fontWeight: '600', color: Colors.textMuted },
  team: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: 12, padding: 12 },
  teamName: { fontSize: 16, fontWeight: '700', color: Colors.text },
  rookie: { backgroundColor: Colors.brand, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  rookieText: { fontSize: 12, fontWeight: '800', color: Colors.onBrand },
  hint2: { fontSize: 12, color: Colors.textMuted, lineHeight: 18 },
  content: { padding: Space.l, paddingTop: Space.xl, gap: Space.l },
  h1: { ...headFont, fontSize: FontSize.h1, color: Colors.text },
  lead: { fontSize: FontSize.body, color: Colors.textSub, lineHeight: 22 },
  label: { fontSize: FontSize.small, fontWeight: '700', color: Colors.textMuted },
  input: { height: 50, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.line, paddingHorizontal: 14, fontSize: 17, fontWeight: '600', color: Colors.text, backgroundColor: Colors.card },
  hint: { fontSize: FontSize.tiny, color: Colors.textMuted, marginTop: -6 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  color: { width: 48, height: 48, borderRadius: 24, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.brandTint, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderColor: Colors.brand },
  rank: { width: 20, fontSize: FontSize.h3, fontWeight: '800', color: Colors.text, textAlign: 'center' },
  previewName: { flex: 1, fontSize: FontSize.body, fontWeight: '700', color: Colors.brand },
  previewVal: { fontSize: FontSize.h3, fontWeight: '700', color: Colors.text },
  unit: { fontSize: FontSize.tiny, color: Colors.textMuted },
});
