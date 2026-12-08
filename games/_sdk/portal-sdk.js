/*
 * ポータルとゲームの橋渡し（初期版）。
 * ゲームはこの window.Portal だけを呼ぶ。ポイント付与・アイテム購入・リワード広告は
 * 将来ここに足す。初期版では親ページに通知するだけで、何も付与しない。
 */
(function () {
  var parentOrigin = '*';
  try { if (document.referrer) parentOrigin = new URL(document.referrer).origin; } catch (e) {}
  function send(type, data) {
    if (window.parent === window) return;
    var msg = { source: 'portal-sdk', type: type };
    for (var k in data) msg[k] = data[k];
    window.parent.postMessage(msg, parentOrigin);
  }
  window.Portal = {
    version: 1,
    /** ゲームの読み込みが終わった */
    ready: function () { send('ready', {}); },
    /** スコアを報告（将来: サーバー検証のうえポイント化） */
    reportScore: function (value) { send('score', { value: Number(value) }); },
    /** ステージ進行を報告 */
    reportProgress: function (stage) { send('progress', { stage: Number(stage) }); },
    /** クリアを報告 */
    complete: function () { send('complete', {}); },
    /** リワード広告（将来）。初期版は常に false を返す */
    requestReward: function () { return Promise.resolve(false); },
    /** ゲーム内アイテム購入（将来）。初期版は常に失敗 */
    purchaseItem: function () { return Promise.resolve({ ok: false, reason: 'not_available' }); }
  };
})();
