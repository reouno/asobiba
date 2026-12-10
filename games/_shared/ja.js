/*
 * 作り手の確認用の日本語表示（CLAUDE.md「言語」）。
 * 公開版は英語のまま。?lang=ja のときだけ読み込み、画面の英語を表示の段階で日本語に差し替える。
 *   - ポータル: src/scripts/lang.ts が動的 import して translateDom() を呼ぶ
 *   - ゲーム: portal-sdk.js が動的 import して translateDom() と patchCanvas() を呼ぶ
 * 画面の英語を足したり変えたりしたら、同じ PR でここにも足す。
 * 連載のタイトル（Iron Palm 25 など）とロゴは英語のまま。説明・台詞・ボタン・結果は全部訳す。
 */

/** そのまま置き換える文（前後の空白と連続する空白は無視して引く。大文字小文字は区別する: ロゴの 'FLY' を訳さないため） */
const DICT = {
  // ---- 誌面の枠（ヘッダー・フッター） ----
  'Asobiba home': 'Asobiba トップ',
  'Puzzle series': 'パズルの連載',
  'Action series': 'アクションの連載',
  About: 'このサイトについて',
  'Privacy Policy': 'プライバシーポリシー',
  'Terms of Use': '利用規約',
  Site: 'サイト',
  'Every series is an original work.': '連載はすべてオリジナル作品です。',
  'The Editor-in-Chief': '編集長',
  Advertisement: '広告',
  Breadcrumb: 'パンくずリスト',
  Cover: '表紙',

  // ---- 404 ----
  'Page not found': 'ページが見つからない',
  'This page got cancelled.': 'このページは打ち切られた。',
  'Wrong page! Get back to the cover before I cancel YOU.': 'ページ違いだ！ お前まで打ち切られる前に表紙へ戻れ。',
  'Back to the cover': '表紙へ戻る',

  // ---- 表紙・目次 ----
  "This week's cover": '今週号の表紙',
  'Battle manga you play.': '遊べるバトル漫画誌。',
  'Free browser games. No download, no sign-up.': '無料のブラウザゲーム。ダウンロードも登録もいらない。',
  'Read & Play ▶': '読んで遊ぶ ▶',
  Contents: '目次',
  'PC only': 'PC専用',
  '⌨️ PC only': '⌨️ PC専用',
  'Series in this issue': '今号の連載',

  // ---- 編集長の一言（src/lib/editor.ts） ----
  'Another reader. Fine. Pick a series and try not to embarrass yourself.': 'また読者か。いいだろう。連載を選べ。恥はかくなよ。',
  'Every chapter you play is a vote. The weakest series gets the axe.': '1回遊ぶたびに1票だ。いちばん弱い連載は打ち切る。',
  'This magazine has no room for quitters. The exit is that way.': 'この雑誌に逃げる奴の居場所はない。出口はあっちだ。',
  'Slower than your own ghost. Again.': '自分のゴーストより遅い。もう1回。',
  'Is that a chapter or an apology? Rise again.': 'それは1話か、それとも詫び状か？ 立て。',
  "I've read better from the mailroom. Go again.": '郵便係の原稿のほうがまだマシだ。もう1回。',
  'You call that a fight? The reader poll is watching.': 'それで戦ったつもりか？ 読者アンケートが見てるぞ。',
  'Pathetic. One more, and make it count.': '情けない。もう1回だ。今度は決めろ。',
  'First chapters are always ugly. Now beat it.': '第1話はいつだって見苦しい。さあ、超えてみろ。',
  'A record. Barely. Do it again, faster.': '記録は記録だ。ギリギリな。もう1回、もっと速く。',
  "...Not bad. Don't let it go to your head.": '……悪くない。調子に乗るなよ。',
  "Hmph. I'll allow it. Now do it again.": 'フン、認めてやる。さあ、もう1回だ。',
  'The poll might even notice. Might.': 'アンケートも気づくかもな。かも、だ。',

  // ---- 読者カード（PlayerBar） ----
  'READER CARD': '読者カード',
  'day streak': '日連続',
  'chapters read': '話読んだ',
  'chapter read': '話読んだ',
  "Today's chapter is in. The Editor grudgingly approves.": '今日の1話は読んだな。編集長もしぶしぶ認めている。',
  'Read today or your streak gets cancelled.': '今日読まないと、連続記録は打ち切りだ。',
  'Streak cancelled. Start a new one today.': '連続記録は打ち切られた。今日からまた始めろ。',

  // ---- 読者アンケート ----
  'Reader Poll': '読者アンケート',
  'Every chapter you play is a vote. Last place gets the axe.': '1回遊ぶたびに1票。最下位は打ち切り。',
  votes: '票',
  vote: '票',
  'ON THE CHOPPING BLOCK': '打ち切り候補',
  'Votes are counted on this device for now. Your votes, your poll.': '票は今のところこの端末で数えている。あなたの票で決まるアンケートだ。',

  // ---- プレイ枠と結果の見開き（GamePlayer） ----
  'First record': '初記録',
  'New record!': '新記録！',
  'Not good enough': 'まだ足りない',
  'Your ghost is born. Now it waits for you.': 'あなたのゴーストが生まれた。次はこいつが待っている。',
  'Your ghost is born.': 'あなたのゴーストが生まれた。',
  'Every rival in this series has fallen.': 'この連載のライバルは全員倒れた。',
  'No rivals left standing.': '立っているライバルはもういない。',
  'Only your ghost remains.': '残るのは自分のゴーストだけ。',
  '⌨️ This series needs a keyboard. Read it on a PC.': '⌨️ この連載はキーボードが要る。PCで読もう。',
  '⛶ Fullscreen': '⛶ 全画面',
  '↻ Rise again': '↻ 再起',
  'Rise again': '再起',

  // ---- 連載ページ ----
  Rivals: 'ライバル',
  Defeated: '撃破',
  'Rivals are characters of this series, not other players.': 'ライバルはこの連載の登場人物で、ほかのプレイヤーではない。',
  'How to play': '遊び方',
  Scoring: '得点',
  Tips: 'コツ',
  'More in this issue': '今号のほかの連載',
  Belts: '帯',
  Time: 'タイム',
  Belt: '帯',
  'Who you play with': '誰と遊ぶか',

  // カテゴリ
  'Puzzle & Brain': 'パズル・頭脳',
  'Games where thinking beats reflexes.': '反射神経より頭で勝つゲーム。',
  Action: 'アクション',
  'Fast games for quick fingers and sharp reactions.': '指の速さと反応で勝負するゲーム。',

  // あおり・説明（src/content/games/*.md）
  'Twenty-five boards. One palm. No mercy for the slow.': '板は25枚。掌はひとつ。遅い奴に情けはない。',
  'Five flies. One swatter. Every fly for itself.': 'ハエ5匹、ハエたたき1人。仲間なんていない。',
  'One fly. A kitchen full of swatters. It will not go quietly.': 'ハエ1匹、台所はハエたたきだらけ。黙っては落ちない。',
  'You are the last fly in the kitchen. Dodge the swatters, steal the sugar, and survive as long as you can. Drag to fly on mobile, arrow keys on PC.':
    'あなたは台所に残った最後のハエ。ハエたたきをかわし、砂糖を奪い、できるだけ長く生き延びろ。スマホはドラッグ、PCは矢印キーで飛ぶ。',
  'You are the last fly in a kitchen full of people with swatters. A dark shadow shows where the next swatter will land. Get out from under it before it slams down. One hit and the chapter is over.':
    'あなたは、ハエたたきを持った人だらけの台所に残った最後のハエ。次にハエたたきが落ちる場所には黒い影が出る。振り下ろされる前に影の下から逃げろ。1発くらえばその回は終わり。',
  'On a phone, drag anywhere on the screen to fly. On a PC, use the arrow keys or WASD, or drag with the mouse.':
    'スマホは画面のどこでもドラッグして飛ぶ。PCは矢印キーかWASD、またはマウスでドラッグ。',
  'You earn 10 points every second you survive': '1秒生き延びるごとに10点',
  'Grab a sugar cube for +50': '角砂糖を取ると+50点',
  'Slip out from under a swatter by a hair for a +20 bonus': 'ハエたたきの下から間一髪で逃げると+20点のボーナス',
  'Every 15 seconds the kitchen gets angrier: more swatters, less warning': '15秒ごとに台所の怒りが増す。ハエたたきは増え、影が出てから落ちるまでが短くなる',
  'Your best score is saved in your browser. Press M to turn sound on or off.': '自己ベストはブラウザに保存される。Mキーで音のオン・オフ。',
  'Four flies of legend wait in the kitchen, each with a score to beat. They are characters of this series, not other players.':
    '台所には伝説のハエが4匹、それぞれ超えるべき点数を持って待っている。この連載の登場人物で、ほかのプレイヤーではない。',
  'Don’t park in one spot. Half the swatters aim at where you are right now': '1か所に止まるな。ハエたたきの半分は今いる場所を狙ってくる',
  'Move early: the shadow grows darker just before the slam': '早めに動け。振り下ろす直前に影が濃くなる',
  'Sugar near a fresh shadow is bait. Sometimes it’s worth it': '出たばかりの影のそばの砂糖はエサだ。それでも取る価値があるときもある',
  'Smash 25 numbered boards in order, 1 to 25, as fast as you can. A one-tap time attack where the dojo\'s rivals rank you by belt. Free on mobile and PC.':
    '番号の付いた25枚の板を1から25まで順に、できるだけ速く割れ。道場のライバルが帯で格付けするワンタップのタイムアタック。スマホでもPCでも無料。',
  'Twenty-five wooden boards, each painted with a number from 1 to 25, are stacked in a 5×5 grid. Smash them in order, starting from 1. The clock stops when board 25 breaks.':
    '1から25の番号が書かれた木の板が5×5に並んでいる。1から順に割っていけ。25枚目が割れたところで時計が止まる。',
  'Hitting the wrong board costs you 0.5 seconds. Your best time is saved in your browser.': '違う板を叩くと0.5秒のペナルティ。自己ベストはブラウザに保存される。',
  'Four rivals wait in the dojo, each with a time to beat. Beat one and the next steps up. They are characters of this series, not other players.':
    '道場では4人のライバルが、それぞれ超えるべきタイムを持って待っている。1人倒すと次が出てくる。この連載の登場人物で、ほかのプレイヤーではない。',
  'While you look for the next board, try to remember where the one after it is': '次の板を探しながら、その次の板の場所も覚えておこう',
  'Keep your eyes near the center and take in the whole grid at once instead of scanning cell by cell': '1マスずつ目で追わず、中央あたりを見て盤面全体を一度にとらえよう',
  'Three quick hits in a row start a combo. Stall for 3 seconds and the next board glows': '3枚続けて素早く割るとコンボ。3秒止まると次の板が光る',
  'Live versus. Five flies, one swatter. Pick a side, dodge or swat, and shove other flies under the shadow. Empty seats are filled by CPU players.':
    'リアルタイム対戦。ハエ5匹とハエたたき1人。どちらかを選び、かわすか叩くか。ほかのハエを影の下へ突き飛ばせ。空いた席はCPUが埋める。',
  'One kitchen, five flies and one swatter, all at once. Pick a side the first time you play. Next time you go straight back in, and you can switch sides between rounds.':
    'ひとつの台所に、ハエ5匹とハエたたき1人が同時に入る。最初に遊ぶときにどちらかを選ぶ。次からはすぐ同じ側で入り、ラウンドの合間に側を替えられる。',
  'As a fly, drag anywhere to fly (arrow keys or WASD on a PC). A dark shadow shows where the swatter is about to land. Get out from under it. Bump into another fly hard enough and you knock it away, maybe right under the shadow.':
    'ハエはどこでもドラッグして飛ぶ（PCは矢印キーかWASD）。ハエたたきが落ちる場所には黒い影が出る。影の下から逃げろ。ほかのハエに強くぶつかると弾き飛ばせる。うまくいけば影の真下へ。',
  'As the swatter, tap or click where you want to slam. The flies see your shadow first, so aim where they are going, not where they are.':
    'ハエたたきは叩きたい場所をタップかクリック。ハエには先に影が見えるので、今いる場所ではなく逃げる先を狙え。',
  'A run lasts until you lose, and your points add up round after round until then.': '負けるまでが1回のプレイ。それまでラウンドごとに点数が積み上がる。',
  'As a fly, you lose when you get swatted. You earn 10 points a second, +50 for a sugar cube, +20 for a near miss and +150 for every round you survive':
    'ハエは叩かれたら負け。1秒ごとに10点、角砂糖で+50点、間一髪で+20点、ラウンドを生き延びるごとに+150点',
  'As the swatter, you lose when a round ends with flies still buzzing. You earn 100 per fly and +200 for clearing the kitchen, and a clean kitchen keeps your run going':
    'ハエたたきは、ハエが残ったままラウンドが終わったら負け。ハエ1匹で100点、全滅させると+200点。全滅させれば続けて遊べる',
  'A round lasts 40 seconds. Rise again and you’re back in at once, in the body of a CPU fly if the round is still on':
    '1ラウンドは40秒。再起するとすぐ戻れる。ラウンドの途中ならCPUのハエの体に入って続ける',
  'You play live against other people in the same kitchen. When there aren’t enough people, CPU players take the empty seats. They are always marked CPU, and a real player takes their seat as soon as one joins.':
    '同じ台所にいるほかの人とリアルタイムで対戦する。人が足りないときは空いた席にCPUが入る。CPUには必ずCPUと表示され、人が来たらすぐその席を譲る。',
  'Four legends of the swarm wait with a score to beat, whichever side you play. They are characters of this series, not other players.':
    'どちらの側で遊んでも、群れの伝説4匹が超えるべき点数を持って待っている。この連載の登場人物で、ほかのプレイヤーではない。',
  'The fly right next to you is your shield and your weapon': '隣のハエは盾にも武器にもなる',
  'Sugar is bait. The swatter knows you want it': '砂糖はエサだ。ハエたたきはお前が欲しがるのを知っている',
  'Swatter: a crowd is easier to hit than a lone fly': 'ハエたたき側：1匹よりも群れのほうが当てやすい',
  '🎮 Drag (touch or mouse) / Arrow keys or WASD': '🎮 ドラッグ（タッチかマウス）／矢印キーかWASD',
  '🎮 Tap / Click': '🎮 タップ／クリック',
  '🎮 Fly: drag or arrow keys / WASD. Swatter: tap or click where it lands': '🎮 ハエ：ドラッグか矢印キー／WASD。ハエたたき：落とす場所をタップかクリック',

  // 帯
  Grandmaster: '名人',
  'Black belt': '黒帯',
  'Brown belt': '茶帯',
  'Green belt': '緑帯',
  'White belt': '白帯',

  // ライバル（連載の登場人物）と台詞
  'Splinter Joe': 'ささくれのジョー',
  'The Oak Widow': '樫の未亡人',
  'Master Granite': '花崗岩師範',
  'The Grandmaster': '大名人',
  "You hit boards like you're apologizing to them.": '板に謝ってるみたいな叩き方だな。',
  "My grandson breaks faster. He's six.": 'うちの孫のほうが速く割るぞ。6歳だ。',
  'Speed without fear. You have neither.': '恐れなき速さ。お前にはどちらもない。',
  'Come back when your palm bleeds.': '掌から血が出たら、また来い。',
  'Larva No. 9': '幼虫9号',
  'Old Bluebottle': '老いぼれアオバエ',
  'The Sugar Baron': '砂糖男爵',
  'The Kitchen Phantom': '台所の亡霊',
  'Still crawling, I see.': 'まだ這いつくばってるのか。',
  "I've dodged better swatters in my sleep.": 'もっとマシなハエたたきを寝ながらかわしてきた。',
  'Sweetness is earned, rookie.': '甘い汁は勝ち取るものだ、新入り。',
  'No swatter has ever touched me. Nor will one miss you.': 'ハエたたきが俺に触れたことはない。お前を外すこともない。',
  'The Maggot Prince': 'ウジ虫王子',
  'Sergeant Swat': 'ハエたたき軍曹',
  'Countess Compote': 'コンポート伯爵夫人',
  'The Last of the Swarm': '群れの最後の一匹',
  'You call that buzzing?': 'それで羽音のつもりか？',
  'Four flies in one slap. Your turn.': '一撃でハエ4匹。次はお前だ。',
  'I outlived three summers in this kitchen. You lasted a minute.': 'この台所で夏を3回越えた。お前は1分だったな。',
  "They all fell. I didn't. Think about that.": 'みんな落ちた。俺は落ちなかった。よく考えろ。',

  // 規約・プライバシー・このサイトについて
  'The service': 'サービス',
  'Asobiba provides free browser games. Games may be changed or removed at any time without notice.': 'Asobiba は無料のブラウザゲームを提供します。ゲームは予告なく変更・削除することがあります。',
  'Prohibited conduct': '禁止事項',
  'Do not tamper with scores using cheats or scripts, put excessive load on our servers, or infringe the rights of other users or third parties.':
    'チートやスクリプトでスコアを改ざんすること、サーバーに過剰な負荷をかけること、ほかの利用者や第三者の権利を侵害することを禁止します。',
  Disclaimer: '免責',
  'To the extent permitted by law, we are not liable for any damage arising from the use of this site.': '法律で認められる範囲で、このサイトの利用によって生じた損害について責任を負いません。',
  Advertising: '広告',
  'This site uses Google AdSense, a third-party advertising service. Google and other third-party vendors use cookies to serve ads based on your prior visits to this site and other websites.':
    'このサイトは第三者配信の広告サービス Google AdSense を使っています。Google などの第三者配信事業者は Cookie を使い、このサイトやほかのサイトへの過去のアクセスにもとづいて広告を出します。',
  "Google's use of advertising cookies enables it and its partners to serve ads based on your visits to this and other sites. You can opt out of personalized advertising in Google's Ads Settings.":
    'Google は広告 Cookie を使うことで、このサイトやほかのサイトへのアクセスにもとづく広告を、Google とそのパートナーが出せるようにしています。パーソナライズ広告は Google の広告設定で無効にできます。',
  Analytics: 'アクセス解析',
  'We may collect aggregated usage statistics to improve the site. This data does not identify individual users.': 'サイト改善のため、集計した利用状況を集めることがあります。個人を特定するデータではありません。',
  'Game data': 'ゲームのデータ',
  'High scores and similar game data are stored only in your browser on your device. They are not sent to our servers.': 'ハイスコアなどのゲームのデータは、あなたの端末のブラウザにだけ保存され、サーバーには送られません。',
  'Live versus games send what the game needs to play together while you are connected: your position, your taps and the round\'s points, under a name the game gives you (like "Fly #123"). We don\'t keep them after the round, and they aren\'t linked to you.':
    'リアルタイム対戦のゲームは、つながっている間だけ、いっしょに遊ぶのに必要なもの（位置、タップ、そのラウンドの点数）を、ゲームが付けた名前（「ハエ #123」など）で送ります。ラウンドが終わったら残さず、あなたとは結びつけません。',
  Contact: 'お問い合わせ',
  '(Contact details go here.)': '（連絡先をここに書く）',
  'About WEEKLY ASOBIBA': '週刊ASOBIBA について',
  'WEEKLY ASOBIBA is a weekly battle-manga magazine you play. Every game is a series, drawn with full battle-manga seriousness, even when the hero is a housefly. All series are free and run right in your browser. No install, no account.':
    '週刊ASOBIBA は、遊べる週刊バトル漫画誌。ゲームはどれも1本の連載で、主人公がイエバエでも本気のバトル漫画として描く。連載はすべて無料で、ブラウザですぐ遊べる。インストールもアカウントもいらない。',
  'Lose, rise again, beat the rivals. Every chapter you play is a vote in the reader poll, and the series at the bottom goes on the chopping block.':
    '負けて、再起して、ライバルを倒す。1回遊ぶたびに読者アンケートの1票になり、最下位の連載は打ち切り候補になる。',
  'Every series, character and illustration here is an original work.': 'ここの連載、キャラクター、イラストはすべてオリジナル作品です。',
  'Supported devices': '対応端末',
  'Games are tested on the latest Chrome, Safari, Edge and Firefox. Each series is labeled "Mobile", "PC (keyboard)" or "Mobile & PC".':
    '最新の Chrome、Safari、Edge、Firefox で動作を確かめています。連載ごとに「スマホ」「PC（キーボード）」「スマホ・PC」の表示があります。',
  '(Operator name and contact go here.)': '（運営者名と連絡先をここに書く）',

  // ---- Iron Palm 25（ゲーム） ----
  BOARD: '板',
  TIME: 'タイム',
  BEST: 'ベスト',
  'Smash the boards 1 → 25. Fast.': '板を1から25まで割れ。速く。',
  '▶ Start': '▶ スタート',
  'Space / Enter works too': 'スペースかEnterでも始まる',
  Ready: '構え',
  'Break!': '割れ！',
  'Sound on/off': '音のオン・オフ',
  'Sound on/off (M)': '音のオン・オフ（M）',
  'The Last Fly game': 'The Last Fly のゲーム画面',
  'The Last Fly: Swarm game': 'The Last Fly: Swarm のゲーム画面',

  // ---- The Last Fly（ゲーム） ----
  SCORE: 'スコア',
  READY: '用意',
  'FLY!': '飛べ！',
  'Drag to fly. Get out from under the shadow.': 'ドラッグで飛ぶ。影の下から逃げろ。',
  'Arrow keys / WASD on PC.': 'PCは矢印キーかWASD。',
  'TAP / SPACE TO START': 'タップかスペースで開始',
  'TAP / SPACE: RISE AGAIN': 'タップかスペースで再起',
  SWATTED: '撃沈',
  'NEW RECORD': '新記録',

  // ---- The Last Fly: Swarm（ゲーム） ----
  'Five flies. One swatter. Live.': 'ハエ5匹、ハエたたき1人。リアルタイム。',
  'BE A FLY': 'ハエになる',
  'BE THE SWATTER': 'ハエたたきになる',
  'Dodge. Shove the others under the shadow.': 'かわせ。ほかのハエを影の下へ押し込め。',
  'Tap where it lands. Clear the kitchen.': '落とす場所をタップ。台所を片づけろ。',
  'FINDING A KITCHEN': '台所を探し中',
  'Lost the kitchen.': '台所との接続が切れた。',
  "Can't reach the kitchen.": '台所につながらない。',
  // 接続エラーは大文字にして描く（fly-swarm の errMsg.toUpperCase()）
  'LOST THE KITCHEN.': '台所との接続が切れた。',
  "CAN'T REACH THE KITCHEN.": '台所につながらない。',
  RECONNECT: 'つなぎ直す',
  'Tap to swat. Clear the kitchen.': 'タップで叩け。台所を片づけろ。',
  'Dodge. Shove the others under it.': 'かわせ。ほかのハエを影の下へ押し込め。',
  FLIES: 'ハエ',
  'YOU · FLY': 'あなた・ハエ',
  'YOU · SWATTER': 'あなた・ハエたたき',
  'THEY GOT AWAY': '逃げられた',
  'CLEAN KITCHEN': '全滅させた',
  SURVIVED: '生き残った',
  'TAP TO GO AGAIN': 'タップでもう1回',
  'SWITCH TO FLY': 'ハエに替わる',
  'SWITCH TO SWATTER': 'ハエたたきに替わる',
  You: 'あなた',
  Fly: 'ハエ',
  Swatter: 'ハエたたき',
  // CPU の名前（worker/index.js）
  'Sticky Sam': 'ベタベタのサム',
  'Crumb Thief': 'パンくず泥棒',
  Buzzcut: 'ブンブン刈り',
  'Mr. Drain': '排水口さん',
  'Gnat Junior': 'コバエ・ジュニア',
  'Sugar Baron': '砂糖男爵',
  'Fruit Bat': '果物コウモリ',
  'Lil Maggot': 'ちびウジ',
  'Jam Fiend': 'ジャム狂い',
  'The Smudge': 'シミ',
  'Stray Fly': 'はぐれバエ',
  'Grandma Rolled-Up': '新聞丸めばあちゃん',
  'The Night Cook': '夜の料理人',
  'Uncle Flip-Flop': 'サンダルおじさん',
  'Chef Slapdash': 'ずさんシェフ',
  'The Landlord': '大家',
  // CPU のひと言（worker/index.js の SAY）
  'Missed me.': '外れ。',
  'Too slow!': '遅い！',
  'Close one.': '危なかった。',
  'Nope.': 'やだね。',
  'Ha!': 'ハッ！',
  'Mine.': 'いただき。',
  'Sweet.': '甘い。',
  'Sugar!': '砂糖だ！',
  'Move!': 'どけ！',
  'Out of my way.': '邪魔だ。',
  'Sorry. Not sorry.': '悪いね。ウソだけど。',
  'Bye.': 'じゃあな。',
  'One less.': '1匹減った。',
  'RIP.': '安らかに。',
  'Better you than me.': '俺じゃなくてよかった。',
  'Ouch.': 'うわ。',
  'Bzz.': 'ブーン。',
  'Here we go.': '行くぞ。',
  'Not today.': '今日はやられない。',
  "Can't touch me.": '触れるもんか。',
  'Got one.': '1匹。',
  'Splat.': 'ペチャ。',
  'Next.': '次。',
  'Hold still.': 'じっとしてろ。',
  "Kitchen's clean.": '台所はきれいになった。',
  'Too easy.': 'ちょろい。',
  'Hold STILL.': 'じっとしてろって。',
  'Lucky.': '運がいいな。',
  'Stop moving!': '動くな！'
};

