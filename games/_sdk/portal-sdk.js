/*
 * ポータルとゲームの橋渡し。
 * ゲームはこの window.Portal だけを呼ぶ。ポイント付与・アイテム購入・リワード広告は
 * 将来ここに足す。今は親ページに通知するだけで、何も付与しない。
 *
 * 結果はポータル側（GamePlayer.astro）が出す。ポータルに埋め込まれているとき（Portal.embedded）、
 * ゲームは自前の結果画面を出さず、Portal.onRestart で「Play again」を受けて即座に次の回を始める。
 *
 * 日本語表示（CLAUDE.md「言語」。本番でも残す）もここで受ける。埋め込まれているときはポータルが伝える言語だけに従い、
 * 単体で開いたときはゲーム自身の ?lang=ja / ?lang=en（端末に覚える）に従う。日本語のときだけ ../_shared/ja.js を読み、
 * DOM の文と canvas に描く文を訳す。ゲーム側は何もしなくてよい（Portal.lang で今の言語は読める）。
 */
(function () {
  var parentOrigin = '*';
  try { if (document.referrer) parentOrigin = new URL(document.referrer).origin; } catch (e) {}
  var embedded = window.parent !== window;
  var restartHandlers = [];
  var sdkSrc = (document.currentScript && document.currentScript.src) || location.href;
  var jaLoading = null;
  function setLang(lang) {
    if (lang !== 'ja' || jaLoading) return;
    window.Portal.lang = 'ja';
    jaLoading = import(new URL('../_shared/ja.js', sdkSrc).href).then(function (ja) {
      ja.patchCanvas();
      if (document.body) ja.translateDom();
      else document.addEventListener('DOMContentLoaded', function () { ja.translateDom(); });
    }).catch(function (err) { console.error(err); });
  }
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
    if (!m || m.source !== 'portal') return;
    if (m.type === 'lang') return setLang(m.lang);
    if (m.type !== 'restart') return;
    restartHandlers.forEach(function (fn) { try { fn(); } catch (err) { console.error(err); } });
  });
  window.Portal = {
    version: 2,
    /** ポータルに埋め込まれているか */
    embedded: embedded,
    /** 表示言語。ふだんは 'en'。日本語表示のときは 'ja' */
    lang: 'en',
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
  // 単体で開いたときだけ、ゲーム自身の ?lang を使う（埋め込み時はポータルの言語が優先）
  if (!embedded) {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q === 'ja' || q === 'en') localStorage.setItem('asobiba:lang', q);
      setLang(localStorage.getItem('asobiba:lang'));
    } catch (e) {}
  }
})();
