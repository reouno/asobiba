/*
 * ボットが先にいる場のゲーム（Uncleared、Oversteer）のキャンバスで共通の描き方。紙と墨（docs/art.md 1節、CANON.md P7）。
 * 描き方だけで、動き・入力・当たり判定・時間には触れない。
 */

/** 色（docs/art.md 1節の表）。文字に使う色は紙の上で 4.5:1 以上 */
export const C = {
  paper: '#eee8da', ink: '#16140f', sub: '#5c544a', shu: '#b42f1c', good: '#2e6b57',
  // rgba() に入れる形
  ink3: '22,20,15', shu3: '180,47,28', good3: '46,107,87', paper3: '238,232,218',
};

/** 字体。読み込みは最初に頼んでおき、間に合わないあいだはシステムの字体で描く（始まりを待たせない） */
const FAMILY = "'Archivo', system-ui, -apple-system, 'Segoe UI', sans-serif";
// 筆の字。数字は読みやすい楷書寄りの字（Yuji Syuku）、勝・機は筆の勢いの強い字（Yuji Boku）。どちらも使う字だけを切り出した
const BRUSH = "'Yuji Syuku Num', 'Yuji Boku Kan', 'Archivo', system-ui, sans-serif";
try { if (document.fonts) { document.fonts.load("700 16px 'Archivo'"); document.fonts.load("16px 'Yuji Syuku Num'", '0'); document.fonts.load("16px 'Yuji Boku Kan'", '勝機'); } } catch (e) {}
/** 太い字（700 以上）は幅を詰めた形（75%）。ふつうの字は幅 100 */
export const FONT = (s, w = 700, narrow = w >= 700) => `${w} ${narrow ? 'condensed ' : ''}${s}px ${FAMILY}`;
/** 筆の字（時間の大きな数字、記録の数字、勝、機） */
export const NUM = (s) => `400 ${s}px ${BRUSH}`;

/** 決まった種の乱数（開くたびに筆の形が変わらない） */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/**
 * 筆の一画（横向き）を一度だけ描いて取っておく。入りが太く、抜けがかすれる。毛の筋を何本も重ねる。
 * 描くときは drawImage で伸ばして使う（毎フレーム描き直さない。形がちらつかない）
 */
const strokes = new Map();
function stroke(col, v) {
  const key = col + v;
  if (strokes.has(key)) return strokes.get(key);
  // 一画は絵の左端から右端までいっぱいに描く（足場の見た目の端を、乗れる所の端と合わせるため）
  const SW = 256, SH = 40, c = canvas(SW, SH), g = c.getContext('2d'), rnd = rng(31 + v * 977);
  const x0 = 1, x1 = SW - 1, w = 24, hairs = 26;
  g.lineCap = 'round';
  for (let h = 0; h < hairs; h++) {
    const off = (h / (hairs - 1) - 0.5) * w, edge = Math.abs(off) / w * 2;
    // 上下の端の毛ほど早く切れる（抜けがかすれる）。真ん中の毛は左端から右端まで届かせる（見た目の端＝乗れる所の端）。
    // ところどころ墨が切れる（かすれの筋）のも上下の端の毛だけで、真ん中は途切れさせない
    const mid = edge < 0.5, stop = mid ? 1 : 1 - rnd() * 0.45 * (edge * edge + 0.1), start = mid ? 0 : 0.05 * edge * edge + rnd() * 0.02;
    g.strokeStyle = `rgba(${col},${0.55 + rnd() * 0.45})`; g.lineWidth = 1.1 + rnd() * 0.5;
    g.beginPath();
    let pen = false;
    for (let k = 0; k <= 32; k++) {
      // 太さ: 入りで押さえて太く、胴はほぼ同じ太さで少し揺れ、終わりで少し細る（矢印のように尖らせない）
      const t = start + (k / 32) * (stop - start), th = (0.82 + 0.3 * Math.exp(-t * 10)) * (1 - Math.pow(t, 5) * 0.35) * (1 + 0.07 * Math.sin(t * 7 + v));
      const x = x0 + (x1 - x0) * t, y = SH / 2 + off * th + Math.sin(t * 2.6 + v) * 1.2 + (rnd() - 0.5) * 0.5;
      const dry = !mid && t > 0.35 && rnd() < 0.05 + edge * 0.12;
      if (!pen || dry) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y);
    }
    g.stroke();
  }
  strokes.set(key, c);
  return c;
}
/**
 * 筆の線を x0〜x1、上端 y、太さ h で描く。v は形の番号（階ごとに変えると足場が同じ形に並ばない）。
 * from / to（0〜1）で一画の一部だけを描く（崩れる足場の切れ目、描いていく途中）
 */
export function brush(g, x0, y, x1, h, col = C.ink3, v = 0, from = 0, to = 1) {
  const s = stroke(col, v % 6), sw = s.width;
  if (x1 - x0 <= 0 || to <= from) return;
  // 一画の上下は線の太さより少し広い（毛のはみ出し）
  g.drawImage(s, sw * from, 0, sw * (to - from), s.height, x0, y - h * 0.25, x1 - x0, h * 1.5);
}

