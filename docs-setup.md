# 開発メモ（ランキングラン）

## 構成
- `supabase/migrations/` … DB（28テーブル＋RLS＋関数）。Supabaseプロジェクト `run-ranking`（東京, ref: vxxxogxbnisigzhivogl）に適用済み
- `src/app/` … 画面（expo-router）。`(tabs)` にタブ5つ、`login.tsx` がS-00
- `src/features/ranking/` … S-10 ランキング（DBの `get_ranking()` を呼ぶ。Supabase未設定なら見本データ）
- `src/features/import/` … ヘルスケア（iPhone）／ヘルスコネクト（Android）の取り込み。チェックと集計はDBの `ingest_activity()`
- `.env` … `.env.example` をコピーして接続先を入れる（gitには入れない）

## 動かす
ヘルスケア連携とAppleサインインはExpo Goでは動かないため、開発用ビルドを使う。
```
npm ci
npx eas-cli@latest build --profile development --platform ios   # Macなしでクラウドビルド
npx expo start --dev-client
```

## 手作業が必要な設定（Supabaseの画面）
1. Authentication > URL Configuration > Redirect URLs に `runranking://auth-callback` を追加
2. Authentication > Providers > Apple を有効化（Apple開発者登録後、Services ID と鍵を登録）
3. Authentication > Providers > Google を有効化（Google CloudでOAuthクライアントを作成）
