/*
 * Uncleared の中身（ゲーム画面・サーバー・試験用スクリプトで共通）。
 * レベル n は種から決まり、動きはすべて「レベル開始からの tick（1/60 秒）」だけで決まる。
 * だから同じレベルと同じ入力（押した tick と、押していた長さ）なら、どこで動かしても同じ結果になる
 * （サーバーはこれでクリアとタイムを確かめる）。
 *
 * 遊び方: ボタン1つ。押すと上へ跳ぶ。長く押すほど高く上がる（いちばん長くて2階ぶん）。
 * 動きはふつうの物理: 押した瞬間に上向きに蹴り出し、押している間は上向きの力がかかり（長さに上限あり）、
 * 力が切れたら重力だけで、なめらかな放物線を描く。上がる途中の足場は下からすり抜け、
 * 下りる途中で上から通った足場に乗る。崩れる足場が落ちたときも同じ動き。
 * 足場は左右に動いている。終わるのは、丸ノコに当たったとき、地面（階 0）に落ちたとき、時間切れのとき。
 * 地面に落ちたら終わり（最初の跳びで外して地面に戻ったときも）。途中の足場に落ちればそこから続く。
 * 上の足場は、今の階に着いてから待つほど広がる（早く跳ぶほど狭い）。2階上の足場はさらに狭い。
 * タイムを競う。レベルが進むと仕掛けが増える（風、丸ノコ、崩れる足場、向きの変わる風、消える足場）。
 *
 * 試作「勢い」（level の opt.swing。swing.json だけが使う）: 動いている足場から跳ぶと、跳んだ瞬間の足場の横の速さを
 * そのまま持って斜めに飛び、画面の端では跳ね返る。足場は階ごとに左右に離れて置かれ、真上に跳ぶだけでは届かない階がある。
 * 指定がなければ今までと同じ（横の速さ 0、端では止まる）。
 */
export const W = 360;          // 論理座標の横幅
export const GAP = 96;         // 階と階の高さ
export const PR = 9;           // プレイヤーの半径
export const TPS = 60;         // 1 秒あたりの tick
// 動き（高さは GAP を 1 とする単位、時間は tick）。1回の tick で: 力がかかっていれば速さ += THRUST、速さ -= G、高さ += 速さ
export const G = 0.5 / GAP;    // 重力
export const V0 = 0.09;        // 押した瞬間の上向きの速さ（蹴り出し）
export const THRUST = 0.004;   // 押している間の上向きの力（重力より弱い）
export const TMIN = 8;         // 力がかかる最短の tick（これより短く押しても同じ。軽いタップで高さがぶれないように）
export const TMAX = 28;        // 力がかかる最長の tick（これより長く押しても同じ）。軽いタップで1階、押しきると2階
export const GROW = 90;        // 上の足場が広がりきるまでの tick（着いてから数える）
export const G0 = 0.4;         // 着いた直後の上の足場の幅（広がりきった幅に対する割合）
export const DOUBLE_W = 0.7;   // 2階上の足場の幅（同じ待ち時間の1階上に対する割合）
export const RESPAWN = 30;     // 通しで丸ノコ・地面・時間切れで終わってから、同じレベルをやり直すまでの tick
export const MAX_WAIT = 300;   // bot が1つの階で待つ最長の tick（5 秒）
export const RUN_LEVELS = 20;  // 通しの部門のレベル数
export const AI_MIN = 3;       // AI が使う押しどころの幅の最小（tick）。1 tick の隙間は使わない
export const AI_MARGIN = 1;    // AI は押しどころの端から 1 tick 内側を押す
export const MAX_TAPS = 200;   // 1回の挑戦で受け付ける入力の数（時間切れまでに跳べるのは最大で約 180 回）

// ---- 乱数（種から決まる） ----
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;

// 仕掛けが初めて出るレベル。初めてのレベルでは多めに出して覚えさせる
export const INTRO = { hold: 3, wind: 5, saw: 8, crumble: 11, flip: 14, blink: 17 };
function share(n, start) {
  if (n < start) return 0;
  if (n === start) return 0.65;
  return Math.min(0.5, 0.22 + 0.012 * (n - start));
}

