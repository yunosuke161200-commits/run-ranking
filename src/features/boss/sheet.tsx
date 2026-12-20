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
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.12)' },
  sheet: {
    maxHeight: '88%', backgroundColor: 'rgba(255,255,255,0.96)', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    borderTopWidth: 1.5, borderColor: '#C9C9C9', width: '100%', maxWidth: 520, alignSelf: 'center',
  },
  grab: { width: 40, height: 5, borderRadius: 9, backgroundColor: '#D0D0D0', alignSelf: 'center', marginTop: 8, marginBottom: 4 },
  content: { paddingHorizontal: 16, paddingTop: 8 },
});