/** 数字と単位（'2.10 s' '150 pts' '30s'）。単位のない数字は得点として「点」を付ける */
function amount(s) {
  const m = s.trim().match(/^([+-]?\d+(?:\.\d+)?) ?(s|pts?)?$/i);
  if (!m) return null;
  return m[1] + (m[2] && m[2].toLowerCase() === 's' ? '秒' : '点');
}
/** 訳せなければそのまま（名前など） */
const keep = (s) => lookup(s) ?? s;
const amt = (s) => amount(s) ?? keep(s);

/** 数字や名前が入る文。[正規表現, 組み立て] の順に試す */
const PATTERNS = [
  [/^"(.+)"$/, (m) => '「' + keep(m[1]) + '」'],
  [/^([+-]?\d+(?:\.\d+)? ?(?:s|pts?))$/i, (m) => amount(m[1])],
  [/^Under (\d+) s$/, (m) => m[1] + '秒未満'],
  [/^(\d+)–(\d+) s$/, (m) => m[1] + '〜' + m[2] + '秒'],
  [/^(\d+) s or more$/, (m) => m[1] + '秒以上'],
  [/^Series No\.(\d+)$/, (m) => '連載 No.' + m[1]],
  [/^Next series: (.+) →$/, (m) => '次の連載：' + m[1] + ' →'],
  [/^Play (.+)$/, (m) => m[1] + ' を遊ぶ'],
  [/^Your best (.+)$/, (m) => '自己ベスト ' + amt(m[1])],
  [/^🔥 (\d+) day streak(!?)$/, (m) => '🔥 ' + m[1] + '日連続' + (m[2] ? '！' : '')],
  [/^You left your ghost (.+) behind\.$/, (m) => '自分のゴーストを' + amt(m[1]) + '引き離した。'],
  [/^Your ghost is (.+) behind you\.$/, (m) => 'ゴーストを' + amt(m[1]) + '引き離した。'],
  [/^Your ghost beat you by (.+)\.$/, (m) => 'ゴーストに' + amt(m[1]) + '負けた。'],
  [/^(.+) defeated!$/, (m) => keep(m[1]) + 'を倒した！'],
  [/^Next rival: (.+) \((.+)\)$/, (m) => '次のライバル：' + keep(m[1]) + '（' + amt(m[2]) + '）'],
  [/^Rival: (.+) · (.+) · (.+) to go$/, (m) => 'ライバル：' + keep(m[1]) + '・' + amt(m[2]) + '・あと' + amt(m[3])],
  [/^(.+) is under (\d+) s\.$/, (m) => keep(m[1]) + 'は' + m[2] + '秒未満。'],
  [/^New record · (.+)$/, (m) => '新記録・' + keep(m[1])],
  [/^(\d+) HIT COMBO$/, (m) => m[1] + '連打コンボ'],
  [/^Survived ([\d.]+) s · Level (\d+)$/, (m) => m[1] + '秒生存・レベル' + m[2]],
  [/^Level (\d+)$/, (m) => 'レベル' + m[1]],
  [/^NEXT ROUND IN (\d+)$/i, (m) => '次のラウンドまで ' + m[1]],
  [/^ROUND (\d+)$/, (m) => 'ラウンド ' + m[1]],
  [/^NEW BEST +(\d+) PTS$/, (m) => '自己ベスト ' + m[1] + '点'],
  [/^RUN (\d+) PTS$/, (m) => '今回 ' + m[1] + '点'],
  [/^FINAL (\d+) PTS$/, (m) => '最終 ' + m[1] + '点'],
  [/^(\d+) PTS$/, (m) => m[1] + '点'],
  [/^(Fly|Swatter) #(\d+)$/, (m) => DICT[m[1]] + ' #' + m[2]],
  [/^(.+) \(CPU\)$/, (m) => keep(m[1]) + '（CPU）'],
  // 対戦の結果表：名前 · swatter / · swatted、末尾に CPU
  // （t() が空白を1つにまとめてから引くので、'  CPU' もここでは ' CPU'）
  [/^(.+?)( · swatter| · swatted)?( CPU)?$/, (m) => (m[2] || m[3] || m[1] === 'You' ? keep(m[1]) + (m[2] === ' · swatter' ? '・ハエたたき' : m[2] ? '・撃沈' : '') + (m[3] ? '  CPU' : '') : null)],
  [/^© (\d+) WEEKLY ASOBIBA\. (.+)$/, (m) => '© ' + m[1] + ' 週刊ASOBIBA. ' + keep(m[2])],
  [/^(.+) - Play Free Online \| (.+)$/, (m) => m[1] + '（無料で遊べる）| ' + m[2]],
  [/^Free (.+) Games \| (.+)$/, (m) => '無料の' + keep(m[1]) + 'ゲーム | ' + m[2]],
  [/^(.+) \| Asobiba$/, (m) => (lookup(m[1]) == null ? null : lookup(m[1]) + ' | Asobiba')]
];

function lookup(k) {
  if (Object.prototype.hasOwnProperty.call(DICT, k)) return DICT[k];
  for (const [re, fn] of PATTERNS) {
    const m = k.match(re);
    if (m) { const r = fn(m); if (r != null) return r; }
  }
  // 何文かがつながったもの（'Your ghost is born. Black belt is under 18 s.' など）は文ごとに訳す
  const parts = k.split(/(?<=[.!?])\s+/);
  if (parts.length > 1) {
    const out = parts.map(lookup);
    if (out.every((x) => x != null)) return out.join('');
  }
  return null;
}

const cache = new Map();
/** 英語の1文を日本語に。訳がなければそのまま返す。前後の空白は残す */
export function t(s) {
  if (typeof s !== 'string' || !/[A-Za-z]/.test(s)) return s;
  const key = s.replace(/\s+/g, ' ').trim();
  let out = cache.get(key);
  if (out === undefined) {
    out = lookup(key);
    if (cache.size > 3000) cache.clear(); // 毎フレーム変わる数字入りの文で膨らみ続けないように
    cache.set(key, out);
  }
  if (out == null) return s;
  return s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
}

const ATTRS = ['aria-label', 'alt', 'title', 'placeholder'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE']);

function fixText(node) {
  const p = node.parentNode;
  if (!p || SKIP.has(p.nodeName)) return;
  const v = node.nodeValue, out = t(v);
  if (out !== v) node.nodeValue = out;
}
function fixEl(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) { const out = t(v); if (out !== v) el.setAttribute(a, out); }
  }
}
function walk(root) {
  if (root.nodeType === 3) return fixText(root);
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) { if (SKIP.has(root.nodeName)) return; fixEl(root); }
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = it.nextNode(); n; n = it.nextNode()) n.nodeType === 3 ? fixText(n) : fixEl(n);
}

/** ページ全体を訳し、あとからスクリプトが入れた文も見張って訳す */
export function translateDom(root = document) {
  document.documentElement.lang = 'ja';
  const title = t(document.title);
  if (title !== document.title) document.title = title;
  walk(root.body || root);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') fixText(m.target);
      else if (m.type === 'attributes') fixEl(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(root.body || root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

/** canvas に描く文字を訳す（ゲーム用）。幅を測る measureText も同じ訳で測る */
export function patchCanvas() {
  const P = CanvasRenderingContext2D.prototype;
  if (P.__ja) return;
  P.__ja = true;
  for (const name of ['fillText', 'strokeText', 'measureText']) {
    const orig = P[name];
    P[name] = function (text, ...rest) { return orig.call(this, t(String(text)), ...rest); };
  }
}