/**
 * レベル n（1 から）。v は同じ n の作り直しの番号（自動チェックに通らなかったとき増やす）。
 * 返り値 st: { n, floors, limit, list: [階 0..floors] }
 */
export function level(n, v = 0, opt = {}) {
  if (opt.swing) return swingLevel(n, v, opt);
  const rand = rng(Math.imul(n, 2654435761) ^ Math.imul(v + 1, 40503) ^ 0x51ed);
  const R = (a, b) => a + (b - a) * rand();
  const d = 1 - Math.exp(-(n - 1) / 28); // 難しさ 0（レベル1）→ 0.5（20）→ 1 に近づく
  // opt.floors・opt.ramp: 週のレベル（weekly.json）だけが使う。乱数を引く順は変えないので、ふだんのレベルは前と同じになる。
  // 崩れた階をビットで持つので 30 階まで
  const usual = Math.min(16, 7 + Math.floor((n - 1) / 4) + Math.floor(rand() * 2));
  const floors = opt.floors ? Math.min(30, opt.floors) : usual;
  const windP = Math.max(share(n, INTRO.wind), n === INTRO.flip ? 0.75 : 0);
  const list = [{ width: W, amp: 0, speed: 0, cycle: 1, phase: 0, dir: 1, mix: 0, dwell: 0, wind: 0, flip: 0, fphase: 0, saw: null, crumble: 0, blink: null }];
  for (let i = 1; i <= floors; i++) {
    // opt.ramp = [a, b, e]: 週のレベルだけ。階 i を「レベル k の足場」として作り、k を a から b へ徐々に上げる（前半はふつう、上ほど難しい）。
    // e は上がり方の曲がり（1 でまっすぐ、1 より小さいと早めに難しくなる）。指定がなければ k = n で、ふだんのレベルは前と同じ
    const k = opt.ramp ? Math.round(lerp(opt.ramp[0], opt.ramp[1], ((i - 1) / Math.max(1, floors - 1)) ** (opt.ramp[2] ?? 1))) : n;
    const dk = opt.ramp ? 1 - Math.exp(-(k - 1) / 28) : d;
    const windK = opt.ramp ? Math.max(share(k, INTRO.wind), k === INTRO.flip ? 0.75 : 0) : windP;
    const width = Math.max(52, R(0.9, 1.1) * lerp(124, 66, dk));
    const speed = R(0.8, 1.2) * lerp(0.9, 2.7, dk);
    const amp = (W - width) / 2 - 10;
    const dwell = Math.round(R(0, lerp(24, 8, dk)));
    const move = (2 * amp) / speed;
    const cycle = Math.max(2, Math.round(2 * (move + dwell)));
    const phase = rand(), dir = rand() < 0.5 ? -1 : 1, mix = rand();
    const wind = rand() < windK ? (rand() < 0.5 ? -1 : 1) * R(0.25, lerp(0.4, 0.75, dk)) : 0;
    const flip = wind && rand() < share(k, INTRO.flip) ? Math.round(R(100, 200)) : 0;
    const fphase = rand();
    const saw = rand() < share(k, INTRO.saw) ? { r: R(9, lerp(12, 17, dk)), speed: R(0.8, 1.2) * lerp(1.2, 3, dk), phase: rand() } : null;
    const crumble = i < floors && rand() < share(k, INTRO.crumble) ? Math.round(R(0.9, 1.1) * lerp(150, 80, dk)) : 0;
    const blink = rand() < share(k, INTRO.blink) ? { period: Math.round(R(90, 150)), duty: R(0.6, 0.72), phase: rand() } : null;
    list.push({ width, amp, speed, cycle, phase, dir, mix, dwell, wind, flip, fphase, saw, crumble, blink });
  }
  return { n, v, floors, limit: floors * 360, list };
}

/**
 * 勢いの試作のレベル（opt.swing、opt.d は難しさ 0〜1、opt.floors は階の数）。仕掛けはなく、足場の置き方だけで作る。
 * 足場は階ごとに中心 cx を持ち、その周りを小さく往復する。上の階の中心は下の階から左右に離して置くので、
 * 往復の範囲が重ならない階は、足場の勢いを使って斜めに跳ばないと届かない（端で跳ね返るのも使える）。
 * 1階目は地面（真ん中に立っている）から真上で届く所に置く。
 */
