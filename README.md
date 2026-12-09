# asobiba

ブラウザゲームのポータルサイト（初期版）。
無料のブラウザゲームを集めたポータル。初期版は運営のゲームのみ・無料のみ。

方針の大元は [CONCEPT.md](CONCEPT.md)（週刊少年バトル漫画誌のようなゲームサイト）。

- ポータル: Astro の静的生成（SSG）。トップ・カテゴリ・各ゲームページがすべて HTML で出る
- ゲーム本体: `games/<slug>/` の静的ファイル。ポータルとは別オリジン（`play.<ドメイン>`）から配信し、ゲームページで「プレイする」を押したときだけ iframe で読み込む
- 配信: Cloudflare Workers の静的アセット（ポータル用と play 用の 2 つ）

## 使い方

```sh
npm install
npm run dev          # http://localhost:4321 （ゲームは /play/ から同一オリジンで配信）
npm run build        # 型チェック + dist/portal と dist/play を生成
npm run preview:portal
```

## 環境変数（ビルド時）

| 変数 | 内容 |
| --- | --- |
| `SITE_URL` | 本番URL（例 `https://example.com`）。canonical・sitemap・OGP に使う |
| `PUBLIC_PLAY_ORIGIN` | ゲーム配信用オリジン（例 `https://play.example.com`）。空ならポータルの `/play/` から配信（プレビュー用） |
| `PUBLIC_ADSENSE_CLIENT` | AdSense のパブリッシャーID（`ca-pub-...`）。空なら広告タグも ads.txt も出ない |

## ゲームの追加

1. `games/<slug>/index.html` にゲーム本体を置く（`../_sdk/portal-sdk.js` を読み込み、`Portal.ready()` / `Portal.started()` / `Portal.reportScore()` / `Portal.onRestart()` などを呼ぶ）
2. `src/content/games/<slug>.md` に説明（frontmatter: タイトル・ログライン・擬音・説明・カテゴリ・対応デバイス・画面の向き・操作・スコア・ライバル）と遊び方を書く
3. `public/series/<slug>.webp` に連載ポスター（9:16、450px幅）を置く。OGP用の横長版は `src/assets/og/<slug>.webp`
4. 見た目と演出のルールは CLAUDE.md の「デザインの決まりごと」に従う。共通部品は `games/_shared/`

## デプロイ（公開時）

```sh
SITE_URL=https://<ドメイン> PUBLIC_PLAY_ORIGIN=https://play.<ドメイン> npm run build
npm run deploy:portal
npm run deploy:play
```

カスタムドメインは各 Worker に Cloudflare ダッシュボードか `wrangler.jsonc` の `routes` で割り当てる。

## お試し公開（workers.dev）

- https://asobiba.surpassone.workers.dev （ポータルとゲームを同じ Worker から配信。`/play/` 以下がゲーム）
- Cloudflare Workers Builds で main への push ごとに自動ビルド・デプロイ
- ビルド変数 `SITE_URL=https://asobiba.surpassone.workers.dev`、`NOINDEX=1`（全ページ `X-Robots-Tag: noindex`。本番公開時に外す）
