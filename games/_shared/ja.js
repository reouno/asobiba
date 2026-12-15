/*
 * 日本語表示（CLAUDE.md「言語」。本番でも残す）。
 * 表示の基本は英語。?lang=ja のときだけ読み込み、画面の英語を表示の段階で日本語に差し替える。
 *   - ポータル: src/scripts/lang.ts が動的 import して translateDom() を呼ぶ
 *   - ゲーム: portal-sdk.js が動的 import して translateDom() と patchCanvas() を呼ぶ
 * 画面の英語を足したり変えたりしたら、同じ PR でここにも足す。
 * ゲームのタイトル（The Last Fly など）とロゴは英語のまま。説明・台詞・ボタン・結果は全部訳す。
 */

/** そのまま置き換える文（前後の空白と連続する空白は無視して引く。大文字小文字は区別する: ロゴの 'FLY' を訳さないため） */
const DICT = {
  // ---- サイトの枠（ヘッダー・フッター） ----
  'Asobiba home': 'Asobiba トップ',
  'All games': 'すべてのゲーム',
  About: 'このサイトについて',
  'Privacy Policy': 'プライバシーポリシー',
  'Terms of Use': '利用規約',
  Site: 'サイト',
  Advertisement: '広告',
  Breadcrumb: 'パンくずリスト',

  // ---- 404 ----
  'Page not found': 'ページが見つからない',
  "This page doesn't exist, or it has moved.": 'このページはないか、移動した。',
  'See all games': 'すべてのゲームを見る',

  // ---- トップ・一覧 ----
  'Free browser games': '無料のブラウザゲーム',
  'Quick to start. No download, no sign-up.': 'すぐ遊べる。ダウンロードも登録もいらない。',
  Versus: '対戦',
  'PC only': 'PC専用',

  // ---- プレイ枠と結果（GamePlayer） ----
  Play: '遊ぶ',
  'Play again': 'もう1回',
  'First score': '初めての記録',
  'New best!': '自己ベスト更新！',
  'Game over': 'ゲームオーバー',
  'Now beat it.': '次はこれを超えよう。',
  'You matched your best.': '自己ベストに並んだ。',
  Fullscreen: '全画面',
  'This game needs a keyboard. Play it on a PC.': 'このゲームはキーボードが要る。PCで遊ぼう。',

  // ---- ゲームページ ----
  Controls: '操作',
  Devices: '対応端末',
  Mobile: 'スマホ',
  'PC (keyboard)': 'PC（キーボード）',
  'Mobile & PC': 'スマホ・PC',
  'More games': 'ほかのゲーム',
  'How to play': '遊び方',
  Scoring: '得点',
  Tips: 'コツ',
  Belts: '帯',
  Time: 'タイム',
  Belt: '帯',
  'Who you play with': '誰と遊ぶか',

  // カテゴリ
  'Puzzle & Brain': 'パズル・頭脳',
  'Games where thinking beats reflexes.': '反射神経より頭で勝つゲーム。',
  Action: 'アクション',
  'Fast games for quick fingers and sharp reactions.': '指の速さと反応で勝負するゲーム。',

  // 紹介・説明（src/content/games/*.md）
  'Dodge the swatters, grab the sugar, and last as long as you can.': 'ハエたたきをかわし、砂糖を取り、できるだけ長く生き延びよう。',
  'Live versus. Five flies against one swatter. Play either side.': 'リアルタイム対戦。ハエ5匹とハエたたき1人。どちらの側でも遊べる。',
  'You are the last fly in the kitchen. Dodge the swatters, steal the sugar, and survive as long as you can. Drag to fly on mobile, arrow keys on PC.':
    'あなたは台所に残った最後のハエ。ハエたたきをかわし、砂糖を奪い、できるだけ長く生き延びろ。スマホはドラッグ、PCは矢印キーで飛ぶ。',
  'You are the last fly in a kitchen full of people with swatters. A dark shadow shows where the next swatter will land. Get out from under it before it slams down. One hit and the run is over.':
    'あなたは、ハエたたきを持った人だらけの台所に残った最後のハエ。次にハエたたきが落ちる場所には黒い影が出る。振り下ろされる前に影の下から逃げろ。1発くらえばその回は終わり。',
  'On a phone, drag anywhere on the screen to fly. On a PC, use the arrow keys or WASD, or drag with the mouse.':
    'スマホは画面のどこでもドラッグして飛ぶ。PCは矢印キーかWASD、またはマウスでドラッグ。',
  'You earn 10 points every second you survive': '1秒生き延びるごとに10点',
  'Grab a sugar cube for +50': '角砂糖を取ると+50点',
  'Slip out from under a swatter by a hair for a +20 bonus': 'ハエたたきの下から間一髪で逃げると+20点のボーナス',
  'Every 15 seconds the kitchen gets angrier: more swatters, less warning': '15秒ごとに台所の怒りが増す。ハエたたきは増え、影が出てから落ちるまでが短くなる',
  // Boxed In
  'You against three CPU riders. Cut them off before they cut you off.': 'CPU 3台と勝負。先に行く手をふさいだほうが勝つ。',
  'Draw a line as you ride and cut off three CPU riders. Be the last one moving to clear the round. Each round is faster and the CPUs get smarter.':
    '走りながら線を引き、CPU 3台の行く手をふさぐ。最後まで走っていればラウンド突破。ラウンドごとに速くなり、CPUも賢くなる。',
  'Swipe, or tap the left or right half of the screen / Arrow keys or WASD': 'スワイプか、画面の左右半分をタップ／矢印キーかWASD',
  'You and three CPU riders share the arena. Everyone leaves a solid line behind them, and touching any line or the wall ends that rider. You ride the yellow one. The other three are CPU players, and their names are always marked CPU.':
    'あなたとCPU 3台が同じ場所を走る。走ったあとには線が残り、どの線でも壁でも、触れたらその車は終わり。あなたは黄色。ほかの3台はCPUで、名前の横に必ずCPUと出る。',
  'Be the last one still moving and you clear the round. The next round starts right away, a little faster, with CPUs that plan further ahead and start cutting across your path. Crash once and the run is over.':
    '最後まで走っていればラウンド突破。次のラウンドはすぐに始まり、少し速くなる。CPUは先を読み、あなたの行く手を横切ってくるようになる。1回ぶつかったら終わり。',
  'On a phone, swipe in the direction you want to go, or tap the left or right half of the screen to turn left or right as seen from your rider. On a PC, use the arrow keys or WASD.':
    'スマホは行きたい方向へスワイプする。画面の左半分か右半分をタップすると、自分の車から見て左か右に曲がる。PCは矢印キーかWASD。',
  'Ride right next to another rider’s line and points keep coming. The longer you hold it, the faster they come':
    'ほかの車の線のすぐ横を走っている間は点が入り続ける。長く続けるほど速く増える',
  'A CPU that crashes into your line: +50': 'CPUがあなたの線にぶつかると+50点',
  'Clearing round N: +100 × N': 'ラウンドNを突破すると100×N点',
  'Walls and your own line give nothing': '壁と自分の線の横では点は入らない',
  'Don’t fight for the middle early. Let the CPUs crowd each other': '序盤から真ん中を取り合わない。CPU同士でつぶし合わせる',
  'Riding beside a CPU’s line is worth a lot, but leave yourself a way out': 'CPUの線の横を走ると大きく稼げる。でも逃げ道は残しておく',
  'To box someone in, get ahead of them and turn across their path': '閉じ込めるには、相手の前に出てから行く手を横切る',
  'Rounds that drag on speed up, so a safe corner won’t last forever': '長引いたラウンドは速くなる。安全な隅にもいつまでもはいられない',
  // Downbeat
  'Tap on the beat. Your taps play the melody, and the song grows with your combo.': '拍に合わせてタップ。タップがメロディーになり、コンボで曲が育つ。',
  'A one-button rhythm game that never ends. Tap as each ring lands on the circle. Your taps play the melody, and every streak adds a new part to the song.':
    '終わりのない1ボタンのリズムゲーム。リングが円に重なるたびにタップ。タップがメロディーになり、続けるほど曲に楽器が加わる。',
  'Tap anywhere / Space or any key': '画面のどこでもタップ／スペースか好きなキー',
  'Rings close in on the circle in the middle of the screen. Tap the moment each one lands on it. A steady kick drum keeps time, and every note you hit plays part of the melody, so the tune only exists when you keep it going.':
    '画面の真ん中の円に、リングが外から縮んでくる。重なった瞬間にタップ。バスドラムが拍を刻み、当てた音がメロディーになる。続けている間だけ曲が鳴る。',
  'Keep your combo alive and the song fills out: hi-hats at 8, bass at 16, snare at 24, and chords at 32. Miss once and it drops back to the bare beat. Three misses and the song stops. Every four bars the tempo goes up and the rhythms get trickier.':
    'コンボが続くと曲がにぎやかになる。8でハイハット、16でベース、24でスネア、32で和音。1回外すとバスドラムだけに戻る。3回外すと曲が止まる。4小節ごとにテンポが上がり、リズムも込み入ってくる。',
  'Play with the sound on. On a PC, press Space or any other key.': '音ありで遊ぼう。PCはスペースか好きなキー。',
  'On the beat: 100 points. A little off: 40': 'ぴったりで100点。少しずれると40点',
  'Every 10 in a row raises your multiplier, up to x8': '10回続くごとに倍率が上がる（最大8倍）',
  'Tapping when no ring is there breaks your combo, but doesn’t cost a life': 'リングがないときにタップするとコンボが切れる。ライフは減らない',
  'Every 40 in a row wins back a life, up to three': '40回続くごとにライフが1つ戻る（最大3つ）',
  'Listen to the kick drum, not just the rings. The rings land on the beat': 'リングだけでなくバスドラムを聞く。リングは拍に重なる',
  'Most offbeat notes sit halfway between two kicks': '裏拍の音はたいてい、バスドラムとバスドラムのちょうど真ん中',
  'Wired headphones help. Bluetooth audio can lag behind the screen': '有線のイヤホンが向いている。Bluetoothは音が画面より遅れることがある',
  'Your best score is saved in your browser. Press M to turn sound on or off.': '自己ベストはブラウザに保存される。Mキーで音のオン・オフ。',
  'Don’t park in one spot. Half the swatters aim at where you are right now': '1か所に止まるな。ハエたたきの半分は今いる場所を狙ってくる',
  'Move early: the shadow grows darker just before the slam': '早めに動け。振り下ろす直前に影が濃くなる',
  'Sugar near a fresh shadow is bait. Sometimes it’s worth it': '出たばかりの影のそばの砂糖はエサだ。それでも取る価値があるときもある',
  'Smash 25 numbered boards in order, 1 to 25, as fast as you can. A one-tap time attack. Free on mobile and PC.':
    '番号の付いた25枚の板を1から25まで順に、できるだけ速く割れ。ワンタップのタイムアタック。スマホでもPCでも無料。',
  'Twenty-five wooden boards, each painted with a number from 1 to 25, are stacked in a 5×5 grid. Smash them in order, starting from 1. The clock stops when board 25 breaks.':
    '1から25の番号が書かれた木の板が5×5に並んでいる。1から順に割っていけ。25枚目が割れたところで時計が止まる。',
  'Hitting the wrong board costs you 0.5 seconds. Your best time is saved in your browser.': '違う板を叩くと0.5秒のペナルティ。自己ベストはブラウザに保存される。',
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
  'A round lasts 40 seconds. Play again and you’re back in at once, in the body of a CPU fly if the round is still on':
    '1ラウンドは40秒。「もう1回」ですぐ戻れる。ラウンドの途中ならCPUのハエの体に入って続ける',
  'You play live against other people in the same kitchen. When there aren’t enough people, CPU players take the empty seats. They are always marked CPU, and a real player takes their seat as soon as one joins.':
    '同じ台所にいるほかの人とリアルタイムで対戦する。人が足りないときは空いた席にCPUが入る。CPUには必ずCPUと表示され、人が来たらすぐその席を譲る。',
  'The fly right next to you is your shield and your weapon': '隣のハエは盾にも武器にもなる',
  'Sugar is bait. The swatter knows you want it': '砂糖はエサだ。ハエたたきはお前が欲しがるのを知っている',
  'Swatter: a crowd is easier to hit than a lone fly': 'ハエたたき側：1匹よりも群れのほうが当てやすい',
  'Drag (touch or mouse) / Arrow keys or WASD': 'ドラッグ（タッチかマウス）／矢印キーかWASD',
  'Fly: drag or arrow keys / WASD. Swatter: tap or click where it lands': 'ハエ：ドラッグか矢印キー／WASD。ハエたたき：落とす場所をタップかクリック',

  // 帯
  Grandmaster: '名人',
  'Black belt': '黒帯',
  'Brown belt': '茶帯',
  'Green belt': '緑帯',
  'White belt': '白帯',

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
  'About Asobiba': 'Asobiba について',
  'Asobiba is a small site of quick games that run right in your browser. They are free, with no install and no account.':
    'Asobiba は、ブラウザですぐ遊べる短いゲームを集めた小さなサイトです。無料で、インストールもアカウントもいりません。',
  "Some games are live versus matches. When there aren't enough people online, CPU players fill the empty seats, and they are always marked CPU.":
    '一部のゲームはリアルタイム対戦です。人が足りないときは空いた席に CPU が入り、必ず CPU と表示されます。',
  'Your best scores and play streak are saved only in this browser.': '自己ベストと連続プレイ日数は、このブラウザにだけ保存されます。',
  'Every game and illustration here is an original work.': 'ここのゲームとイラストはすべてオリジナル作品です。',
  'Supported devices': '対応端末',
  'Games are tested on the latest Chrome, Safari, Edge and Firefox. Each game is labeled "Mobile", "PC (keyboard)" or "Mobile & PC".':
    '最新の Chrome、Safari、Edge、Firefox で動作を確かめています。ゲームごとに「スマホ」「PC（キーボード）」「スマホ・PC」の表示があります。',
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
  // 単体で開いたときの結果（the-last-fly / iron-palm の自前の結果画面）
  'Your ghost is born.': 'あなたのゴーストが生まれた。',
  '↻ Rise again': '↻ 再起',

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
  // ---- Boxed In（ゲーム） ----
  'Boxed In game': 'Boxed In のゲーム画面',
  "Swipe or tap to turn. Don't hit any line.": 'スワイプかタップで曲がる。線にぶつかるな。',
  'Ride close to other lines for points.': 'ほかの線のすぐ横を走ると得点。',
  'Make them crash into yours.': '相手を自分の線にぶつけさせろ。',
  'ROUND CLEAR': 'ラウンド突破',
  'CLOSE CALL': 'ギリギリ',
  CRASHED: 'クラッシュ',
  'TAP / SPACE TO PLAY AGAIN': 'タップかスペースでもう1回',

  // ---- Uncleared（試作。一覧に出さない） ----
  'Uncleared game': 'Uncleared のゲーム画面',
  'Every stage here has been cleared by AI. No human has cleared any of them yet.': 'ここにあるステージは、どれもAIがクリアしている。人間はまだ誰もクリアしていない。',
  'A stage that nobody clears has children, and they change a little each time.': '誰にもクリアされないステージは、少しずつ形を変えた子を生む。',
  'Once a human clears a stage, anyone can watch how the AI cleared it.': '人がクリアしたステージは、AIがどうクリアしたかを誰でも見られる。',
  'Watch the AI': 'AIのクリアを見る',
  "Couldn't load the AI's run. Try again in a moment.": 'AIのプレイを読み込めなかった。少し待ってからもう一度。',
  'The AI cleared it': 'AIがクリアした',
  'The AI missed': 'AIが失敗した',
  "This run should have cleared, but it didn't.": 'このプレイはクリアできるはずだったのに、できなかった。',
  'Watch again': 'もう一度見る',
  'AI replay': 'AIのリプレイ',
  "Can't reach the server. Try again in a moment.": 'サーバーにつながらない。少し待ってからもう一度。',
  'Play each stage and tag it.': '1つずつ遊んで、印を付けて。',
  'Review set: 20 stages made by the generator.': '試遊用。自動で作った20ステージ。',
  Tried: '挑戦済み',
  'AI cleared': 'AIはクリア済み',
  'No stages right now. Check back soon.': '今はステージがない。少ししたらまた見て。',
  'Cleared by a human': '人間がクリアしたステージ',
  'Your tags': '付けた印',
  "Tag each stage after you play it. Copy the list when you're done.": '遊んだら1つずつ印を付けて。終わったら一覧をコピーして。',
  Tags: '印',
  'Copy tags': '印をコピー',
  'Back to all stages': 'ステージ一覧に戻る',
  Playable: '遊べる',
  Unfair: '理不尽',
  Boring: '退屈',
  'Cleared!': 'クリア！',
  Out: '失敗',
  'You already tried this stage. One try per stage.': 'このステージはもう挑戦した。1ステージ1回まで。',
  "Couldn't save this run. The server didn't answer.": '今回の記録を保存できなかった。サーバーが応えない。',
  'All stages': 'ステージ一覧',
  'First human clear!': '人間で初めてのクリア！',
  'Tag this stage.': 'このステージに印を付けて。',
  'Someone else cleared it first.': '先に誰かがクリアしていた。',
  'Tag this stage, or try it again.': '印を付けるか、もう一度挑戦して。',
  'One try per stage. The next one comes from the same parent.': '1ステージ1回まで。次は同じ親から生まれたステージ。',
  'One try per stage.': '1ステージ1回まで。',
  "One try per stage. You've tried every stage for now.": '1ステージ1回まで。今あるステージはぜんぶ挑戦した。',
  'This clear came in too fast to count. Play it through to save it.': 'クリアが速すぎて記録できなかった。最後まで遊ぶと残る。',
  'This stage has had its children and left the list.': 'このステージは新しいステージを生んで、一覧から外れた。',
  'Try again': 'もう一度',
  'Next stage': '次のステージ',
  'Tap to jump to the platform above.': 'タップで上の足場へ跳ぶ。',
  CLEARED: 'クリア',
  Someone: '誰か',

  // ---- Downbeat（ゲーム） ----
  'Downbeat game': 'Downbeat のゲーム画面',
  'Tap when a ring lands on the circle.': 'リングが円に重なった瞬間にタップ。',
  'Your taps play the melody.': 'タップがそのままメロディーになる。',
  'Keep the combo and the song grows.': 'コンボが続くほど曲がにぎやかになる。',
  'Space or any key on PC.': 'PCはスペースか好きなキー。',
  'Sound is off. Press M to turn it on.': '音が消えている。Mキーで音が出る。',
  PERFECT: 'ぴったり',
  GOOD: 'いい',
  MISS: 'ミス',
  'OFF BEAT': 'ずれた',
  COMBO: 'コンボ',
  'SONG OVER': '曲が止まった',

  // CPU の名前（worker/index.js）
  'Larva No. 9': '幼虫9号',
  'Old Bluebottle': '老いぼれアオバエ',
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
  [/^Next: (.+)$/, (m) => '次：' + keep(m[1])],
  [/^Play (.+)$/, (m) => m[1] + ' を遊ぶ'],
  [/^Your best: (.+) \((.+) to go\)$/, (m) => '自己ベスト：' + amt(m[1]) + '（あと' + amt(m[2]) + '）'],
  [/^Your best: (.+)$/, (m) => '自己ベスト：' + amt(m[1])],
  [/^(.+) better than your old best$/, (m) => '前の自己ベストを' + amt(m[1]) + '上回った'],
  [/^(\d+)-day streak$/, (m) => m[1] + '日連続'],
  [/^Your ghost is (.+) behind you\.$/, (m) => 'ゴーストを' + amt(m[1]) + '引き離した。'],
  [/^Your ghost beat you by (.+)\.$/, (m) => 'ゴーストに' + amt(m[1]) + '負けた。'],
  [/^(.+) is under (\d+) s\.$/, (m) => keep(m[1]) + 'は' + m[2] + '秒未満。'],
  [/^New record · (.+)$/, (m) => '新記録・' + keep(m[1])],
  [/^(\d+) HIT COMBO$/, (m) => m[1] + '連打コンボ'],
  [/^Survived ([\d.]+) s · Level (\d+)$/, (m) => m[1] + '秒生存・レベル' + m[2]],
  [/^Level (\d+)$/, (m) => 'レベル' + m[1]],
  [/^Reached round (\d+)$/, (m) => 'ラウンド' + m[1] + 'まで到達'],
  [/^BOXED IN! \+(\d+)$/, (m) => '閉じ込めた！ +' + m[1]],
  [/^Max combo (\d+) · (\d+) BPM$/, (m) => '最大コンボ' + m[1] + '・' + m[2] + ' BPM'],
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
  // Uncleared
  [/^Player #(\d+)$/, (m) => 'プレイヤー #' + m[1]],
  [/^Player #(\d+) · One try per stage$/, (m) => 'プレイヤー #' + m[1] + '・1ステージ1回まで'],
  [/^Review (\d+)$/, (m) => '試遊 ' + m[1]],
  [/^Stage #(\d+)$/, (m) => 'ステージ #' + m[1]],
  [/^Human clear rate: ([\d.]+%) \((\d+) of (\d+) tries cleared\)$/, (m) => '人のクリア率: ' + m[1] + '（' + m[3] + '回の挑戦で' + m[2] + '回クリア）'],
  [/^Stage #(\d+) · (Player #(\d+)|Someone) · cleared on try #(\d+) \(all players\)$/, (m) => 'ステージ #' + m[1] + '・' + (m[3] ? 'プレイヤー #' + m[3] : '誰か') + '・全員で' + m[4] + '回目の挑戦でクリア'],
  [/^(\d+) jumps, ([\d.]+) s to spare\.$/, (m) => m[1] + '回跳んで、残り' + m[2] + '秒。'],
  [/^(\d+) floors$/, (m) => m[1] + '階'],
  [/^Gen (\d+) · (\d+) floors · (\d+) tries$/, (m) => '第' + m[1] + '世代・' + m[2] + '階・' + m[3] + '回挑戦'],
  [/^Stage #(\d+) · Gen (\d+) · (.+) · after (\d+) tries$/, (m) => 'ステージ #' + m[1] + '・第' + m[2] + '世代・' + keep(m[3]) + '・' + m[4] + '回目でクリア'],
  [/^Hit a saw on floor (\d+) of (\d+)$/, (m) => '全' + m[2] + '階の' + m[1] + '階で丸ノコに当たった'],
  [/^Out of time on floor (\d+) of (\d+)$/, (m) => '全' + m[2] + '階の' + m[1] + '階で時間切れ'],
  [/^Missed the platform on floor (\d+) of (\d+)$/, (m) => '全' + m[2] + '階の' + m[1] + '階で足場を外した'],
  [/^Nobody has cleared this stage in (\d+) tries\.$/, (m) => 'このステージは' + m[1] + '回挑戦されて、まだ誰もクリアしていない。'],
  [/^This stage now carries your name: (.+)\. It leaves the list and won't have children\.$/, (m) => 'このステージに名前が残る: ' + keep(m[1]) + '。一覧から外れ、子は生まない。'],
  [/^Floor (\d+) \/ (\d+)$/, (m) => m[1] + ' / ' + m[2] + '階'],
  [/^([\d.]+) s left$/, (m) => '残り' + m[1] + '秒'],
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
  // 何文かがつながったもの（'Black belt is under 18 s. Grandmaster is under 12 s.' など）は文ごとに訳す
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
