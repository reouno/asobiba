# asobiba 開発ルール

ブラウザゲームのポータルサイト。運営のゲームを無料で遊べる初期版から始めて、将来はユーザー投稿・ポイント・有料ゲーム・アプリ化まで広げる。

## 言語

- 公開ターゲットは世界。サイトとゲームの表示はすべて英語（UI文言、ゲーム説明、メタデータ、構造化データ、llms.txt、OGP、alt など）
- ソースコードのコメント、リポジトリ内のドキュメント（この CLAUDE.md、README など）、コミットメッセージは日本語でよい
- 英語は自然で短く。機械翻訳っぽい言い回し、生成AIっぽい定型句は避ける

## コンセプト（最優先）

判断の大元は [CONCEPT.md](CONCEPT.md)。デザイン、文言、ゲームの中身、UI/UX で迷ったら、まずこれを読んで決める。このファイルのルールと食い違ったら CONCEPT.md が優先。

- 最優先は「漫画・アニメの見た目と手ざわり」と「中毒性」の2つ
- 中毒性を狙っても、誤タップを誘う広告配置やダークパターンは使わない

## デザインの決まりごと（アニメ調）

> 2026-12-09 時点の実装の記録。CONCEPT.md（週刊バトル漫画誌の枠、毒舌の編集長、ゲームごとに絵柄は自由）より前に作ったもので、今後この方針に合わせて作り直す。星のマスコット Kira も編集長キャラに置き換える予定。

- 配色: インク（輪郭・文字）`#2b2350`、ピンク `#ff5fa2` / `#ff3d8b`、イエロー `#ffd23f`、スカイ `#4cc9f0`、ミント `#3ee6b0`、ライラック `#a78bfa`。変数は `src/layouts/Base.astro` の `:root`
- 形: 太い輪郭線（3〜4px、インク色）＋ずらしたベタ影（`4px 4px 0`）。角は大きめに丸める。見出しは白文字＋インクの縁取り＋ピンクの影
- フォント: Fredoka（OFL、`public/fonts/` と `games/_shared/` に同梱。外部読み込みなし）
- マスコット: 星の妖精「Kira」。Gemini 生成のイラスト。ポータルは `src/components/Mascot.astro`（`public/art/kira-<mood>.webp`、320px幅）、ゲーム内は `games/_shared/fx.js` の `FX.mascot()`（`games/_shared/art/kira-<mood>.webp`、200px幅）。mood は happy / cheer / oops。ファーストビューに出るものだけ `eager`
- ゲーム共通: `games/_shared/anime.css`（ボタン・カード・アニメーション）と `games/_shared/fx.js`（WebAudio の効果音、ミュートは全ゲーム共通）
- 中毒性の仕掛け: カウントダウン、コンボ、ニアミスボーナス、レベルアップ演出、ランク、ベスト更新の演出、「あと何秒/何点」の表示、即リトライ（Space / Enter / タップ）、ポータル側の連続プレイ日数とベスト記録（`src/scripts/progress.ts`、localStorage のみ）
- 新しいゲームは frontmatter の `score`（ラベル・単位・高い/低いが良い）と `color` を必ず書く

## 画像・イラストの生成

- 生成は Gemini（APIプロキシの MCP ツール `gemini_generate_image`）を使う。結果のURLはクラウドの作業環境から直接落とせないので、`get_file_data` でデータを受け取ってファイルにする。サイズは 512（キャラ）か 1K（サムネ）で足りる
- キャラの別ポーズ・別表情は、最初の Kira の画像URLを `input_image_urls` に渡して「同じキャラで〜」と頼むと見た目が揃う
- 版権に注意: 既存作品のキャラクター・ロゴ・固有の画風を真似ない。プロンプトに作品名・キャラクター名・作家名を入れない。生成物に既存キャラに似たものがあれば使わない
- 容量に注意: WebP（またはAVIF）にして、表示サイズに合わせて縮小する。目安はサムネ 30KB 以下、ゲーム内の1枚 100KB 以下。初回表示に要らない画像は遅延読み込み
- 変換は `npm run art -- <入力> <出力.webp> --w 640 --h 360 --max-kb 30`。キャラの切り抜きは緑ベタ背景（#00FF00）で生成して `--key-green` を付ける
- サムネを WebP にしたら `public/thumbs/<slug>.webp` に置き、frontmatter に `thumb: /thumbs/<slug>.webp` を書く（OGP も自動でそれを使う）
- SNS共有画像（OGP）用に大きめの版を `src/assets/og/<slug>.webp`（1040x585、90KB以下、配信はしない）に置くと、`/og/<slug>.png` がそれを使う
- 生成元の画像（JPEG）はリポジトリに入れない
- APIキーはリポジトリに置かない（このリポジトリは public）。ローカルは `.dev.vars` / 環境変数、CI や Cloudflare はシークレットに入れる。置き場所は未確定

## 構成

- ポータル: Astro の静的生成（`src/`）。ゲーム情報は `src/content/games/*.md`
- ゲーム本体: `games/<slug>/`。本番は `play.<ドメイン>` の別オリジンから配信し、ゲームページで Play を押したときだけ iframe で読み込む
- ゲームとポータルの連携は `games/_sdk/portal-sdk.js`（postMessage）だけを通す。ポイントやアイテム購入は将来ここに足す
- 配信: Cloudflare Workers の静的アセット（`wrangler.jsonc` と `wrangler.play.jsonc`）
- DB が必要になったら Supabase

## 守ること

- 表示速度: ポータルに外部JSを増やさない。ゲームのデータをポータル側で先読みしない。広告枠は高さを確保してレイアウトずれを防ぐ
- SEO / AIO: 全ページ静的HTML。ゲームページには説明・遊び方・コツを必ず書く。構造化データ、sitemap、llms.txt を壊さない
- ゲームごとに対応デバイス（`devices`）と画面の向き（`orientation`）を正しく書く
- AdSense: 通常の広告に見返り（ポイントなど）を付けない。見返りを出すならリワード広告ユニットか H5 Games Ads を使う
- `npm run build`（型チェック込み）が通ること

## 確認が要ること

公開（デプロイ）、ドメイン取得、AdSense などの申請は、ユーザーの了承を得てから行う。
