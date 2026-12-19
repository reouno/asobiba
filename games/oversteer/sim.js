/*
 * Oversteer の中身（ゲーム画面・試験用スクリプトで共通。あとでサーバーの検算にも使う）。
 * レベル n は種から決まり、動きはすべて「レベル開始からの tick（1/60 秒）」と入力だけで決まる。
 * 同じレベルと同じ入力なら、どこで動かしても同じ結果になるように、三角関数は自前の多項式で計算する
 * （Math.sin / Math.cos / Math.pow はブラウザごとに丸めが違いうる）。使う演算は + - * / と Math.sqrt、Math.floor、Math.round だけ。
 *
 * 遊び方: 車は勝手に前へ加速する。入力は「左に切る / 右に切る / まっすぐ」だけ。
 * 速いほどタイヤが横に流れ（ドリフト）、流れている間は速さが落ちる。壁に触れたら終わり。
 * ゴールの線を越えるまでの時間を競う。ボットはこの動きの上で入力を探して、先にタイムを出している。
 */
export const W = 360;          // 画面の論理座標の横幅（描くとき用）
export const TPS = 60;         // 1 秒あたりの tick
export const CR = 7;           // 車の当たりの半径
export const STEP = 6;         // コースの中心線の点の間隔
// 車の動き（1 tick あたり）
export const ACC = 0.075;      // 前への加速
export const VMAX = 6.2;       // 最高速（前への空気抵抗でここに落ち着く）
export const TURN = 0.058;     // 切ったときの向きの変わり方（rad / tick、速さ V_TURN 以上のとき）
export const V_TURN = 2.4;     // これより遅いと、向きの変わり方が速さに比例して小さくなる
export const GRIP_LO = 0.78;   // 横の流れが残る割合（遅いとき。小さいほどよく食いつく）
export const GRIP_HI = 0.955;  // 横の流れが残る割合（最高速のとき）
export const SLIP_DRAG = 0.028; // 横に流れている分だけ前の速さが落ちる割合
export const START_WAIT = 0;   // 合図からすぐ走り出す
export const DT = 4;           // ボットが入力を変えられる間隔（tick）。人はいつでも変えられる
export const MAX_INPUTS = 4000; // 今は使っていない（あとでサーバーで確かめるときの上限）。傾きの操作は切る・戻すを細かく繰り返すので、制限時間の tick 数より多めに

// ---- 自前の三角関数（どこで計算しても同じ値） ----
const PI = 3.141592653589793, TAU = 6.283185307179586, HALF = 1.5707963267948966;
function sinR(x) {
  // x を [-π, π] に
  if (x > PI || x < -PI) { const k = Math.floor((x + PI) / TAU); x -= k * TAU; }
  // [-π/2, π/2] に折り返す
  if (x > HALF) x = PI - x; else if (x < -HALF) x = -PI - x;
  const x2 = x * x;
  // テイラー展開（13 次まで。|x| ≤ π/2 で誤差 1e-9 程度）
  return x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72 * (1 - x2 / 110 * (1 - x2 / 156))))));
}
export const sin = sinR;
export const cos = (x) => sinR(x + HALF);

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

/**
 * レベル n（1 から）。v は同じ n の作り直しの番号（ボットが走りきれなかったとき増やす）。
 * 返り値 st: { n, v, width, xs, ys, hs, ss, len, finish, limit }
 *   xs, ys: 中心線の点、hs: その点での向き、ss: スタートからの距離。finish: ゴールの線の距離
 */
export function level(n, v = 0) {
  for (let tries = 0; tries < 400; tries++) {
    const st = build(n, v, tries);
    if (st) return st;
  }
  throw new Error('level: コースを作れなかった ' + n);
}