function swingLevel(n, v, opt) {
  const rand = rng(Math.imul(n + 7919, 2654435761) ^ Math.imul(v + 1, 40503) ^ 0x5ee1);
  const R = (a, b) => a + (b - a) * rand();
  const d = clamp(opt.d ?? 0.3, 0, 1), floors = Math.min(30, opt.floors || 10);
  const list = [{ width: W, amp: 0, speed: 0, cycle: 1, phase: 0, dir: 1, mix: 0, dwell: 0, wind: 0, flip: 0, fphase: 0, saw: null, crumble: 0, blink: null }];
  let cx = W / 2, side = rand() < 0.5 ? -1 : 1;
  for (let i = 1; i <= floors; i++) {
    const width = Math.max(50, R(0.9, 1.1) * lerp(84, 58, d));
    const amp = i === 1 ? R(30, 50) : R(14, lerp(34, 26, d));
    const speed = R(0.85, 1.15) * lerp(2.2, 3.2, d);
    const lo = width / 2 + amp + 6, hi = W - width / 2 - amp - 6;
    if (i > 1) {
      // たいていは反対側へ、ときどき同じ側へずらす
      if (rand() < 0.75) side = -side;
      const far = () => R(lerp(90, 120, d), lerp(150, 200, d));
      let next = cx + side * far();
      if (next < lo || next > hi) { side = -side; next = cx + side * far(); }
      cx = clamp(next, lo, hi);
    } else cx = clamp(W / 2 + R(-20, 20), lo, hi);
    const dwell = Math.round(R(0, lerp(16, 6, d)));
    const move = (2 * amp) / speed;
    const cycle = Math.max(2, Math.round(2 * (move + dwell)));
    list.push({ cx, width, amp, speed, cycle, phase: rand(), dir: rand() < 0.5 ? -1 : 1, mix: rand(), dwell,
      wind: 0, flip: 0, fphase: 0, saw: null, crumble: 0, blink: null });
  }
  return { n, v, floors, limit: floors * 360, list, swing: true };
}

// 0→1→0 の三角波。端で dwell だけ止まる
function triDwell(f, t) {
  const c = f.cycle;
  let u = (t + f.phase * c) % c;
  if (u < 0) u += c;
  const m = c / 2 - f.dwell;
  if (u < m) return u / m;
  if (u < c / 2) return 1;
  u -= c / 2;
  if (u < m) return 1 - u / m;
  return 0;
}

/** 階 i の足場の中心 x（tick t） */
export function platX(st, i, t) {
  const f = st.list[i];
  if (!f || f.amp <= 0) return f && f.cx != null ? f.cx : W / 2;
  const tri = triDwell(f, t) * 2 - 1;
  const u = ((t / f.cycle + f.phase) % 1 + 1) % 1;
  const sine = -Math.cos(2 * Math.PI * u);
  return (f.cx ?? W / 2) + f.amp * f.dir * lerp(tri, sine, f.mix);
}

/** 階 i の足場の横の速さ（tick t から t+1 へ動く量）。勢いの試作で、跳んだ瞬間にこれを持って飛ぶ */
export const platVX = (st, i, t) => (i === 0 ? 0 : platX(st, i, t + 1) - platX(st, i, t));

/** 階 i にある丸ノコの x（tick t）。y は階 i-1 と i のまん中 */
export function sawX(st, i, t) {
  const s = st.list[i].saw;
  const span = W - 2 * s.r;
  let u = (t * s.speed / span + s.phase) % 2;
  if (u < 0) u += 2;
  return s.r + span * (u < 1 ? u : 2 - u);
}

/** 階 i-1 と i のあいだの風（tick t）。向きの変わる風は flip tick ごとに逆になる */
export function windAt(st, i, t) {
  const f = st.list[i];
  if (!f || !f.wind) return 0;
  if (!f.flip) return f.wind;
  return Math.floor(t / f.flip + f.fphase) % 2 ? -f.wind : f.wind;
}

/** 階 i の足場が今あるか（消える足場） */
export function solidAt(st, i, t) {
  const b = st.list[i].blink;
  if (!b) return true;
  return ((t / b.period + b.phase) % 1 + 1) % 1 < b.duty;
}

