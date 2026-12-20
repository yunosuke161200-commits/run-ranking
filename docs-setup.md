# 開発メモ（ランキングラン）

## 構成
- `supabase/migrations/` … DB（28テーブル＋RLS＋関数）。Supabaseプロジェクト `run-ranking`（東京, ref: vxxxogxbnisigzhivogl）に適用済み
- `src/app/` … 画面（expo-router）。`(tabs)` にタブ5つ、`login.tsx` がS-00
- `src/features/ranking/` … S-10 ランキング（DBの `get_ranking()` を呼ぶ。Supabase未設定なら見本データ）
- `src/features/import/` … ヘルスケア（iPhone）／ヘルスコネクト（Android）の取り込み。チェックと集計はDBの `ingest_activity()`
- `.env` … `.env.example` をコピーして接続先を入れる（gitには入れない）

## 動かす
ヘルスケア連携とAppleサインインはExpo Goでは動かないため、EASのクラウドビルドで端末用アプリを作る（Mac不要）。
`eas.json` のプロファイル：
- `preview` … 試験用。JSも同梱されるので、入れたらPCなしで単体で動く（実機テストはこれ）
- `development` … 開発用。PCで `npx expo start --dev-client` を動かし、同じWi-Fiの端末から接続する
- `production` … ストア提出用

Supabaseの接続先（URLと公開キー）は `eas.json` に入っている。公開キーはアプリに埋め込む前提の値なので、gitに入れてよい。

### Windowsから実機に入れる手順
前提：Node.js（LTS）とGitを入れておく。iPhoneは Apple Developer Program（有料）への登録が必要。

```powershell
git clone https://github.com/yunosuke161200-commits/run-ranking
cd run-ranking
npm ci
npx eas-cli@latest login            # Expoアカウント（無料）でログイン
npx eas-cli@latest init             # EASのプロジェクトを作る（app.jsonにprojectIdが入る）

# iPhone
npx eas-cli@latest device:create    # 表示されるQRをiPhoneで開き、端末を登録する
npx eas-cli@latest build --profile preview --platform ios
#   途中でApple IDのログインを聞かれる → ログインし、証明書やプロファイルは「EASに任せる」でYes

# Android（あれば）
npx eas-cli@latest build --profile preview --platform android
```
ビルドが終わると（15〜30分ほど）インストール用のQRとリンクが出る。iPhoneは初回だけ「設定 > プライバシーとセキュリティ > デベロッパモード」をオンにして再起動する。

## 手作業が必要な設定（Supabaseの画面）
1. Authentication > URL Configuration > Redirect URLs に `runranking://auth-callback` を追加
2. Authentication > Providers > Apple を有効化し、Client IDs に `com.yunosuke16.runranking` を入れる（iPhoneのOS標準サインインはこれだけで動く。Androidのブラウザ経由サインインを使うときだけ Services ID と鍵も登録）
3. Authentication > Providers > Google を有効化（Google CloudでOAuthクライアントを作成）

## ビルドせずに直す（EAS Update）
見た目やロジックだけの修正は、ビルドし直さずに届けられます（PowerShell では `npx.cmd`）。

```
git switch main
git pull
npx.cmd eas-cli@latest update --channel preview --environment preview --message "修正の内容"
```

iPhoneでアプリを一度閉じて開き直すと、最新版に変わります（2回開き直すと確実）。
新しいネイティブの部品を足したとき、権限・アプリ名・アイコンを変えたとき、`app.json` の `version` を上げたときは、ビルドし直しが必要です。
