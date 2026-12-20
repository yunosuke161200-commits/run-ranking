import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Btn, Win } from '@/components/gui';
import { Colors, Line } from '@/constants/theme';
import { loadTitleWords, setTitle, type TitleWord } from '@/features/profile/gear';
import { useAsync } from '@/lib/use-async';

/** 二つ名をえらぶ（W-32）。前の言葉＋後ろの言葉。まだの言葉は「？？？」で、押すと手に入れ方が出る */
export default function TitleWindow() {
  const { data, error } = useAsync(loadTitleWords, []);
  const [pre, setPre] = useState<string | null>(null);
  const [post, setPost] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState(false);
  useEffect(() => {
    if (!data) return;
    setPre(data.pre);
    setPost(data.post);
  }, [data]);

  const word = (id: string | null) => data?.words.find((w) => w.id === id)?.word ?? '';
  const preview = pre && post ? word(pre) + word(post) : '二つ名なし';
  const save = async (clear?: boolean) => {
    setBusy(true);
    setFail(false);
    try {
      await setTitle(clear ? null : pre, clear ? null : post);
      router.back();
    } catch {
      setFail(true);
      setBusy(false);
    }
  };

  return (
    <Win
      title="二つ名をえらぶ"
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn label="外す" onPress={() => save(true)} disabled={busy || !data} style={{ flex: 1 }} />
          <Btn pri label={busy ? '保存中…' : '決定'} onPress={() => save()} disabled={busy || !pre || !post} style={{ flex: 1.6 }} />
        </View>
      }>
      {error ? <Text style={s.note}>読み込めませんでした。</Text> : !data ? <ActivityIndicator color={Colors.text} style={{ marginTop: 24 }} /> : null}
      {data ? (
        <>
          <View style={{ alignItems: 'center', paddingVertical: 6 }}>
            <View style={s.ttl}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }} accessibilityLiveRegion="polite">
                {preview}
              </Text>
            </View>
          </View>
          {fail ? <Text style={[s.note, { color: Colors.down }]}>付けられませんでした。もう一度ためしてください。</Text> : null}
          <Chips label="前の言葉" words={data.words.filter((w) => w.part === 'pre')} value={pre} onChange={setPre} onLocked={setHint} />
          <Chips label="後ろの言葉" words={data.words.filter((w) => w.part === 'post')} value={post} onChange={setPost} onLocked={setHint} />
          <Text style={[s.note, { marginTop: 12 }]}>{hint ? `手に入れ方：${hint}` : '言葉は、走った回数やボスの撃破、チームの活躍で増えていきます。'}</Text>
        </>
      ) : null}
    </Win>
  );
}

function Chips({ label, words, value, onChange, onLocked }: { label: string; words: TitleWord[]; value: string | null; onChange: (id: string) => void; onLocked: (hint: string) => void }) {
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.textSub, marginBottom: 8 }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {words.map((w) => {
          const on = w.id === value;
          return (
            <Pressable
              key={w.id}
              onPress={() => (w.unlocked ? onChange(w.id) : onLocked(w.hint))}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled: !w.unlocked }}
              accessibilityLabel={w.unlocked ? w.word : `まだの言葉。${w.hint}`}
              style={[s.chip, on && { backgroundColor: Colors.text, borderColor: Colors.text }, !w.unlocked && { opacity: 0.45 }]}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: on ? '#fff' : Colors.text }}>{w.unlocked ? w.word : '？？？'}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  note: { fontSize: 12, color: Colors.textSub, lineHeight: 18 },
  ttl: { borderWidth: Line, borderColor: Colors.text, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 4, backgroundColor: '#fff' },
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: Line, borderColor: Colors.line, backgroundColor: '#fff', justifyContent: 'center' },
});
