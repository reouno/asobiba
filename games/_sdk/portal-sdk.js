/*
 * ポータルとゲームの橋渡し。
 * ゲームはこの window.Portal だけを呼ぶ。ポイント付与・アイテム購入・リワード広告は
 * 将来ここに足す。今は親ページに通知するだけで、何も付与しない。
 *
 * 結果画面はポータル側（誌面の枠）が出す。ポータルに埋め込まれているとき（Portal.embedded）、
 * ゲームは自前の結果画面を出さず、Portal.onRestart で「再起」を受けて即座に次の回を始める。
 */
(function () {
  var parentOrigin = '*';
  try { if (document.referrer) parentOrigin = new URL(document.referrer).origin; } catch (e) {}
  var embedded = window.parent !== window;
  var restartHandlers = [];
  function send(type, data) {
    if (!embedded) return;
    var msg = { source: 'portal-sdk', type: type };
    for (var k in data) msg[k] = data[k];
    window.parent.postMessage(msg, parentOrigin);
  }
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent) return;
    if (parentOrigin !== '*' && e.origin !== parentOrigin) return;
    var m = e.data;
    if (!m || m.source !== 'portal' || m.type !== 'restart') return;
    restartHandlers.forEach(function (fn) { try { fn(); } catch (err) { console.error(err); } });
  });
  window.Portal = {
    version: 2,
    /** ポータルに埋め込まれているか */
    embedded: embedded,
    /** ゲームの読み込みが終わった */
    ready: function () { send('ready', {}); },
    /** 1回分のプレイが始まった（ポータルは結果の見開きを閉じる） */
    started: function () { send('start', {}); },
    /** スコアを報告。label は結果に添える一言（ランク名など、任意） */
    reportScore: function (value, label) { send('score', { value: Number(value), label: label ? String(label).slice(0, 40) : '' }); },
    /** ステージ進行を報告 */
    reportProgress: function (stage) { send('progress', { stage: Number(stage) }); },
    /** クリアを報告 */
    complete: function () { send('complete', {}); },
    /** ポータルの「再起」ボタンが押されたときに呼ばれる */
    onRestart: function (fn) { if (typeof fn === 'function') restartHandlers.push(fn); },
    /** リワード広告（将来）。今は常に false を返す */
    requestReward: function () { return Promise.resolve(false); },
    /** ゲーム内アイテム購入（将来）。今は常に失敗 */
    purchaseItem: function () { return Promise.resolve({ ok: false, reason: 'not_available' }); }
  };
})();