/** 判子（朱の四角に白抜きの字）。字は筆の字体。大きさごとに一度だけ描いて取っておく */
const seals = new Map();
export function seal(g, x, y, size, rot = 0.08, ch = '機') {
  const px = Math.max(8, Math.round(size * 3)), key = ch + px;
  let c = seals.get(key);
  if (!c) {
    c = canvas(px, px); const s = c.getContext('2d'), rnd = rng(px);
    s.fillStyle = C.shu; s.fillRect(0, 0, px, px);
    s.fillStyle = C.paper; s.font = NUM(px * 0.78); s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillText(ch, px / 2, px * 0.54);
    // 押したときのかすれ
    s.fillStyle = `rgba(${C.paper3},.45)`; for (let i = 0; i < px * 0.8; i++) s.fillRect(rnd() * px, rnd() * px, 1 + rnd() * px * 0.05, 1);
    // 字体が読み込まれる前に描いたものは取っておかない
    if (!document.fonts || document.fonts.check(`16px 'Yuji Boku Kan'`, ch)) seals.set(key, c);
  }
  g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(c, -size / 2, -size / 2, size, size); g.restore();
}

/** 墨のしぶき: 中心 (x, y) のまわりに粒を散らす。seed で形を決める（毎フレーム同じ形） */
export function splat(g, x, y, r, seed, k = 18, a = 1) {
  const rnd = rng(seed);
  g.fillStyle = `rgba(${C.ink3},${a})`;
  for (let i = 0; i < k; i++) {
    const an = rnd() * Math.PI * 2, d = r * (0.5 + rnd() * 1.4), s = 0.8 + rnd() * r * 0.12;
    g.beginPath(); g.arc(x + Math.cos(an) * d, y + Math.sin(an) * d, s, 0, Math.PI * 2); g.fill();
  }
}

/**
 * 紙の地: 地の色に、止まった細かい粒と短い繊維、遠くの薄墨のにじみ（縦の筆）と左右の細い柱。
 * 画面の大きさ（px）ごとに一度だけ描いて取っておき、毎フレームは貼るだけ。動かさない
 */
let paperCv = null;
export function paper(g, w, h, px) {
  const cw = Math.round(w * px), ch = Math.round(h * px);
  if (!paperCv || paperCv.width !== cw || paperCv.height !== ch) {
    paperCv = canvas(cw, ch);
    const p = paperCv.getContext('2d'), rnd = rng(41);
    p.scale(px, px);
    p.fillStyle = C.paper; p.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h * 0.06; i++) { p.fillStyle = `rgba(90,70,40,${0.08 * rnd()})`; p.fillRect(rnd() * w, rnd() * h, 1, 1); }
    p.strokeStyle = 'rgba(120,100,70,.08)'; p.lineWidth = 0.5;
    for (let i = 0; i < 140; i++) { const x = rnd() * w, y = rnd() * h; p.beginPath(); p.moveTo(x, y); p.quadraticCurveTo(x + rnd() * 10, y + rnd() * 6, x + rnd() * 18 - 9, y + rnd() * 14); p.stroke(); }
    // 遠くの薄墨（縦の筆を数本）と、左右の細い柱
    p.save(); p.globalAlpha = 0.03;
    for (let i = 0; i < 5; i++) { const x = w * 0.2 + rnd() * w * 0.6, bw = 40 + rnd() * 30; p.save(); p.translate(x, h); p.rotate(-Math.PI / 2); brush(p, -60, -bw / 2, h * (0.6 + rnd() * 0.3), bw, C.ink3, i); p.restore(); }
    p.restore();
    p.save(); p.globalAlpha = 0.18;
    for (const x of [w * 0.1, w * 0.9]) { p.save(); p.translate(x, h + 10); p.rotate(-Math.PI / 2); brush(p, 0, -1.5, h * 0.85, 3, C.ink3, x > w / 2 ? 4 : 5); p.restore(); }
    p.restore();
  }
  g.drawImage(paperCv, 0, 0, w, h);
}
/** 紙の地の一部（上の帯など）を貼り直す */
export function paperPart(g, x, y, w, h, W, H) {
  if (!paperCv) return;
  const kx = paperCv.width / W, ky = paperCv.height / H;
  g.drawImage(paperCv, x * kx, y * ky, w * kx, h * ky, x, y, w, h);
}

/**
 * 勝った瞬間（③）の朱の一閃: 画面を左下から右上へ斜めに横切る太い筆。k は描き始めからの tick。
 * 5 tick で引ききり、そのあとは動かない
 */
export function slash(g, W, H, cy, k) {
  const e = 1 - Math.pow(1 - Math.min(1, k / 5), 3);
  if (e <= 0) return;
  g.save(); g.translate(W / 2, cy); g.rotate(-0.42);
  const len = W * 1.6;
  brush(g, -len / 2, -26, -len / 2 + len * e, 52, C.shu3, 2, 0, e);
  g.restore();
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
