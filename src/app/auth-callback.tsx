import { Redirect } from 'expo-router';

/** サインイン後にブラウザから戻ってくる先。処理は lib/auth.tsx で済ませるので最初の画面へ */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
