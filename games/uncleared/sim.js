/*
 * Uncleared の中身（ゲーム画面・サーバー・試験用スクリプトで共通）。
 * ステージは 0〜1 の数 24 個（設定値の組）で決まり、動きはすべて「開始からの tick（1/60 秒）」だけで決まる。
 * だから同じ設定値と同じタップの tick 列なら、どこで動かしても同じ結果になる（サーバーはこれでクリアを確かめる）。
 *
 * 遊び方: ボタン1つ。押すと真上の階へ跳ぶ。上の足場は左右に動いていて、着地の瞬間に足場の上にいれば次の階へ。
 * 外れたら落ちて終わり。途中の階には、跳んでいる間に当たると終わりの丸ノコと、横に流される風がある。時間切れもある。
 */
export const W = 360;          // 論理座標の横幅
export const GAP = 96;         // 階と階の高さ
export const PR = 9;           // プレイヤーの半径
export const TPS = 60;         // 1 秒あたりの tick
export const GENES = 24;       // 設定値の数
export const MAX_WAIT = 300;   // bot が1つの階で待つ最長の tick（5 秒）
export const MIN_WINDOW = 4;   // 押してよい幅の最小（tick）。これより狭い階しかないステージは「理不尽」として出さない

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
function hash(v, k) {
  let x = (Math.floor(v * 1e6) ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;

// ---- 設定値の組 → ステージ ----
// 0 階数 / 1 足場の幅 / 2 上に行くほど狭く / 3 速さ / 4 上に行くほど速く / 5 動きの丸さ / 6 逆向きの割合
// 7 風の強さ / 8 風のある階の割合 / 9 丸ノコの割合 / 10 丸ノコの速さ / 11 丸ノコの大きさ / 12 跳ぶ時間
// 13 時間の余裕 / 14 端で止まる長さ / 15 階ごとの速さのばらつき / 16〜23 階ごとの配置の種
export function decode(g) {
  const floors = 8 + Math.round(g[0] * 10);
  const jump = Math.round(26 + g[12] * 18);
  const dwell = Math.round(g[14] * 40);
  const list = [{ width: W, amp: 0, speed: 0, cycle: 1, phase: 0, dir: 1, mix: 0, wind: 0, saw: null }];
  for (let i = 1; i <= floors; i++) {
    const s = g[16 + (i % 8)];
    const r = (k) => hash(s, i * 13 + k);
    const width = Math.max(34, 60 + g[1] * 70 - g[2] * 4 * i);
    const speed = (0.6 + g[3] * 2.0) * (1 + g[4] * 0.06 * i) * (1 + (r(1) - 0.5) * g[15]);
    const amp = (W - width) / 2 - 10;
    const move = (2 * amp) / speed;
    const cycle = Math.max(2, Math.round(2 * (move + dwell)));
    const wind = r(4) < g[8] ? (r(5) < 0.5 ? -1 : 1) * g[7] * 0.6 : 0;
    const saw = r(6) < g[9] * 0.7
      ? { r: 8 + g[11] * 10, speed: 0.8 + g[10] * 2.2, phase: r(7) }
      : null;
    list.push({ width, amp, speed, move, dwell, cycle, phase: r(2), dir: r(3) < g[6] ? -1 : 1, mix: g[5], wind, saw });
  }
  const limit = Math.round(floors * (jump + 60 + g[13] * 180));
  return { floors, jump, limit, list };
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
  if (!f || f.amp <= 0) return W / 2;
  const tri = triDwell(f, t) * 2 - 1;
  const u = ((t / f.cycle + f.phase) % 1 + 1) % 1;
  const sine = -Math.cos(2 * Math.PI * u);
  return W / 2 + f.amp * f.dir * lerp(tri, sine, f.mix);
}

/** 階 i にある丸ノコの x（tick t）。y は階 i-1 と i のまん中 */
export function sawX(st, i, t) {
  const s = st.list[i].saw;
  const span = W - 2 * s.r;
  let u = (t * s.speed / span + s.phase) % 2;
  if (u < 0) u += 2;
  return s.r + span * (u < 1 ? u : 2 - u);
}

/** 階 f の上で、足場からのずれ dx のときの x */
export function posOn(st, f, dx, t) {
  return f === 0 ? W / 2 + dx : platX(st, f, t) + dx;
}

/** 跳ぶ途中の高さ（0〜1 の割合 → 階の高さに足す分）。放物線で少し上まで行って降りる */
export function jumpLift(k, J) {
  const u = k / J;
  return u + 0.5 * u * (1 - u) * 1.2;
}

/**
 * 階 f（足場からのずれ dx）から tick t0 に跳ぶ。
 * 返り値: { ok, t, x, dx, reason: 'saw' | 'miss' | null, at }  at は失敗した tick
 */
export function tryJump(st, f, dx, t0) {
  const J = st.jump, to = st.list[f + 1];
  let x = posOn(st, f, dx, t0);
  for (let k = 1; k <= J; k++) {
    x = clamp(x + to.wind, PR, W - PR);
    if (to.saw) {
      const y = jumpLift(k, J);           // 0〜1+ （階 f からの高さ。GAP 単位）
      const dy = (y - 0.5) * GAP;
      const dxs = x - sawX(st, f + 1, t0 + k);
      const rr = to.saw.r + PR - 3;
      if (dxs * dxs + dy * dy < rr * rr) return { ok: false, t: t0 + k, x, dx: 0, reason: 'saw', at: t0 + k };
    }
  }
  const t = t0 + J, px = platX(st, f + 1, t), half = to.width / 2;
  if (Math.abs(x - px) > half) return { ok: false, t, x, dx: 0, reason: 'miss', at: t };
  return { ok: true, t, x, dx: x - px, reason: null, at: null };
}

/**
 * タップの tick 列でステージを最初から動かす。跳んでいる間のタップは無視する。
 * 返り値: { cleared, floor（たどり着いた階）, ticks, reason: 'saw'|'miss'|'time'|'quit'|null }
 */
export function simulate(st, taps) {
  let f = 0, dx = 0, t = 0;
  for (const tap of taps) {
    if (!Number.isInteger(tap) || tap < t) continue;
    if (tap > st.limit) return { cleared: false, floor: f, ticks: st.limit, reason: 'time' };
    const r = tryJump(st, f, dx, tap);
    if (!r.ok) return { cleared: false, floor: f, ticks: r.at, reason: r.reason };
    f++; dx = r.dx; t = r.t;
    if (f === st.floors) return t <= st.limit ? { cleared: true, floor: f, ticks: t, reason: null } : { cleared: false, floor: f, ticks: st.limit, reason: 'time' };
  }
  return { cleared: false, floor: f, ticks: t, reason: 'quit' };
}

/** 階 f（ずれ dx、tick from から）で、押せば成功する tick の幅を並べる: [{ start, end, len }] */
export function windows(st, f, dx, from, wait = MAX_WAIT) {
  const out = [];
  let s = -1;
  for (let t = from; t <= from + wait; t++) {
    const ok = tryJump(st, f, dx, t).ok;
    if (ok && s < 0) s = t;
    if ((!ok || t === from + wait) && s >= 0) { const e = ok ? t : t - 1; out.push({ start: s, end: e, len: e - s + 1 }); s = -1; }
  }
  return out;
}

/**
 * 上手な bot（自動チェック用）。各階で「幅が MIN_WINDOW 以上の窓」のまん中を押す。
 * 行き詰まったら1つ前の階の別の窓を試す（深さ優先、各階 3 候補まで）。
 * 返り値: { cleared, taps, ticks, narrowest（通った窓のいちばん狭い幅）, mean（平均の幅） }
 */
export function solve(st, minWin = MIN_WINDOW) {
  const taps = [], lens = [];
  let budget = 4000;
  function go(f, dx, t) {
    if (f === st.floors) return t <= st.limit;
    if (t > st.limit || --budget < 0) return false;
    const cands = windows(st, f, dx, t).filter((w) => w.len >= minWin).slice(0, 3);
    for (const w of cands) {
      const tap = Math.floor((w.start + w.end) / 2);
      const r = tryJump(st, f, dx, tap);
      if (!r.ok) continue;
      taps.push(tap); lens.push(w.len);
      if (go(f + 1, r.dx, r.t)) return true;
      taps.pop(); lens.pop();
    }
    return false;
  }
  const cleared = go(0, 0, 0);
  if (!cleared) return { cleared: false, taps: [], ticks: 0, narrowest: 0, mean: 0 };
  const res = simulate(st, taps);
  return { cleared: res.cleared, taps, ticks: res.ticks, narrowest: Math.min(...lens), mean: lens.reduce((a, b) => a + b, 0) / lens.length };
}

/**
 * 人に近い bot（世代交代の机上試験用）。skill 0〜1。
 * 押す時刻がずれる（ずれの大きさは腕前しだい）。狭い窓は見送って、腕前に合う幅の窓を待つ。
 */
export function playAsBot(st, skill, rand) {
  const sigma = 1.2 + (1 - skill) * 7;        // 押す時刻のずれ（tick）
  const want = Math.round(3 + (1 - skill) * 9); // 待ってでも欲しい窓の幅
  const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += rand(); return (s - 2) / 0.577; };
  const taps = [];
  let f = 0, dx = 0, t = 0;
  while (f < st.floors) {
    const ws = windows(st, f, dx, t + 6, 240);
    if (!ws.length) return simulate(st, taps.concat([t + 6]));
    const w = ws.find((x) => x.len >= want) || ws.reduce((a, b) => (b.len > a.len ? b : a));
    const tap = Math.max(t, Math.round((w.start + w.end) / 2 + gauss() * sigma));
    taps.push(tap);
    const r = tryJump(st, f, dx, tap);
    if (!r.ok) break;
    f++; dx = r.dx; t = r.t;
  }
  return simulate(st, taps);
}

/**
 * 自動チェック。公開してよいステージか。
 * - 上手な bot が時間内にクリアできる（「AIはクリアした」）
 * - 押してよい幅が MIN_WINDOW tick 以上の道がある（理不尽にしない）
 * - 腕前ふつうの bot が楽々クリアしない（退屈にしない）。20 回中 16 回以上クリアなら落とす
 */
export function check(genes) {
  const st = decode(genes);
  const best = solve(st);
  if (!best.cleared) return { ok: false, why: 'unsolvable', st };
  const rand = rng(Math.floor(genes[16] * 1e9) ^ 0x5eed);
  let wins = 0;
  for (let i = 0; i < 20; i++) if (playAsBot(st, 0.5, rand).cleared) wins++;
  if (wins >= 16) return { ok: false, why: 'too easy', st, best, casual: wins / 20 };
  return { ok: true, why: null, st, best, casual: wins / 20 };
}

// ---- 設定値を作る・変える ----
export function randomGenes(rand) {
  return Array.from({ length: GENES }, () => rand());
}
/** 少しずらす。各値を 1/4 の確率で、ふつう ±0.12 くらい動かす */
export function mutate(g, rand, rate = 0.25, size = 0.12) {
  const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += rand(); return (s - 2) / 0.577; };
  return g.map((v) => (rand() < rate ? clamp(v + gauss() * size, 0, 1) : v));
}
/** 2つを混ぜる（各値をどちらかから） */
export function cross(a, b, rand) {
  return a.map((v, i) => (rand() < 0.5 ? v : b[i]));
}
/** 親から、自動チェックを通る子を作る（通らなければ作り直す。最大 tries 回） */
export function child(parent, partner, rand, tries = 12) {
  for (let i = 0; i < tries; i++) {
    let g = partner && rand() < 0.5 ? cross(parent, partner, rand) : parent.slice();
    g = quant(mutate(g, rand));
    const c = check(g);
    if (c.ok) return { genes: g, check: c };
  }
  return null;
}
// 難しくする向きの設定値（最初の世代では小さめに引く）
const HARDER = [0, 2, 3, 4, 7, 8, 9, 10, 11, 15];
/** ゼロから、自動チェックを通るステージを作る。easy なら難しくする値を小さめに（最初の世代用） */
export function fresh(rand, easy = true, tries = 40) {
  for (let i = 0; i < tries; i++) {
    let g = randomGenes(rand);
    if (easy) for (const k of HARDER) g[k] *= 0.55;
    g = quant(g);
    const c = check(g);
    if (c.ok) return { genes: g, check: c };
  }
  return null;
}

/** 保存・送信と同じ桁に丸める。チェックした値と保存した値がずれると、通ったはずのステージが解けなくなるため */
export function quant(g) { return unpack(pack(g)); }
/** 送り合うときの形（小数 4 桁） */
export function pack(g) { return g.map((v) => Math.round(clamp(v, 0, 1) * 10000)); }
export function unpack(a) {
  if (!Array.isArray(a) || a.length !== GENES) return null;
  const g = a.map((v) => Number(v) / 10000);
  return g.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ? g : null;
}
