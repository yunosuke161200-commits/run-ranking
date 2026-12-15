import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, FontSize, Radius, Space } from '@/constants/theme';

export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type Dialog = { title: string; body?: string; buttons: DialogButton[] };

let push: ((d: Dialog) => void) | null = null;
const queue: Dialog[] = [];

/**
 * 確認や知らせの小窓。Alert.alertと同じ形で呼べる。
 * OS標準のAlertはWebで出ないので、アプリ内で描いてどの端末でも同じ見た目にする。
 */
export function showDialog(title: string, body?: string, buttons?: DialogButton[]) {
  const d = { title, body, buttons: buttons?.length ? buttons : [{ text: 'OK' }] };
  if (push) push(d);
  else queue.push(d);
}

/** ルートに1つ置く */
export function DialogHost() {
  const [list, setList] = useState<Dialog[]>([]);
  useEffect(() => {
    push = (d) => setList((l) => [...l, d]);
    if (queue.length) setList((l) => [...l, ...queue.splice(0)]);
    return () => {
      push = null;
    };
  }, []);
  const d = list[0];
  const close = (b?: DialogButton) => {
    setList((l) => l.slice(1));
    b?.onPress?.();
  };
  const cancel = d?.buttons.find((b) => b.style === 'cancel');
  // ボタンが3つ以上、または長いときは縦に並べる
  const vertical = !!d && (d.buttons.length > 2 || d.buttons.some((b) => b.text.length > 8));
  return (
    <Modal visible={!!d} transparent animationType="fade" onRequestClose={() => close(cancel)} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={() => cancel && close(cancel)} accessibilityLabel="閉じる">
        {d ? (
          <Pressable style={styles.box} accessibilityRole="alert" onPress={() => {}}>
            <Text style={styles.title} accessibilityRole="header">
              {d.title}
            </Text>
            {d.body ? <Text style={styles.body}>{d.body}</Text> : null}
            <View style={[styles.buttons, vertical && { flexDirection: 'column-reverse' }]}>
              {d.buttons.map((b, i) => {
                const primary = b.style !== 'cancel' && i === d.buttons.length - 1;
                const danger = b.style === 'destructive';
                return (
                  <Pressable
                    key={i}
                    onPress={() => close(b)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.btn,
                      !vertical && { flex: 1 },
                      primary ? { backgroundColor: danger ? Colors.down : Colors.brand } : { backgroundColor: Colors.background },
                      pressed && { opacity: 0.7 },
                    ]}>
                    <Text style={[styles.btnText, { color: primary ? Colors.onBrand : danger ? Colors.down : Colors.text }]}>{b.text}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(22,32,31,0.45)', alignItems: 'center', justifyContent: 'center', padding: Space.xl },
  box: { width: '100%', maxWidth: 340, backgroundColor: Colors.card, borderRadius: 20, padding: 20, gap: 10 },
  title: { fontSize: FontSize.h3, fontWeight: '900', color: Colors.text },
  body: { fontSize: FontSize.body, color: Colors.textSub, lineHeight: 22 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 8 },
  btn: { minHeight: 44, borderRadius: Radius.button, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  btnText: { fontSize: FontSize.body, fontWeight: '800' },
});