/** 着地先の足場の幅。今の階に wait tick いたあと跳ぶとき。kind 2 は2階上 */
export function landWidth(st, i, wait, kind = 1) {
  const g = G0 + (1 - G0) * clamp(wait / GROW, 0, 1);
  return st.list[i].width * g * (kind === 2 ? DOUBLE_W : 1);
}

/** 階 f の上で、足場からのずれ dx のときの x */
export function posOn(st, f, dx, t) {
  return f === 0 ? W / 2 + dx : platX(st, f, t) + dx;
}

/** 今の階にいられる最後の tick（崩れる足場か時間切れ）と、そのときの理由 */
export function deadline(st, f, arrive) {
  const c = st.list[f].crumble;
  if (c && arrive + c < st.limit) return { t: arrive + c, reason: 'crumble' };
  return { t: st.limit, reason: 'time' };
}

/** 階 i の足場に、tick t に x で上から乗れるか。gone は崩れて落ちた階（ビット）、w は乗れる幅 */
function catches(st, i, x, t, gone, w) {
  if (i === 0) return true; // いちばん下は地面
  if (gone & (1 << i) || !solidAt(st, i, t)) return false;
  return Math.abs(x - platX(st, i, t)) <= w / 2;
}

/**
 * 空中で乗れる足場の幅。画面に見えている幅と同じにする（見えない所に乗ったり、見えている所をすり抜けたりしない）。
 * 跳んだ階 f より下は広がりきった幅、f は立っていた幅 sw、上の2つは跳んだときの待ち時間 wait の幅
 */
export function widthsFrom(st, f, sw, wait) {
  return (i) => (i === 0 ? W : i < f ? st.list[i].width : i === f ? sw : i === f + 1 ? landWidth(st, i, wait, 1)
    : i === f + 2 ? landWidth(st, i, wait, 2) : landWidth(st, i, 0, 1));
}

/** 押していた長さ h（tick）から、力がかかる tick の数 */
export const burnOf = (h) => clamp(h, TMIN, TMAX);

/** 空中の状態。x、高さ y（GAP 単位）、上向きの速さ vy、動き出してからの tick k、力がかかる tick の数 burn、横の速さ vx（勢いの試作だけ） */
export function airStart(x, y, vy, burn, vx = 0) { return { x, y, py: y, vy, k: 0, burn, vx }; }

/** 空中で1 tick 進める（tick t の位置へ） */
function airStep(st, a, t) {
  a.k++;
  if (a.k <= a.burn) a.vy += THRUST;
  a.vy -= G;
  a.py = a.y;
  a.y += a.vy;
  const x = a.x + a.vx + windAt(st, clamp(Math.ceil(a.y), 1, st.floors), t);
  if (!st.swing) { a.x = clamp(x, PR, W - PR); return; }
  // 勢いの試作: 画面の端で跳ね返る（横の速さの向きが逆になる）
  if (x < PR) { a.x = 2 * PR - x; a.vx = -a.vx; } else if (x > W - PR) { a.x = 2 * (W - PR) - x; a.vx = -a.vx; } else a.x = x;
}

/** この tick に動いた区間（高さ py → y）で丸ノコに当たったか。速く落ちても丸ノコをすり抜けない */
function sawOnPath(st, a, t) {
  const lo = Math.min(a.y, a.py), hi = Math.max(a.y, a.py);
  for (let i = Math.max(1, Math.floor(lo)); i <= Math.min(st.floors, Math.ceil(hi) + 1); i++) {
    const s = st.list[i].saw;
    if (!s) continue;
    const c = i - 0.5, dy = (clamp(c, lo, hi) - c) * GAP, dx = a.x - sawX(st, i, t), rr = s.r + PR - 3;
    if (dx * dx + dy * dy < rr * rr) return true;
  }
  return false;
}

/**
 * 空中で1 tick 進める（tick t の位置へ）。画面と、下の fly の両方がこれを使う（同じ入力なら同じ動きになる）。
 * 返り値: 丸ノコに当たったら -2、足場に乗ったらその階、どちらでもなければ -1
 */
