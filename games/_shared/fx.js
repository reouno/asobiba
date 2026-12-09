/*
 * ゲーム共通の演出ヘルパー（効果音・マスコットSVG）。外部ファイルなし。
 * 効果音は WebAudio で合成するので音声ファイルのダウンロードは不要。
 */
(function () {
  var ctx = null, KEY = 'asobiba:muted', muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  function ac() {
    if (!ctx) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, slide) {
    if (muted) return; var c = ac(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  // マスコット Kira（Gemini 生成イラスト、_shared/art/kira-<mood>.webp、各 12KB 以下）
  var ART = (function () {
    var cur = document.currentScript && document.currentScript.src;
    return cur ? cur.replace(/fx\.js(\?.*)?$/, 'art/') : '../_shared/art/';
  })();
  function mascot(mood, size) {
    var m = mood === 'cheer' || mood === 'oops' ? mood : 'happy';
    return '<img src="' + ART + 'kira-' + m + '.webp" width="' + size + '" height="' + size +
      '" alt="" draggable="false" style="object-fit:contain;user-select:none">';
  }
  window.FX = {
    unlock: function () { ac(); },
    isMuted: function () { return muted; },
    toggleMute: function () { muted = !muted; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} return muted; },
    /** 正解音。n が大きいほど音程が上がる */
    blip: function (n) { tone(520 * Math.pow(2, (n % 24) / 24), 0.09, 'triangle', 0.18); },
    miss: function () { tone(180, 0.18, 'square', 0.08, 90); },
    count: function (go) { tone(go ? 880 : 440, go ? 0.3 : 0.12, 'triangle', 0.2); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { tone(f, 0.18, 'triangle', 0.18); }, i * 90); }); },
    coin: function () { tone(988, 0.06, 'square', 0.07); setTimeout(function () { tone(1319, 0.12, 'square', 0.07); }, 60); },
    hit: function () { tone(300, 0.35, 'sawtooth', 0.12, 60); },
    levelUp: function () { [659, 880, 1175].forEach(function (f, i) { setTimeout(function () { tone(f, 0.12, 'triangle', 0.15); }, i * 70); }); },
    mascot: mascot
  };
})();
