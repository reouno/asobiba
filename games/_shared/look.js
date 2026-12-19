/*
 * ボットが先にいる場のゲーム（Uncleared、Oversteer）のキャンバスで共通の描き方。
 * 値と決まりは docs/art.md の1節（色の表、字体、出来事の強さの段、奥行きとざらつき）。
 * 描き方だけで、動き・入力・当たり判定・時間には触れない。
 */

/** 字体。読み込みは最初に頼んでおき、間に合わないあいだはシステムの字体で描く（始まりを待たせない） */
const FAMILY = "'Archivo', system-ui, -apple-system, 'Segoe UI', sans-serif";
try { document.fonts && document.fonts.load("700 16px 'Archivo'"); } catch (e) {}
/** 太い字（700 以上。キャンバスでは時間、差、WIN! などの数字と見出し）は幅を詰めた形（75%）。ふつうの字は幅 100 */
export const FONT = (s, w = 700, narrow = w >= 700) => `${w} ${narrow ? 'condensed ' : ''}${s}px ${FAMILY}`;

/** ざらつき: 止まった細かい粒。遊ぶ場の全体に、不透明度 3〜5% で。動かさない */
let grainPat = null;
export function grain(g, x, y, w, h, alpha = 0.03) {
  if (alpha <= 0) return;
  if (!grainPat) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const cx = c.getContext('2d'), d = cx.createImageData(128, 128);
    // 決まった種で作る（開くたびに粒の並びが変わらない）
    let s = 7;
    for (let i = 0; i < d.data.length; i += 4) {
      s = (s * 1103515245 + 12345) >>> 0;
      const v = (s >>> 24) > 127 ? 255 : 0;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = ((s >>> 16) & 255) > 150 ? 255 : 0;
    }
    cx.putImageData(d, 0, 0);
    grainPat = g.createPattern(c, 'repeat');
  }
  g.save(); g.globalAlpha = alpha; g.fillStyle = grainPat; g.fillRect(x, y, w, h); g.restore();
}

/**
 * 揺れ（出来事の強さの段の「中」と「大」）。向きを決め、なめらかに減らす。毎 tick の乱数で飛ばさない。回さない。
 * 描画だけを動かす。amp は px（中 2〜3、大 6〜8）、len は消えるまでの tick（中 6、大 12〜18）。
 */
export function shakeStart(fx, tick, amp, angle, len) { fx.shk = { t: tick, amp, ax: Math.cos(angle), ay: Math.sin(angle), len }; }
export function shakeOffset(fx, tick) {
  const s = fx.shk;
  if (!s) return [0, 0];
  const k = tick - s.t;
  if (k < 0 || k > s.len) return [0, 0];
  const m = s.amp * Math.pow(1 - k / s.len, 2) * Math.cos(k * 1.3);
  return [s.ax * m, s.ay * m];
}

/** 何度も鳴る音の高さを少しずらす（2〜4%）。描画と音だけで使い、ゲームの決まりには使わない */
export const jit = () => 0.97 + Math.random() * 0.06;