export function airTick(st, a, t, gone, widthOf) {
  airStep(st, a, t);
  if (sawOnPath(st, a, t)) return -2;
  if (a.vy >= 0) return -1;
  // 下りている途中に上から通った足場（高さ py より下、y 以上）を、上から順に
  for (let i = Math.min(st.floors, Math.ceil(a.py) - 1); i >= Math.max(0, Math.ceil(a.y)); i--) {
    const w = widthOf(i);
    if (w > 0 && catches(st, i, a.x, t, gone, w)) return i;
  }
  return a.y <= 0 ? 0 : -1;
}

/**
 * 空中の動きを、着地か丸ノコまで進める。a は airStart の状態、t0 は動き出した tick。
 * 返り値: 乗った { ok: true, f, t, x, dx, w } / 丸ノコに当たった { ok: false, reason: 'saw', at, x }
 */
export function fly(st, a, t0, gone, widthOf) {
  for (let t = t0 + 1; ; t++) {
    const r = airTick(st, a, t, gone, widthOf);
    if (r === -2) return { ok: false, reason: 'saw', at: t, x: a.x };
    if (r >= 0) return { ok: true, f: r, t, x: a.x, dx: a.x - posOn(st, r, 0, t), w: widthOf(r) };
  }
}

/** 動き出して k tick 後の位置 { x, y }（見た目とゴースト用） */
export function airPos(st, x0, y0, vy0, burn, t0, k, vx0 = 0) {
  const a = airStart(x0, y0, vy0, burn, vx0);
  for (let j = 1; j <= k; j++) airStep(st, a, t0 + j);
  return { x: a.x, y: Math.max(0, a.y) };
}

/**
 * 階 f（足場からのずれ dx、arrive に着いた、立っている足場の幅 sw）から、tick t0 に押して h tick 押していた。
 * gone は崩れて落ちた階。返り値は fly と同じ
 */
export function jump(st, f, dx, t0, h, arrive = 0, gone = 0, sw = W) {
  return fly(st, airStart(posOn(st, f, dx, t0), f, V0, burnOf(h), launchVX(st, f, t0)), t0, gone, widthsFrom(st, f, sw, t0 - arrive));
}
/** 跳んだ瞬間に持つ横の速さ。勢いの試作だけ、立っている足場の速さ */
export const launchVX = (st, f, t) => (st.swing ? platVX(st, f, t) : 0);

/** 入力の形を確かめる: [[押した tick, 押していた tick], ...] */
export function validTaps(taps, max = MAX_TAPS) {
  return Array.isArray(taps) && taps.length <= max && taps.every((p) => Array.isArray(p) && p.length === 2 && Number.isInteger(p[0]) && p[0] >= 0 && p[0] < 1e6
    && Number.isInteger(p[1]) && p[1] >= 1 && p[1] <= TMAX);
}

/** 最初の状態（階 0 に立っている）。s = { f, dx, t（その階に着いた tick）, gone（崩れて落ちた階のビット）, w（立っている足場の幅） } */
export function startState() { return { f: 0, dx: 0, t: 0, gone: 0, w: W }; }

/**
 * 立っている状態 s から、tick tap に押して h tick 押していたところまで進める（その前に足場が崩れたら落ちる）。
 * segs を渡すと、ゴースト用の区間をそこに足していく。
 * 返り値: { s（次に立つ状態）, end: null | { cleared, floor, ticks, reason } }
 */