function build(n, v, tries) {
  const R = rng(n * 7919 + v * 104729 + tries * 1299709 + 17);
  const u = clamp((n - 1) / 40, 0, 1); // 難しさ（レベル 41 で頭打ち）
  const width = Math.round(lerp(128, 74, Math.sqrt(u)));
  const rmin = Math.max(width * 0.62, lerp(150, 50, u));
  const rmax = lerp(360, 220, u);
  const segs = Math.round(lerp(9, 18, u)) + Math.floor(R() * 3);
  const xs = [0], ys = [0], hs = [-HALF], ss = [0];
  let x = 0, y = 0, h = -HALF, s = 0;
  // 重なりの確かめ用の格子（点の番号）
  const CELL = 64, grid = new Map();
  const key = (cx, cy) => cx * 100003 + cy;
  const addGrid = (i) => { const k = key(Math.floor(xs[i] / CELL), Math.floor(ys[i] / CELL)); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(i); };
  addGrid(0);
  const need = width * 1.9; // 離れた所どうしの中心線の距離の下限（壁と壁のすき間を空ける）
  const ok = (px, py, ps) => {
    const cx = Math.floor(px / CELL), cy = Math.floor(py / CELL), r = Math.ceil(need / CELL);
    for (let a = cx - r; a <= cx + r; a++) for (let b = cy - r; b <= cy + r; b++) {
      const list = grid.get(key(a, b)); if (!list) continue;
      for (const i of list) {
        if (ps - ss[i] < need * 2.2) continue; // すぐ後ろの点は数えない
        const dx = xs[i] - px, dy = ys[i] - py;
        if (dx * dx + dy * dy < need * need) return false;
      }
    }
    return true;
  };
  // 1 区間を足す。曲がり具合 k（1/半径、左は負）で len だけ進む。重なったら false
  const push = (k, len) => {
    const steps = Math.max(1, Math.round(len / STEP));
    const nx = [], ny = [], nh = [];
    let px = x, py = y, ph = h, ps = s;
    for (let i = 0; i < steps; i++) {
      ph += k * STEP;
      px += cos(ph) * STEP; py += sin(ph) * STEP; ps += STEP;
      if (!ok(px, py, ps)) return false;
      nx.push(px); ny.push(py); nh.push(ph);
    }
    for (let i = 0; i < steps; i++) { xs.push(nx[i]); ys.push(ny[i]); hs.push(nh[i]); s += STEP; ss.push(s); addGrid(xs.length - 1); }
    x = px; y = py; h = ph;
    return true;
  };
  if (!push(0, 210)) return null;
  let lastSide = 0;
  for (let i = 0; i < segs; i++) {
    let done = false;
    for (let a = 0; a < 12 && !done; a++) {
      const kind = R();
      if (kind < 0.28 && i > 0) {
        done = push(0, lerp(90, 320, R()));
      } else {
        // 同じ向きばかり続けない（続けるとコースが渦になりやすい）
        let side = R() < 0.5 ? -1 : 1;
        if (side === lastSide && R() < 0.55) side = -side;
        const q = R(), rad = lerp(rmin, rmax, q * Math.sqrt(q));
        const ang = lerp(0.6, lerp(2.2, 3.0, u), R());
        // S 字（切り返し）: 難しいレベルほど増える
        if (R() < lerp(0.15, 0.45, u)) {
          const r2 = lerp(rmin, rmax, R());
          done = push(side / rad, rad * ang * 0.6) && push(-side / r2, r2 * lerp(0.6, 1.8, R()));
          lastSide = -side;
        } else {
          done = push(side / rad, rad * ang);
          lastSide = side;
        }
      }
    }
    if (!done) return null;
  }
  if (!push(0, 150)) return null;
  const finish = s - 90;          // ゴールの線（その先に少しだけ走る余白）
  if (finish < 1500) return null;
  return { n, v, width, xs, ys, hs, ss, len: s, finish, limit: 60 * TPS };
}

// ---- 車 ----
export function startCar(st) {
  return { x: st.xs[0], y: st.ys[0] + 0, h: -HALF, vx: 0, vy: 0, i: 0, s: 0, side: 0, steer: 0 };
}

/**
 * 1 tick 進める。steer: -1 左 / 0 まっすぐ / 1 右。
 * 返り値: 0 走っている、1 ゴールした、-1 壁に当たった
 */
export function stepCar(st, c, steer) {
  c.steer = steer;
  const ch = cos(c.h), sh = sin(c.h);
  // 前と横の速さに分ける
  let f = c.vx * ch + c.vy * sh, l = -c.vx * sh + c.vy * ch;
  const sp = Math.sqrt(f * f + l * l);
  // 向きを変える（遅いほど小さく）
  if (steer) c.h += steer * TURN * (sp < V_TURN ? sp / V_TURN : 1);
  // 前へ加速（最高速に近いほど弱く）
  f += ACC * (1 - f / VMAX);
  // 横の流れ: 速いほど残る（ドリフト）。流れている分だけ前の速さが落ちる
  const keep = lerp(GRIP_LO, GRIP_HI, clamp(sp / VMAX, 0, 1));
  const al = l < 0 ? -l : l;
  f -= al * SLIP_DRAG;
  if (f < 0) f = 0;
  l *= keep;
  // 速さは古い向きのまま世界の速さに戻す。向きだけ先に変わるので、次の tick で前の速さの一部が横の流れになる（ドリフト）
  c.vx = f * ch - l * sh; c.vy = f * sh + l * ch;
  c.x += c.vx; c.y += c.vy;
  return locate(st, c);
}

