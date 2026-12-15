import type { Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

type AuthState = {
  /** 読み込み中はundefined、未ログインはnull */
  session: Session | null | undefined;
  /** Supabase未設定（見本データで動かす） */
  demo: boolean;
};

const AuthContext = createContext<AuthState>({ session: undefined, demo: !supabase });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = client.auth.onAuthStateChange((_e, s) => setSession(s));
    // アプリが前に出ているときだけトークンを自動更新する
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
    return () => {
      sub.subscription.unsubscribe();
      appSub.remove();
    };
  }, []);

  return <AuthContext.Provider value={{ session, demo: !supabase }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** iPhoneの「Appleでサインイン」（OS標準の画面） */
export async function signInWithAppleNative() {
  if (!supabase) throw new Error('not_configured');
  const raw = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  const cred = await AppleAuthentication.signInAsync({
    requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME],
    nonce: hashed,
  });
  if (!cred.identityToken) throw new Error('no_token');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: raw });
  if (error) throw error;
}

/** ブラウザ経由のサインイン（Google、AndroidのApple） */
export async function signInWithBrowser(provider: 'google' | 'apple') {
  if (!supabase) throw new Error('not_configured');
  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return false;
  const code = new URL(res.url).searchParams.get('code');
  if (!code) throw new Error('no_code');
  const ex = await supabase.auth.exchangeCodeForSession(code);
  if (ex.error) throw ex.error;
  return true;
}

export async function signInWithApple() {
  if (Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync())) return signInWithAppleNative();
  return signInWithBrowser('apple');
}

export async function signOut() {
  await supabase?.auth.signOut();
}