export function advance(st, s, tap, h, segs = null) {
  for (;;) {
    const dl = deadline(st, s.f, s.t);
    if (tap <= dl.t) break;
    if (segs) segs.push({ k: 'stand', f: s.f, dx: s.dx, from: s.t, to: dl.t });
    if (dl.reason === 'time') {
      if (segs) segs[segs.length - 1].dead = true;
      return { s, end: { cleared: false, floor: s.f, ticks: dl.t, reason: 'time' } };
    }
    // 崩れる足場: 足場ごと落ちる（速さ 0、力なし）。崩れた足場はこの挑戦のあいだ戻らない
    const x = posOn(st, s.f, s.dx, dl.t), gone = s.gone | (1 << s.f);
    const r = fly(st, airStart(x, s.f, 0, 0), dl.t, gone, widthsFrom(st, s.f, 0, 0));
    if (segs) segs.push({ k: 'air', x0: x, y0: s.f, vy0: 0, burn: 0, t0: dl.t, to: r.ok ? r.t : r.at, dead: !r.ok });
    if (!r.ok) return { s, end: { cleared: false, floor: s.f, ticks: r.at, reason: 'saw' } };
    const from = s.f;
    s = { f: r.f, dx: r.dx, t: r.t, gone, w: r.w };
    const e = late(st, s, segs) || ground(s, from, segs);
    if (e) return { s, end: e };
  }
  // 崩れて落ちているあいだに押していた（画面では空中の入力は効かない）
  if (tap < s.t) return { s, end: null };
  if (segs) segs.push({ k: 'stand', f: s.f, dx: s.dx, from: s.t, to: tap });
  const r = jump(st, s.f, s.dx, tap, h, s.t, s.gone, s.w);
  if (segs) segs.push({ k: 'air', x0: posOn(st, s.f, s.dx, tap), y0: s.f, vy0: V0, burn: burnOf(h), vx0: launchVX(st, s.f, tap), t0: tap, to: r.ok ? r.t : r.at, dead: !r.ok });
  if (!r.ok) return { s, end: { cleared: false, floor: s.f, ticks: r.at, reason: 'saw' } };
  const n = { f: r.f, dx: r.dx, t: r.t, gone: s.gone, w: r.w };
  if (n.f === st.floors) {
    // 時間切れのあとに最上階に着いてもクリアにしない
    if (segs) segs.push({ k: 'stand', f: n.f, dx: n.dx, from: n.t, to: Infinity, done: n.t <= st.limit });
    return { s: n, end: n.t <= st.limit ? { cleared: true, floor: n.f, ticks: n.t, reason: null } : { cleared: false, floor: n.f, ticks: st.limit, reason: 'time' } };
  }
  return { s: n, end: late(st, n, segs) || ground(n, s.f, segs) };
}
// 地面（階 0）に落ちたら終わり。floor は落ちる前に立っていた階
function ground(s, from, segs) {
  if (s.f !== 0) return null;
  if (segs) segs.push({ k: 'stand', f: 0, dx: s.dx, from: s.t, to: s.t, dead: true });
  return { cleared: false, floor: from, ticks: s.t, reason: 'ground' };
}
// 着いたときにもう時間切れなら終わり
function late(st, s, segs) {
  if (s.t <= st.limit) return null;
  if (segs) segs.push({ k: 'stand', f: s.f, dx: s.dx, from: s.t, to: s.t, dead: true });
  return { cleared: false, floor: s.f, ticks: st.limit, reason: 'time' };
}

/**
 * 入力の列でレベルを最初から動かす。空中の間の入力は無視する。
 * 返り値: { cleared, floor（最後に立っていた階）, top（その挑戦でいちばん上に立った階）, ticks, reason: 'saw'|'ground'|'time'|'quit'|null }
 * 失敗のときの ticks は終わった tick（通しのタイムに足す）。足場を外して下の階に落ちることがあるので、top は floor より上のことがある
 */
export function simulate(st, taps) {
  let s = startState(), top = 0;
  for (const p of taps) {
    if (!Array.isArray(p)) continue;
    const [tap, h] = p;
    if (!Number.isInteger(tap) || tap < s.t || !Number.isInteger(h) || h < 1 || h > TMAX) continue;
    top = Math.max(top, s.f);
    const r = advance(st, s, tap, h);
    if (r.end) return { ...r.end, top: Math.max(top, r.s.f, r.end.floor) };
    s = r.s;
  }
  return { cleared: false, floor: s.f, top: Math.max(top, s.f), ticks: s.t, reason: 'quit' };
}

/**
 * ゴースト用。入力の列を、時間ごとの区間に分ける。
 * 返り値: [{ k: 'stand', f, dx, from, to } | { k: 'air', x0, y0, vy0, burn, t0, to }]（終わりの区間に dead / done）
 */
export function trace(st, taps) {
  const segs = [];
  let s = startState();
  for (const p of taps) {
    const [tap, h] = p;
    if (tap < s.t) continue;
    const r = advance(st, s, tap, h, segs);
    if (r.end) return segs;
    s = r.s;
  }
  segs.push({ k: 'stand', f: s.f, dx: s.dx, from: s.t, to: Infinity });
  return segs;
}