/** 中心線上のいちばん近い所を探して、進んだ距離と中心からのずれを入れる。壁・ゴールを判定 */
export function locate(st, c) {
  const { xs, ys, ss } = st, n = xs.length;
  let best = Infinity, bi = c.i, bt = 0;
  const lo = Math.max(0, c.i - 12), hi = Math.min(n - 2, c.i + 24);
  for (let i = lo; i <= hi; i++) {
    const ax = xs[i], ay = ys[i], dx = xs[i + 1] - ax, dy = ys[i + 1] - ay;
    const L = dx * dx + dy * dy;
    let t = ((c.x - ax) * dx + (c.y - ay) * dy) / L;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + dx * t - c.x, py = ay + dy * t - c.y;
    const d = px * px + py * py;
    if (d < best) { best = d; bi = i; bt = t; }
  }
  c.i = bi;
  c.s = ss[bi] + (ss[bi + 1] - ss[bi]) * bt;
  // 左右どちら側か（中心線の進む向きに対して右が正）
  const dx = xs[bi + 1] - xs[bi], dy = ys[bi + 1] - ys[bi];
  const cross = dx * (c.y - ys[bi]) - dy * (c.x - xs[bi]);
  const d = Math.sqrt(best);
  c.side = cross < 0 ? -d : d;
  if (d > st.width / 2 - CR) return -1;
  if (c.s >= st.finish) return 1;
  return 0;
}

// ---- 入力 ----
// 入力は [tick, steer] の列（steer が変わった tick だけ）。tick は増える順
export function validInputs(inputs, max = MAX_INPUTS) {
  if (!Array.isArray(inputs) || inputs.length > max) return false;
  let last = -1;
  for (const e of inputs) {
    if (!Array.isArray(e) || e.length !== 2) return false;
    const [t, s] = e;
    if (!Number.isInteger(t) || t < 0 || t <= last || (s !== -1 && s !== 0 && s !== 1)) return false;
    last = t;
  }
  return true;
}

/** 入力で最後まで動かす。{ result: 'finish' | 'wall' | 'time', ticks } */
export function simulate(st, inputs) {
  const c = startCar(st);
  let k = 0, steer = 0;
  for (let t = 0; t < st.limit; t++) {
    while (k < inputs.length && inputs[k][0] <= t) steer = inputs[k++][1];
    const r = stepCar(st, c, steer);
    if (r === 1) return { result: 'finish', ticks: t + 1 };
    if (r === -1) return { result: 'wall', ticks: t + 1, s: c.s };
  }
  return { result: 'time', ticks: st.limit, s: c.s };
}

/** 動いた跡（tick ごとの x, y, 向き, 進んだ距離, 切り方）。ゴーストと比べに使う */
export function trace(st, inputs) {
  const c = startCar(st), out = { x: [], y: [], h: [], s: [], steer: [], end: null };
  let k = 0, steer = 0;
  out.x.push(c.x); out.y.push(c.y); out.h.push(c.h); out.s.push(0); out.steer.push(0);
  for (let t = 0; t < st.limit; t++) {
    while (k < inputs.length && inputs[k][0] <= t) steer = inputs[k++][1];
    const r = stepCar(st, c, steer);
    out.x.push(c.x); out.y.push(c.y); out.h.push(c.h); out.s.push(c.s); out.steer.push(steer);
    if (r !== 0) { out.end = { result: r === 1 ? 'finish' : 'wall', ticks: t + 1 }; break; }
  }
  return out;
}

/** 跡 tr で、距離 s に初めて着いた tick（小数）。着かなければ null */
export function tickAt(tr, s) {
  const a = tr.s;
  let lo = 0, hi = a.length - 1;
  if (a[hi] < s) return null;
  // 距離はほぼ増える一方なので、二分探索で足りる
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] >= s) hi = m; else lo = m; }
  const d = a[hi] - a[lo];
  return lo + (d > 0 ? (s - a[lo]) / d : 0);
}

// ---- ボット ----
const clone = (c) => ({ x: c.x, y: c.y, h: c.h, vx: c.vx, vy: c.vy, i: c.i, s: c.s, side: c.side, steer: c.steer });

/**
 * ボット: DT tick ごとに左・まっすぐ・右のどれかを選ぶ。進んだ距離で並べ、速さの帯ごとに上位を残すビームサーチ。
 * 返り値 { inputs, ticks } または null（走りきれなかった）
 */
