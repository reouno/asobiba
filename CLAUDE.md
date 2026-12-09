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

## デザインの決まりごと（週刊バトル漫画誌）

CONCEPT.md の「週刊少年バトル漫画誌」を形にしたもの。迷ったら CONCEPT.md の問いに戻る。

- 枠: サイト全体が1冊の雑誌。トップは表紙（巻頭カラーの連載ポスター＋目次＋読者アンケート）、ゲームは「連載」、ゲームページは連載の扉。枠（紙・インク・赤）は全体で揃え、絵柄は連載ごとに自由
- 配色: 紙 `#f3eee2` / `#e4dccb`、インク `#0d0d0d`、赤 `#e3001b` / `#a50014`。網点は CSS 変数 `--tone` / `--tone-dark`。変数は `src/layouts/Base.astro` の `:root`
- 形: 角は丸めない。太いベタ枠、ずらしたベタ影、斜めに傾けた帯（`.tag-title`）と赤ボタン（`.btn`、`skew(-8deg)`）
- フォント: 見出しは Anton（`--display`）、擬音のカタカナは Dela Gothic One のサブセット（`--sfx`、`DelaSFX`）。どちらも OFL で `public/fonts/` と `games/_shared/` に同梱、外部読み込みなし
- 擬音（バキッ、バシッ、ゴゴゴ など）は日本の漫画の文法として残す。それ以外の UI 文言は英語
- 編集長: 毒舌の編集長キャラ（Gemini 生成、オリジナル）。`src/components/Editor.astro`（`public/art/editor-<mood>.webp`）、ゲーム内は `FX.editor(mood)`（`games/_shared/art/`）。mood は sneer（いつもの皮肉）/ rage（負けたとき）/ smirk（記録更新）。台詞は `src/lib/editor.ts`。下品はNG、毒舌はOK
- 敗北の見開き: ゲームがスコアを送ると、ポータル（`src/components/GamePlayer.astro`）が大きな擬音・スコア・自分のゴースト（自己ベスト）との差・次のライバル・編集長の一言を出し、「Rise again」で iframe を読み直さずに即再戦（`Portal.onRestart`）
- ライバル: 各連載の frontmatter `rivals` に、その作品の登場人物（架空）とスコアを書く。実在のプレイヤーのように見せない（「Rivals are characters of this series」と明記）
- 読者アンケート: このブラウザのプレイ回数で連載を並べ、最下位に「打ち切り寸前」。サーバーがないうちは端末ごとの集計だと明記する
- ゲーム共通: `games/_shared/manga.css` と `games/_shared/fx.js`（WebAudio の効果音、ミュートは全ゲーム共通、M キー）。SDK は `games/_sdk/portal-sdk.js`（v2: `started()`、`reportScore(value, label)`、`onRestart(fn)`、`embedded`）
- ポータルの中ではゲームは結果画面を出さず、スコアを送るだけ（見開きはポータルが出す）。単体で開いたときだけ自前の結果を出す
- 中毒性の仕掛け: 2拍のカウントダウン、コンボ、ニアミスボーナス、レベルアップ演出、ランク（帯）、ゴースト、ライバル撃破、即リトライ（Space / Enter / タップ）、連続プレイ日数（`src/scripts/progress.ts`、localStorage のみ）
- 題材はばかばかしくてよいが、描き方は本気（劇画の熱さで、くだらない題材を真顔で）
- 新しい連載は frontmatter に `logline`・`sfx`・`score`・`rivals` を書き、9:16 のポスターを `public/series/<slug>.webp` に置く

## 画像・イラストの生成

- 生成は Gemini（APIプロキシの MCP ツール `gemini_generate_image`）を使う。結果のURLはクラウドの作業環境から直接落とせないので、`get_file_data` でデータを受け取ってファイルにする。サイズは 512（キャラ）か 1K（サムネ）で足りる
- キャラの別ポーズ・別表情は、最初の編集長の画像URLを `input_image_urls` に渡して「同じキャラで〜」と頼むと見た目が揃う
- 版権に注意: 既存作品のキャラクター・ロゴ・固有の画風を真似ない。プロンプトに作品名・キャラクター名・作家名を入れない。生成物に既存キャラに似たものがあれば使わない
- 容量に注意: WebP（またはAVIF）にして、表示サイズに合わせて縮小する。目安はポスター 80KB 以下（450px幅）、キャラの切り抜き 40KB 以下、ゲーム内の1枚 30KB 以下。初回表示に要らない画像は遅延読み込み
- 変換は `npm run art -- <入力> <出力.webp> --w 640 --h 360 --max-kb 30`。キャラの切り抜きは緑ベタ背景（#00FF00）で生成して `--key-green` を付ける
- 連載のポスター（9:16）は `public/series/<slug>.webp`（450px幅）に置く。frontmatter の `thumb` を省くとこのパスを使う
- SNS共有画像（OGP）用に横長の大きめ版を `src/assets/og/<slug>.webp`（1200px幅、200KB以下、配信はしない）に置くと、`/og/<slug>.png` がそれを使う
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

## 開発フロー

main への push はそのまま試用環境（https://asobiba.surpassone.workers.dev、noindex）にデプロイされる。だから main には、レビューを通った変更だけを入れる。

1. **読む**: 作業を始める前に CONCEPT.md とこの CLAUDE.md を読む。レビューもこの2つだけを物差しにする（[.claude/skills/review/SKILL.md](.claude/skills/review/SKILL.md)）
2. **ブランチで作る**: `claude/<内容>` のブランチを切って作業する。main に直接 push しない
3. **自分で確かめる**: `npm run build` が通ること。画面が変わるときはスマホ幅とPC幅で見る
4. **PR を出す**: main 向け。本文に「何のため」「変えたこと」「確かめたこと」「CONCEPT.md のどの問いに関係するか」を書く
5. **レビュー**: review スキルを、実装した流れとは別のコンテキスト（新しいサブエージェントか別セッション）で回す。実装した本人がそのままレビューしない
6. **マージ**: PASS したら squash マージする。BLOCK なら直して push し、もう一度 5 へ。3回で PASS しなければ止めて人に相談する
7. **試用環境で見る**: デプロイ後（1〜2分）に試用 URL で動くことを確かめる

レビューの物差しを足したくなったら、スキルではなく CONCEPT.md かこのファイルに書く。実装とレビューが別のものを読んでいると、いつまでも通らない。

次を変える PR は、ユーザーが頼んだ変更か、了承を得た変更だけをマージする。レビューの物差しと手順は main の版を使う。

- CONCEPT.md
- この CLAUDE.md の「開発フロー」と「確認が要ること」
- `.claude/skills/review/SKILL.md`

## 確認が要ること

本番ドメインでの公開（noindex を外す、独自ドメインに向ける）、ドメイン取得、AdSense などの申請は、ユーザーの了承を得てから行う。試用環境へのデプロイは、上の開発フローでレビューを通れば了承は要らない。
