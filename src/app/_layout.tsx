import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DialogHost } from '@/components/dialog';
import { Colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="light" />
          <RootStack />
          <DialogHost />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootStack() {
  const { session, demo } = useAuth();
  const [fontsLoaded, fontError] = useFonts({ Figtree_600SemiBold, Figtree_700Bold });
  const ready = session !== undefined && (fontsLoaded || !!fontError);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  const signedIn = demo || !!session;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
        headerStyle: { backgroundColor: Colors.background },
        headerTitleStyle: { color: Colors.text, fontWeight: '600' },
        headerShadowVisible: false,
      }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="notifications"
          options={{ headerShown: true, title: '通知', headerBackTitle: '戻る', headerTintColor: Colors.brand }}
        />
        <Stack.Screen
          name="results"
          options={{ headerShown: true, title: '過去の結果', headerBackTitle: '戻る', headerTintColor: Colors.brand }}
        />
        <Stack.Screen name="user/[id]" options={{ headerShown: true, title: '', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="activity/[id]" />
        <Stack.Screen name="join/[code]" options={{ headerShown: true, title: 'チームに参加', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="recap" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="welcome" options={{ headerShown: true, title: 'プロフィール', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="settings" options={{ headerShown: true, title: '設定', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="teams/index" options={{ headerShown: true, title: 'チーム', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="teams/[id]" options={{ headerShown: true, title: '', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="segment/[id]" options={{ headerShown: true, title: '区間', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="admin" options={{ headerShown: true, title: '管理者メニュー', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="boss/index" options={{ headerShown: true, title: 'あなたの強さ', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="boss/zukan" options={{ headerShown: true, title: 'ボス図鑑', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="missions" options={{ headerShown: true, title: 'ミッション', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="ranking" options={{ headerShown: true, title: 'ランキング', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="boss/[id]" options={{ headerShown: true, title: '', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="boss/challenge/[id]" options={{ headerShown: true, title: 'ボス戦', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