/** trace の区間から tick t の位置 { x, y（GAP 単位の高さ）, done, dead } */
export function tracePos(st, segs, t) {
  for (const s of segs) {
    if (t > s.to && s !== segs[segs.length - 1]) continue;
    const dead = !!s.dead && t >= s.to;
    if (s.k === 'air') {
      const p = airPos(st, s.x0, s.y0, s.vy0, s.burn, s.t0, Math.max(0, Math.min(t, s.to) - s.t0), s.vx0 || 0);
      return { x: p.x, y: p.y, dead };
    }
    return { x: posOn(st, s.f, s.dx, Math.min(t, s.to === Infinity ? t : s.to)), y: s.f, done: !!s.done, dead };
  }
  return null;
}

/**
 * 状態 s で、tick from 以降に押して h tick 押していたとき、今より上の階に乗れる押しどころを、乗る階ごとに並べる。
 * 返り値: [{ start, end, len, to }]（max 個まで）
 */
export function windows(st, s, from, h, wait = MAX_WAIT, max = 99) {
  const out = [], last = Math.min(from + wait, deadline(st, s.f, s.t).t);
  let cur = null;
  for (let t = from; t <= last + 1; t++) {
    const r = t <= last ? jump(st, s.f, s.dx, t, h, s.t, s.gone, s.w) : null;
    const to = r && r.ok && r.f > s.f ? r.f : -1;
    if (cur && cur.to === to) { cur.end = t; continue; }
    if (cur && cur.to > 0) { out.push({ start: cur.start, end: cur.end, len: cur.end - cur.start + 1, to: cur.to }); if (out.length >= max) break; }
    cur = { to, start: t, end: t };
  }
  return out;
}

/**
 * AI（決まりの中で速い道を探す。いちばん速いとは限らない）。各階で、押す長さ holds のそれぞれについて、乗る階ごとに幅 AI_MIN 以上の押しどころを
 * 早い順に per 個試し、階ごとに着いた tick の早いものを beam 個残して進める。押すのは押しどころの左端から AI_MARGIN tick 内側。
 * 押しどころの決まり（AI_MIN・AI_MARGIN）の中では、beam 24・per 6・押す長さ 2 tick おきで、ほぼ探しきれる
 * （12-19 に広げた。beam 64・per 12・押す長さ 1 tick おきにしても、試した5レベルで速くならなかった）。
 * 決まりの外（1〜2 tick の押しどころ）を使えばもっと速い道があることがある。
 * 返り値: { cleared, taps, ticks }
 */
