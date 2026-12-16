import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** 下から出てくるシート。外側を押すか、戻るで閉じる */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.root}>
        <Animated.View entering={FadeIn.duration(180)} style={StyleSheet.absoluteFill}>
          <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="閉じる" />
        </Animated.View>
        <Animated.View entering={SlideInDown.duration(240)} style={styles.sheet} accessibilityViewIsModal accessibilityLabel={label}>
          <View style={styles.grab} />
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]} bounces={false}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    maxHeight: '88%', backgroundColor: '#181818', borderTopLeftRadius: 22, borderTopRightRadius: 22,
    borderTopWidth: 1, borderColor: '#3A3A3A', width: '100%', maxWidth: 520, alignSelf: 'center',
  },
  grab: { width: 40, height: 5, borderRadius: 9, backgroundColor: '#3A3A3A', alignSelf: 'center', marginTop: 8, marginBottom: 4 },
  content: { paddingHorizontal: 16, paddingTop: 8 },
});
