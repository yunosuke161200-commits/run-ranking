import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <RootStack />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootStack() {
  const { session, demo } = useAuth();
  const ready = session !== undefined;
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
        <Stack.Screen name="settings" options={{ headerShown: true, title: '設定', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="admin" options={{ headerShown: true, title: '', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="boss/index" options={{ headerShown: true, title: '遠征', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="boss/[id]" options={{ headerShown: true, title: '', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
        <Stack.Screen name="boss/challenge/[id]" options={{ headerShown: true, title: 'ボス戦', headerBackTitle: '戻る', headerTintColor: Colors.brand }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