export function solveFast(st, { minWin = AI_MIN, margin = AI_MARGIN, beam = 24, per = 6, holds = AI_HOLDS } = {}) {
  const at = Array.from({ length: st.floors + 1 }, () => []);
  at[0].push({ ...startState(), taps: [] });
  for (let f = 0; f < st.floors; f++) {
    const seen = new Set();
    const states = at[f].sort((a, b) => a.t - b.t).filter((s) => {
      const key = s.t + ':' + Math.round(s.dx / 3);
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).slice(0, beam);
    for (const s of states) {
      for (const h of holds) {
        const byTo = {};
        for (const w of windows(st, s, s.t, h)) if (w.len >= minWin) (byTo[w.to] ||= []).push(w);
        for (const list of Object.values(byTo)) {
          for (const w of list.slice(0, per)) {
            const tap = w.start + margin;
            const r = jump(st, f, s.dx, tap, h, s.t, s.gone, s.w);
            if (!r.ok || r.f <= f) continue;
            at[r.f].push({ f: r.f, dx: r.dx, t: r.t, gone: s.gone, w: r.w, taps: s.taps.concat([[tap, h]]) });
          }
        }
      }
    }
    at[f] = [];
  }
  const done = at[st.floors].sort((a, b) => a.t - b.t)[0];
  if (!done) return { cleared: false, taps: [], ticks: 0 };
  const res = simulate(st, done.taps);
  return { cleared: res.cleared, taps: done.taps, ticks: res.ticks };
}
// AI が試す押す長さ（軽いタップから押しきるまで、2 tick おき）
export const AI_HOLDS = Array.from({ length: (TMAX - TMIN) / 2 + 1 }, (_, i) => TMIN + i * 2);

/**
 * 人に近い bot（試験用）。skill 0〜1。
 * 着いてから反応するまでに少しかかり、押す時刻と押す長さがずれる（どちらも腕前しだい）。
 * 腕前に合う幅の押しどころを待ち、上手なほど押しどころの早いほうを押す。上手な bot は押しきって2階上も狙う。
 */
export function playAsBot(st, skill, rand) {
  const sigma = 1 + (1 - skill) * 5;                 // 押す時刻のずれ（tick）
  const react = Math.round(10 + (1 - skill) * 16);    // 着いてから押せるようになるまで
  const z = 1.5 + (1 - skill) * 0.8;                   // 押しどころの端からどれだけ離して押すか（ずれの何倍）
  const want = Math.ceil(2 * z * sigma + 1);          // 欲しい押しどころの幅
  const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += rand(); return (s - 2) / 0.577; };
  // 軽いタップの長さ（上手なほど短くそろう）と、押しきるときの長さ（下手だと早く離しがち）
  const tapHold = () => Math.min(TMAX, Math.max(1, Math.round(5 + Math.abs(gauss()) * (1 + (1 - skill) * 3))));
  const longHold = () => Math.min(TMAX, Math.max(TMIN, TMAX + 4 - Math.round(Math.abs(gauss()) * (1 - skill) * 8)));
  const pick = (ws, to) => ws.find((x) => x.to === to && x.len >= want) || null;
  const taps = [];
  let s = startState();
  while (s.f < st.floors && taps.length < MAX_TAPS) {
    const from = s.t + react;
    const w1 = windows(st, s, from, TMIN, 240, 8), one = pick(w1, s.f + 1);
    let w = one, long = false;
    if (skill >= 0.6 && s.f + 2 <= st.floors && rand() < skill) {
      const two = pick(windows(st, s, from, TMAX, 240, 8), s.f + 2);
      // 2階上のほうが、1階ずつ2回より早く着きそうなら押しきる
      if (two && (!one || two.start + 50 < one.start + 33 + react + 33)) { w = two; long = true; }
    }
    if (!w) w = w1.filter((x) => x.to === s.f + 1).reduce((a, b) => (!a || b.len > a.len ? b : a), null);
    // 押しどころが見つからなければ、とりあえず跳ぶ（外れたら落ちて、乗った階からやり直す）
    let tap;
    if (!w) tap = from;
    else {
      // 押しどころが「押せるようになった時刻」から始まっているなら、左に端はない
      const aim = w.start === from ? from + sigma : w.start + Math.min((w.len - 1) / 2, z * sigma);
      tap = Math.max(s.t, Math.round(aim + gauss() * sigma));
    }
    const h = long ? longHold() : tapHold();
    taps.push([tap, h]);
    const r = advance(st, s, tap, h);
    if (r.end) break;
    s = r.s;
  }
  return simulate(st, taps);
}

/** 1つのレベルを、クリアするまで何回でもやり直したときの合計 tick（通しの部門と同じ数え方）。cap 回でやめる */
export function botLevelTime(st, skill, rand, cap = 40) {
  let total = 0;
  for (let i = 0; i < cap; i++) {
    const r = playAsBot(st, skill, rand);
    if (r.cleared) return { ticks: total + r.ticks, tries: i + 1 };
    total += r.ticks + RESPAWN;
  }
  return { ticks: total, tries: cap, gaveUp: true };
}

/** 通しの部門のタイム。attempts: [{ n, taps }]（レベル 1 から順に、各レベルは最後の1回だけクリア） */
export function runTime(levels, attempts) {
  let total = 0, n = 1;
  const splits = [];
  for (const a of attempts) {
    // レベル 20 をクリアしたあとに挑戦が続いていたら受け付けない（余った分を記録に使わせない）
    if (n > RUN_LEVELS) return null;
    if (!a || a.n !== n || !validTaps(a.taps)) return null;
    const st = levels(n);
    if (!st) return null;
    const r = simulate(st, a.taps);
    if (r.reason === 'quit') return null;
    total += r.ticks;
    if (r.cleared) { splits.push(total); n++; }
    else total += RESPAWN;
  }
  if (n <= RUN_LEVELS) return null;
  return { total, splits };
}