export function solve(st, { beam = 360, bins = 8, dt = DT } = {}) {
  let cur = [{ c: startCar(st), p: null, a: 0 }];
  let best = null;
  const per = Math.ceil(beam / bins);
  for (let t = 0; t < st.limit; t += dt) {
    const next = [];
    for (const node of cur) {
      for (const a of [-1, 0, 1]) {
        const c = clone(node.c);
        let r = 0, k = 0;
        for (; k < dt; k++) { r = stepCar(st, c, a); if (r) break; }
        if (r === -1) continue;
        const nn = { c, p: node, a, t: t + k + (r === 1 ? 1 : 0) };
        if (r === 1) { if (!best || nn.t < best.t) best = nn; continue; }
        next.push(nn);
      }
    }
    if (best && (!next.length || t + dt >= best.t)) break;
    if (!next.length) break;
    // 似た状態は1つにまとめる（距離・横のずれ・速さ・向きのずれの升目）
    const seen = new Map();
    for (const nn of next) {
      const c = nn.c, sp = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
      const dh = angleDiff(c.h, st.hs[c.i]);
      const k = `${Math.round(c.s / 5)},${Math.round(c.side / 6)},${Math.round(sp / 0.35)},${Math.round(dh / 0.12)}`;
      const o = seen.get(k);
      if (!o || o.c.s < c.s) seen.set(k, nn);
    }
    const uniq = [...seen.values()];
    // 速さの帯ごとに、進んだ距離の上位を残す（速すぎて次の角を曲がれない状態ばかりにならないように）
    const groups = Array.from({ length: bins }, () => []);
    for (const nn of uniq) {
      const c = nn.c, sp = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
      groups[Math.min(bins - 1, Math.floor((sp / VMAX) * bins))].push(nn);
    }
    cur = [];
    for (const gq of groups) { gq.sort((p, q) => q.c.s - p.c.s); for (let i = 0; i < Math.min(per, gq.length); i++) cur.push(gq[i]); }
  }
  if (!best) return null;
  // 入力の列にする（変わった所だけ）
  const acts = [];
  for (let nd = best; nd.p; nd = nd.p) acts.push(nd.a);
  acts.reverse();
  const inputs = [];
  let last = 0;
  acts.forEach((a, i) => { if (a !== last) { inputs.push([i * dt, a]); last = a; } });
  const res = simulate(st, inputs);
  if (res.result !== 'finish') return null;
  return { inputs, ticks: res.ticks };
}

export function angleDiff(a, b) {
  let d = a - b;
  if (d > PI || d < -PI) d -= Math.floor((d + PI) / TAU) * TAU;
  return d;
}

/**
 * 腕前を変えた bot（人の代わりの目安。人では測っていない）。
 * ボットの走った線を、腕前に応じて先読みの距離と反応の遅れを変えて追いかける。
 * skill 0〜1。rand は乱数。返り値は simulate と同じ形と入力
 */
export function playAsBot(st, line, skill, rand) {
  const c = startCar(st);
  const react = Math.round(lerp(14, 3, skill));          // 反応の遅れ（tick）
  const look = lerp(26, 52, skill);                       // 先読みの距離
  const sloppy = lerp(0.22, 0.03, skill);                 // 狙いのぶれ（横のずれ、コース幅に対して）
  const follow = lerp(0.35, 0.95, skill);                 // ボットの線にどれだけ寄せるか（残りは中心線）
  const inputs = [];
  let steer = 0, plan = [], noise = 0;
  for (let t = 0; t < st.limit; t++) {
    if (t % 6 === 0) noise = (rand() * 2 - 1) * sloppy * st.width;
    // 狙う点: 先読みの距離だけ先の、ボットの線と中心線の間
    const s2 = c.s + look + Math.sqrt(c.vx * c.vx + c.vy * c.vy) * 6;
    const k = tickAt(line, s2);
    let tx, ty;
    const j = Math.min(st.xs.length - 1, Math.round(s2 / STEP));
    const cx = st.xs[j], cy = st.ys[j];
    if (k != null) { const kk = Math.floor(k); tx = lerp(cx, line.x[kk], follow); ty = lerp(cy, line.y[kk], follow); }
    else { tx = cx; ty = cy; }
    const nh = st.hs[j];
    tx += -sin(nh) * noise; ty += cos(nh) * noise;
    const want = Math.atan2(ty - c.y, tx - c.x);
    const d = angleDiff(want, c.h);
    const s = d > 0.06 ? 1 : d < -0.06 ? -1 : 0;
    plan.push(s);
    const use = plan.length > react ? plan[plan.length - 1 - react] : 0;
    if (use !== steer) { inputs.push([t, use]); steer = use; }
    const r = stepCar(st, c, steer);
    if (r === 1) return { result: 'finish', ticks: t + 1, inputs };
    if (r === -1) return { result: 'wall', ticks: t + 1, inputs, s: c.s };
  }
  return { result: 'time', ticks: st.limit, inputs };
}

export const LEVELS = 30;
