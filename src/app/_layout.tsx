import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { RocknRollOne_400Regular } from '@expo-google-fonts/rocknroll-one/400Regular';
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
import '@/features/run/tracker'; // 画面を消している間の計測タスクを、起動時に登録する

/** ウィンドウで開く画面（src/components/gui.tsx の WINDOW_ROUTES と同じ並び） */
const WINDOWS = ['feed', 'team', 'ranking', 'missions', 'inbox', 'run', 'soon', 'bonus', 'gear', 'title', 'notifications', 'boss/zukan', 'boss/w/[id]', 'boss/challenge/[id]', 'settings'] as const;
const WINDOW_OPTIONS = {
  presentation: 'transparentModal',
  animation: 'fade',
  contentStyle: { backgroundColor: 'transparent' },
} as const;

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <RootStack />
          <DialogHost />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootStack() {
  const { session, demo } = useAuth();
  const [fontsLoaded, fontError] = useFonts({ Figtree_600SemiBold, Figtree_700Bold, RocknRollOne_400Regular });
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
        {/* 地図の上に重なるウィンドウ（後ろの地図が少し透けて見える） */}
        {WINDOWS.map((name) => (
          // ボスの窓は自分で下から出す動きを持っているので、画面の切り替えの動きは付けない（重ねると重く感じる）
          <Stack.Screen key={name} name={name} options={name === 'boss/w/[id]' ? { ...WINDOW_OPTIONS, animation: 'none' } : WINDOW_OPTIONS} />
        ))}
        <Stack.Screen name="me" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="results" options={{ headerShown: true, title: '過去の結果', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
        <Stack.Screen name="user/[id]" options={{ headerShown: true, title: '', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
        <Stack.Screen name="activity/[id]" />
        <Stack.Screen name="join/[code]" options={{ headerShown: true, title: 'チームに参加', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
        <Stack.Screen name="recap" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="play" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: true, title: 'プロフィール', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
        <Stack.Screen name="teams/index" options={{ headerShown: true, title: 'チーム', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
        <Stack.Screen name="teams/[id]" options={{ headerShown: true, title: '', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
        <Stack.Screen name="segment/[id]" options={{ headerShown: true, title: '区間', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
        <Stack.Screen name="admin" options={{ headerShown: true, title: '管理者メニュー', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
        <Stack.Screen name="boss/index" options={{ headerShown: true, title: 'あなたの強さ', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
        <Stack.Screen name="boss/[id]" options={{ headerShown: true, title: '', headerBackTitle: '戻る', headerTintColor: Colors.text }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
