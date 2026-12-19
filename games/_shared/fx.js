/*
 * ゲーム共通の演出ヘルパー（効果音・編集長の絵）。外部ファイルなし。
 * 効果音は WebAudio で合成するので音声ファイルのダウンロードは不要。
 * 打撃音はノイズ＋低音のドスで「バキッ」「バシッ」寄りにする。
 */
(function () {
  var ctx = null, KEY = 'asobiba:muted', muted = false, noiseBuf = null;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  function ac() {
    if (!ctx) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // まだ一度も触られていない（autoplay で止まっている）間の音は鳴らさない。
  // 止まったまま予約すると、最初のタップでカウントダウンの音がまとめて鳴ってしまう
  // ただしタップの最中に頼んだ音は、再開が間に合わなくても予約する（最初の1打を鳴らすため）
  // 触った直後（1秒以内）の音は、再開がまだ間に合っていなくても予約する（最初のタップの音を落とさない）。
  // それより後は止まっている間は鳴らさない（裏に回ったタブなどで音がたまって、戻ったときにまとめて鳴るのを防ぐ）
  var touchedAt = -1e9;
  function touched() { touchedAt = Date.now(); if (ctx && ctx.state === 'suspended') ctx.resume(); }
  ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown'].forEach(function (t) { addEventListener(t, touched, true); });
  function live() {
    var c = ac(); if (!c) return null;
    var tapping = navigator.userActivation ? navigator.userActivation.isActive : false;
    return c.state === 'running' || tapping || Date.now() - touchedAt < 1000 ? c : null;
  }
  function tone(freq, dur, type, vol, slide) {
    if (muted) return; var c = live(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  /** 短いノイズ（打撃・破裂）。filter の周波数で「バキッ」（高め）〜「ドン」（低め）を作る */
  function noise(dur, vol, freq, q) {
    if (muted) return; var c = live(); if (!c) return;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq || 1800; f.Q.value = q || 0.8;
    g.gain.setValueAtTime(vol || 0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(t); s.stop(t + dur + 0.02);
  }
  // 編集長（Gemini 生成のオリジナル、_shared/art/editor-<mood>.webp）
  var ART = (function () {
    var cur = document.currentScript && document.currentScript.src;
    return cur ? cur.replace(/fx\.js(\?.*)?$/, 'art/') : '../_shared/art/';
  })();
  function editor(mood, size) {
    var m = mood === 'rage' || mood === 'smirk' ? mood : 'sneer';
    return '<img src="' + ART + 'editor-' + m + '.webp" width="' + size + '" height="' + size +
      '" alt="" draggable="false" style="object-fit:contain;user-select:none">';
  }
  window.FX = {
    unlock: function () { ac(); },
    isMuted: function () { return muted; },
    toggleMute: function () { muted = !muted; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} return muted; },
    /** 板が割れる音。n が大きいほど少し高く（連打の気持ちよさ） */
    smash: function (n) { noise(0.12, 0.35, 1400 + (n % 25) * 60, 0.9); tone(140, 0.09, 'square', 0.12, 60); },
    /** 叩きつけ（ハエたたき） */
    slam: function () { noise(0.18, 0.4, 700, 0.6); tone(90, 0.2, 'sine', 0.3, 40); },
    /** 空振り・まちがい */
    miss: function () { tone(160, 0.16, 'square', 0.08, 80); },
    count: function (go) { tone(go ? 880 : 440, go ? 0.25 : 0.1, 'square', 0.12); },
    /** 体当たり（ハエ同士のぶつかり） */
    bump: function () { noise(0.08, 0.25, 500, 1.2); tone(180, 0.08, 'square', 0.08, 90); },
    /** 決着（重い一撃） */
    ko: function () { noise(0.45, 0.5, 400, 0.5); tone(70, 0.5, 'sawtooth', 0.18, 30); },
    win: function () { [392, 523, 659, 784].forEach(function (f, i) { setTimeout(function () { tone(f, 0.16, 'square', 0.1); }, i * 80); }); },
    coin: function () { tone(988, 0.06, 'square', 0.07); setTimeout(function () { tone(1319, 0.12, 'square', 0.07); }, 60); },
    blip: function (n) { tone(520 * Math.pow(2, (n % 24) / 24), 0.08, 'triangle', 0.15); },
    /** 素の音（ゲームごとに組み合わせる）。tone(周波数, 長さ, 波形, 音量, 終わりの周波数)、noise(長さ, 音量, 帯域の中心, 鋭さ) */
    tone: tone,
    noise: noise,
    levelUp: function () { [330, 440, 660].forEach(function (f, i) { setTimeout(function () { tone(f, 0.14, 'sawtooth', 0.1); }, i * 70); }); },
    editor: editor
  };
})();
