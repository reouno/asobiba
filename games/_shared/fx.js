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
  var STAR = 'M100 30 L125.9 74.4 L176.1 85.3 L141.8 123.6 L147 174.7 L100 154 L53 174.7 L58.2 123.6 L23.9 85.3 L74.1 74.4 Z';
  function mascot(mood, size) {
    var eyes;
    if (mood === 'oops') eyes = '<g fill="none" stroke="#2b2350" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M72 100 l12 8 -12 8"/><path d="M128 100 l-12 8 12 8"/><path d="M90 136 q10 -8 20 0"/></g>';
    else eyes = (mood === 'cheer' ? '<path d="M70 110 q12 -12 24 0" fill="none" stroke="#2b2350" stroke-width="6" stroke-linecap="round"/>' : '<ellipse cx="82" cy="107" rx="10" ry="14" fill="#2b2350"/><circle cx="85.5" cy="100" r="4" fill="#fff"/>') +
      '<ellipse cx="118" cy="107" rx="10" ry="14" fill="#2b2350"/><circle cx="121.5" cy="100" r="4" fill="#fff"/><path d="M91 128 Q100 140 109 128 Z" fill="#2b2350"/>';
    return '<svg viewBox="0 0 200 200" width="' + size + '" height="' + size + '" aria-hidden="true">' +
      '<path d="' + STAR + '" fill="#2b2350" stroke="#2b2350" stroke-width="26" stroke-linejoin="round"/>' +
      '<path d="' + STAR + '" fill="#ffd23f" stroke="#ffd23f" stroke-width="14" stroke-linejoin="round"/>' +
      '<ellipse cx="66" cy="128" rx="10" ry="5" fill="#ff7eb6"/><ellipse cx="134" cy="128" rx="10" ry="5" fill="#ff7eb6"/>' + eyes + '</svg>';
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
