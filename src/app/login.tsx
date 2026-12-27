import * as AppleAuthentication from 'expo-apple-authentication';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Colors, FontSize, MinTouch, Radius, Space, headFont } from '@/constants/theme';
import { signInWithApple, signInWithBrowser } from '@/lib/auth';

function GoogleMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

/** S-00 ログイン（Appleでサインイン、Googleでサインイン） */
export default function Login() {
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'apple' | 'google') => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'apple') await signInWithApple();
      else await signInWithBrowser('google');
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code;
      if (code !== 'ERR_REQUEST_CANCELED') setError('サインインできませんでした。もう一度お試しください。');
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.hero}>
        <Image source={require('@/assets/images/icon.png')} style={styles.icon} accessibilityIgnoresInvertColors />
        <Text style={styles.title} accessibilityRole="header">
          ランキングラン
        </Text>
        <Text style={styles.lead}>走った距離で、仲間と毎週ゆるく競う。{'\n'}時計やスマホの記録がそのまま順位になります。</Text>
      </View>

      <View style={styles.actions}>
        {Platform.OS === 'ios' ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={Radius.button}
            style={styles.appleBtn}
            onPress={() => run('apple')}
          />
        ) : (
          <Pressable onPress={() => run('apple')} accessibilityRole="button" style={[styles.btn, styles.btnDark]} disabled={!!busy}>
            {busy === 'apple' ? <ActivityIndicator color={Colors.onBrand} /> : <Text style={[styles.btnText, { color: Colors.onBrand }]}> Appleでサインイン</Text>}
          </Pressable>
        )}
        <Pressable onPress={() => run('google')} accessibilityRole="button" style={[styles.btn, styles.btnLight]} disabled={!!busy}>
          {busy === 'google' ? (
            <ActivityIndicator color={Colors.text} />
          ) : (
            <>
              <GoogleMark />
              <Text style={styles.btnText}>Googleでサインイン</Text>
            </>
          )}
        </Pressable>
        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Text style={styles.terms}>続けると、利用規約とプライバシーポリシーに同意したものとみなします。健康データは順位の計算にだけ使い、広告には使いません。</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background, paddingHorizontal: Space.xl },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Space.l },
  icon: { width: 96, height: 96, borderRadius: 22 },
  title: { ...headFont, fontSize: FontSize.h1, color: Colors.text, letterSpacing: 0.5 },
  lead: { fontSize: FontSize.body, color: Colors.textSub, textAlign: 'center', lineHeight: 24 },
  actions: { gap: Space.m, paddingBottom: Space.xl },
  appleBtn: { height: 50, width: '100%' },
  btn: { height: 50, minHeight: MinTouch, borderRadius: Radius.button, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.s },
  btnDark: { backgroundColor: '#000000' },
  btnLight: { backgroundColor: Colors.card, borderWidth: 1.5, borderColor: Colors.line },
  btnText: { fontSize: 16, fontWeight: '700', color: Colors.text },
  error: { fontSize: FontSize.small, color: Colors.down, textAlign: 'center' },
  terms: { fontSize: FontSize.tiny, color: Colors.textMuted, textAlign: 'center', lineHeight: 16, marginTop: Space.xs },
});
