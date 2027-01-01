# TrainLCD Technical Notes

Markdown から生成する静的な技術ブログです。公開するのは `dist/` の中身だけです。

## ローカルで読む

Node.js 22.19.0 以降と npm を使います。

```sh
npm ci
npm run dev
```

[ローカルのトップページ](http://localhost:4321/) を開きます。ファイルを変更すると自動で再生成されるので、ブラウザを再読み込みしてください。ポートを変える場合は `npm run dev -- --port 8080` を使います。

## 記事を追加する

記事を書くときや修正するときは、[執筆と推敲の手順](AGENTS.md#記事の執筆と推敲)に沿って原稿全体を確認します。

`content/posts/` に、小文字の英数字とハイフンで名前を付けた Markdown ファイルを追加します。たとえば `next-station.md` の URL は `posts/next-station/` です。日付が最も新しい記事がトップの大きな枠に入ります。

````markdown
---
title: 次の停車駅を選ぶ
date: 2026-12-29
description: 通過駅を含む経路から次の停車駅を取り出します。
tags: [TypeScript, アルゴリズム]
art: route
---
走行画面には、次に列車が停まる駅を表示します。

## 停車する駅を探す

```ts
const next = stops.slice(current + 1).find(stop => stop.stopsHere)
```
````

- 先頭の YAML に `title`、`date`、`description`、`tags` を指定します。[地下鉄対応の記事](content/posts/trainlcd-subway.md) が記入例です。
- 一覧の挿絵は `art` で選べます。設定値は `train`（既定）、`cloud`、`atom`、`map`、`route`、`trace`、`screen` です。
- 記事と同名の発表資料を本文冒頭に表示するには、YAML に `speakerDeckId: "db05663ff8dd4f5c9ddc05bd39abdf2b"` のように記入します。Speaker Deck の埋め込み URL 末尾の ID（32 桁の小文字の 16 進数）は、数字だけの場合も文字列として読み込めるよう、必ず引用符で囲んでください。資料の閲覧にはインターネット接続が必要です。
- コードブロックに言語名を指定すると、ビルド時に highlight.js が色付けします。未対応の言語はプレーンテキストで表示します。
- 画像は `public/images/` に置き、記事から `![説明](../../images/example.webp)` と参照します。ヘッダーのアイコンは `src/splash-icon.png`、最新記事の設計図、ファビコン、サイト紹介のロゴは `src/logo.png` です。
- テーマに合わせて切り替える実機スクリーンショットは、同じ画面をライトとダークで撮影し、`public/images/screenshots/` 以下に `名前-light.png` と `名前-dark.png` の組で置きます。フォルダー名と画像名には半角英数字、ハイフン、アンダースコアを使えます。`routes.v2` のように、名前の途中をピリオドで区切ることもできます。
- 本文には `![説明](../../images/screenshots/raptor/routes-light.png)` のようにライト版だけを記載します。画像をクリックすると記事内で拡大し、もう一度クリックすると本文に戻ります。

## Cloudflare Workers Static Assets に公開する

本番 URL は [https://tech.trainlcd.app/](https://tech.trainlcd.app/) です。[cloudflare.config.ts](cloudflare.config.ts) で Worker `trainlcd-technical-notes` に独自ドメインを割り当てています。初回デプロイ時に [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) が DNS レコードと TLS 証明書を設定します。

### GitHub Actions で記事を自動公開する

初回の push 前に、[GitHub Actions のリポジトリシークレット](https://github.com/TrainLCD/TechNotes/settings/secrets/actions) に次の 2 件を登録します。

| 名前 | 設定する値 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | [Cloudflare で作成したデプロイ用 API トークン](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)。Worker の公開と独自ドメインの設定に必要な権限を、公開先アカウントと `trainlcd.app` ゾーンに限定します。 |
| `CLOUDFLARE_ACCOUNT_ID` | `trainlcd.app` ゾーンを管理する Cloudflare アカウントの ID |

[公開ワークフロー](.github/workflows/deploy.yml) は次の流れで実行されます。

1. `content/posts/` に記事を追加または編集し、`main` 宛てに PR を作成します。PR ではビルド、Chrome テスト、Cloudflare のドライランまで実行します。
2. `main` にマージすると再度検証し、成功した場合に検証済みの静的ファイルを公開します。`main` への直接 push でも同じ処理が動きます。**日付が未来の記事も含め、すべての Markdown 記事が公開対象です。**
3. 実行結果と公開 URL は [Actions の実行履歴](https://github.com/TrainLCD/TechNotes/actions/workflows/deploy.yml) で確認できます。認証設定を修正したときなどは「Run workflow」で `main` を選択すると再公開できます。

Cloudflare のシークレットを渡すのは公開ステップだけです。古い実行を再試行しても、対象コミットが `main` の先頭でなければ公開をスキップします。[Cloudflare CLI の CI 向けガイド](https://developers.cloudflare.com/cf/ci/) も参照してください。

### ローカルから手動で公開する

初回は `npm ci` で依存をインストールします。公開せずにビルドとデプロイ設定を検証するには、次を実行します。

```sh
npm run deploy:check
```

公開時は `npx cf auth whoami` で対象アカウントを確認します。未ログインなら `npx cf auth login` で認証してください。複数アカウントがある場合は `CLOUDFLARE_ACCOUNT_ID` で公開先を指定できます。

```sh
npm run deploy
```

このコマンドは毎回 Markdown からサイトを生成し、`cf deploy ./dist` で GitHub Actions と同じ本番ドメインに公開します。

- 記事の URL は `/posts/記事名/` です。存在しないページには [404 ページ](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/) を返します。
- [public/_headers](public/_headers) で HTML、Service Worker、画像の再検証を指定しています。画像は同じファイル名で更新されるため、長期の固定キャッシュにはしていません。
- CLI の生成物は `.cloudflare/` に置かれます。認証情報やアカウント固有の値はリポジトリに保存しません。

## その他の静的ホスティング

```sh
npm run build
npm run preview
```

`dist/` をディレクトリごとに `index.html` が配信される HTTPS サーバーに配置してください。相対リンクを使っているため、サブディレクトリにも置けます。HTML・SVG・JavaScript の圧縮配信を有効にし、HTML と `sw.js` は更新時に再検証できるようにします。

初回アクセス時は OS の配色に従います。ヘッダーで切り替えると、選んだテーマをブラウザに記録します。

## オフラインで読む

HTTPS または localhost で Service Worker が有効になります。トップページと共通画像を保存し、開いた記事と同じサイト内の画像をブラウザに保存します。通信できるときは記事を再取得して更新します。記事の保存領域はサイトの再ビルド後も維持します。

初回は読み込みと保存が完了するまで接続が必要です。外部サイトの画像は保存しません。サイトデータを消去した場合や、端末の空き容量が不足してブラウザがデータを削除した場合は、再度オンラインで記事を開いてください。

## 検証

`npm test` でビルド後に Chrome で表示幅、テーマの保持、検索、タグ、記事の表示、オフラインでの再読を確認します。Chrome がない環境では `npx playwright install chromium` の後に `BROWSER_CHANNEL=chromium npm test` を実行できます。

トップページのパフォーマンスを確認するには、プレビューを起動したまま別のターミナルで次を実行します。

```sh
npx lighthouse@13.9.1 http://localhost:4321/ --chrome-flags="--headless" --output-path=mobile.html
npx lighthouse@13.9.1 http://localhost:4321/ --preset=desktop --chrome-flags="--headless" --output-path=desktop.html
```

公開サーバーの応答時間や圧縮設定も結果に影響します。公開後は [PageSpeed Insights](https://pagespeed.web.dev/) で実際の URL を確認してください。

## ライセンス

TrainLCD Technical Notes は [MIT ライセンス](LICENSE) で公開しています。
