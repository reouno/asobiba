/*
 * Uncleared の中身（ゲーム画面・サーバー・試験用スクリプトで共通）。
 * レベル n は種から決まり、動きはすべて「レベル開始からの tick（1/60 秒）」だけで決まる。
 * だから同じレベルと同じ入力（跳んだ tick と、1段か2段か）なら、どこで動かしても同じ結果になる
 * （サーバーはこれでクリアとタイムを確かめる）。
 *
 * 遊び方: ボタン1つ。押すと真上の階へ跳ぶ。押したまま HOLD tick 続けると2階まとめて跳ぶ。
 * 上の足場は左右に動いていて、着地の瞬間に足場の上にいれば次の階へ。外れたら真下へ落ち、
 * 落ちる途中で足場（なければいちばん下の地面）の上を通ったらそこに乗る。崩れる足場が落ちたときも同じ。
 * 終わるのは、丸ノコに当たったときと時間切れのときだけ。
 * 上の足場は、今の階に着いてから待つほど広がる（早く跳ぶほど狭い）。2段跳びの着地先はさらに狭い。
 * タイムを競う。レベルが進むと仕掛けが増える（風、丸ノコ、崩れる足場、向きの変わる風、消える足場）。
 */
export const W = 360;          // 論理座標の横幅
export const GAP = 96;         // 階と階の高さ
export const PR = 9;           // プレイヤーの半径
export const TPS = 60;         // 1 秒あたりの tick
export const J1 = 32;          // 1階跳ぶのにかかる tick
export const J2 = 46;          // 2階まとめて跳ぶのにかかる tick
export const HOLD = 12;        // これだけ押し続けたら2段跳び（それまでの跳び方は1段と同じ）
export const GROW = 90;        // 上の足場が広がりきるまでの tick（着いてから数える）
export const G0 = 0.4;         // 着いた直後の上の足場の幅（広がりきった幅に対する割合）
export const DOUBLE_W = 0.7;   // 2段跳びの着地先の幅（同じ待ち時間の1段跳びに対する割合）
export const RESPAWN = 30;     // 通しで丸ノコか時間切れで終わってから、同じレベルをやり直すまでの tick
export const MAX_WAIT = 300;   // bot が1つの階で待つ最長の tick（5 秒）
export const RUN_LEVELS = 20;  // 通しの部門のレベル数
export const AI_MIN = 3;       // AI が使う押しどころの幅の最小（tick）。1 tick の隙間は使わない
export const AI_MARGIN = 1;    // AI は押しどころの端から 1 tick 内側を押す
export const FALL_G = 0.5 / GAP; // 落ちるときの重力（GAP 単位 / tick²）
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
export function level(n, v = 0) {
  const rand = rng(Math.imul(n, 2654435761) ^ Math.imul(v + 1, 40503) ^ 0x51ed);
  const R = (a, b) => a + (b - a) * rand();
  const d = 1 - Math.exp(-(n - 1) / 28); // 難しさ 0（レベル1）→ 0.5（20）→ 1 に近づく
  const floors = Math.min(16, 7 + Math.floor((n - 1) / 4) + Math.floor(rand() * 2));
  const windP = Math.max(share(n, INTRO.wind), n === INTRO.flip ? 0.75 : 0);
  const list = [{ width: W, amp: 0, speed: 0, cycle: 1, phase: 0, dir: 1, mix: 0, dwell: 0, wind: 0, flip: 0, fphase: 0, saw: null, crumble: 0, blink: null }];
  for (let i = 1; i <= floors; i++) {
    const width = Math.max(52, R(0.9, 1.1) * lerp(124, 66, d));
    const speed = R(0.8, 1.2) * lerp(0.9, 2.7, d);
    const amp = (W - width) / 2 - 10;
    const dwell = Math.round(R(0, lerp(24, 8, d)));
    const move = (2 * amp) / speed;
    const cycle = Math.max(2, Math.round(2 * (move + dwell)));
    const phase = rand(), dir = rand() < 0.5 ? -1 : 1, mix = rand();
    const wind = rand() < windP ? (rand() < 0.5 ? -1 : 1) * R(0.25, lerp(0.4, 0.75, d)) : 0;
    const flip = wind && rand() < share(n, INTRO.flip) ? Math.round(R(100, 200)) : 0;
    const fphase = rand();
    const saw = rand() < share(n, INTRO.saw) ? { r: R(9, lerp(12, 17, d)), speed: R(0.8, 1.2) * lerp(1.2, 3, d), phase: rand() } : null;
    const crumble = i < floors && rand() < share(n, INTRO.crumble) ? Math.round(R(0.9, 1.1) * lerp(150, 80, d)) : 0;
    const blink = rand() < share(n, INTRO.blink) ? { period: Math.round(R(90, 150)), duty: R(0.6, 0.72), phase: rand() } : null;
    list.push({ width, amp, speed, cycle, phase, dir, mix, dwell, wind, flip, fphase, saw, crumble, blink });
  }
  return { n, v, floors, limit: floors * 360, list };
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

/** 着地先の足場の幅。今の階に wait tick いたあと跳ぶとき */
export function landWidth(st, i, wait, kind = 1) {
  const g = G0 + (1 - G0) * clamp(wait / GROW, 0, 1);
  return st.list[i].width * g * (kind === 2 ? DOUBLE_W : 1);
}

/** 階 f の上で、足場からのずれ dx のときの x */
export function posOn(st, f, dx, t) {
  return f === 0 ? W / 2 + dx : platX(st, f, t) + dx;
}

/** 跳んで k tick 後の高さ（階の高さ GAP を 1 とする）。HOLD tick までは1段も2段も同じ */
export function lift(k, kind = 1) {
  const s = (k) => { const u = Math.min(k, J1) / J1; return u + 0.6 * u * (1 - u); };
  if (kind !== 2 || k <= HOLD) return s(k);
  const y0 = s(HOLD), v = Math.min(1, (k - HOLD) / (J2 - HOLD));
  return y0 + (2 - y0) * v + 0.8 * v * (1 - v);
}

/** 2段跳びができるか（いちばん上の1つ手前では1段になる） */
export function kindAt(st, f, kind) { return kind === 2 && f + 2 <= st.floors ? 2 : 1; }

/** 今の階にいられる最後の tick（崩れる足場か時間切れ）と、そのときの理由 */
export function deadline(st, f, arrive) {
  const c = st.list[f].crumble;
  if (c && arrive + c < st.limit) return { t: arrive + c, reason: 'crumble' };
  return { t: st.limit, reason: 'time' };
}

/** 階 i の足場に、tick t に x で上から乗れるか。gone は崩れて落ちた階（ビット） */
function catches(st, i, x, t, gone, w) {
  if (i === 0) return true; // いちばん下は地面
  if (gone & (1 << i) || !solidAt(st, i, t)) return false;
  return Math.abs(x - platX(st, i, t)) <= w / 2;
}

/** 丸ノコに当たるか（高さ y は GAP 単位、i は丸ノコのある階） */
function sawHit(st, i, x, y, t) {
  const s = st.list[i] && st.list[i].saw;
  if (!s) return false;
  const dy = (y - (i - 0.5)) * GAP, dxs = x - sawX(st, i, t), rr = s.r + PR - 3;
  return dxs * dxs + dy * dy < rr * rr;
}

/** 落ちている途中の1 tick。p = { x, y, vy }（y は GAP 単位）を tick t の位置へ進める */
function fallStep(st, p, t) {
  p.vy += FALL_G; p.y -= p.vy;
  p.x = clamp(p.x + windAt(st, clamp(Math.ceil(p.y), 1, st.floors), t), PR, W - PR);
}

/** 高さ y0 から t0 に落ち始めて k tick 後の位置 { x, y }（見た目とゴースト用。着地は fall で決まる） */
export function fallPos(st, x0, y0, t0, k) {
  const p = { x: x0, y: y0, vy: 0 };
  for (let j = 1; j <= k; j++) fallStep(st, p, t0 + j);
  return { x: p.x, y: Math.max(0, p.y) };
}

/**
 * 落ちるときに乗れる足場の幅。画面に見えている幅と同じにする（見えない所に乗ったり、見えている所をすり抜けたりしない）。
 * 跳んだ階 f より下は広がりきった幅、f は立っていた幅 sw、f+1 は跳んだときの待ち時間 wait の幅（2段跳びで外したとき）
 */
export function dropWidths(st, f, sw, wait) {
  return (i) => (i === 0 ? W : i < f ? st.list[i].width : i === f ? sw : i === f + 1 ? landWidth(st, i, wait, 1) : 0);
}

/**
 * x、高さ y0（GAP 単位）から tick t0 に真下へ落ちる。落ちる途中で上を通った足場に乗る（いちばん下は地面）。
 * widthOf(i) は階 i で乗れる幅（dropWidths）。
 * 返り値: 乗った { ok: true, f, t, x, dx, w } / 丸ノコに当たった { ok: false, reason: 'saw', at, x }
 */
export function fall(st, x, y0, t0, gone, widthOf) {
  const p = { x, y: y0, vy: 0 };
  for (let k = 1; ; k++) {
    const t = t0 + k, py = p.y;
    fallStep(st, p, t);
    const band = Math.ceil(p.y);
    if (band >= 1 && band <= st.floors && sawHit(st, band, p.x, p.y, t)) return { ok: false, reason: 'saw', at: t, x: p.x };
    // py より下、p.y 以上の高さにある足場を上から順に
    for (let i = Math.ceil(py) - 1; i >= Math.max(0, Math.ceil(p.y)); i--) {
      const w = widthOf(i);
      if (w > 0 && catches(st, i, p.x, t, gone, w)) return { ok: true, f: i, t, x: p.x, dx: p.x - posOn(st, i, 0, t), w };
    }
    if (p.y <= 0) return { ok: true, f: 0, t, x: p.x, dx: p.x - W / 2, w: W };
  }
}

/**
 * 階 f（足場からのずれ dx、arrive に着いた）から tick t0 に跳ぶ。kind 1 = 1段、2 = 2段。gone は崩れて落ちた階、sw は立っている足場の幅。
 * 狙った階に乗れなければ、その高さから落ちて途中の足場に乗る（fall）。
 * 返り値: { ok（生きている）, hit（狙った階に乗った）, t（乗った tick）, f（乗った階）, x, dx, w（乗った足場の幅）,
 *          reason: 'saw'|null, at（丸ノコに当たった tick）, drop（落ち始め { x0, y0, t0 }。乗れたときは null） }
 * 跳んでいる途中の x は jumpX と同じ計算
 */
export function tryJump(st, f, dx, t0, kind = 1, arrive = 0, gone = 0, sw = W) {
  kind = kindAt(st, f, kind);
  const J = kind === 2 ? J2 : J1, to = f + kind;
  let x = posOn(st, f, dx, t0);
  for (let k = 1; k <= J; k++) {
    const y = lift(k, kind);
    x = clamp(x + windAt(st, Math.min(to, f + (y < 1 ? 1 : 2)), t0 + k), PR, W - PR);
    for (let i = f + 1; i <= to; i++) {
      if (sawHit(st, i, x, f + y, t0 + k)) return { ok: false, hit: false, t: t0 + k, f, x, dx: 0, w: 0, reason: 'saw', at: t0 + k, drop: null };
    }
  }
  const t = t0 + J, w = landWidth(st, to, t0 - arrive, kind);
  if (catches(st, to, x, t, gone, w)) return { ok: true, hit: true, t, f: to, x, dx: x - platX(st, to, t), w, reason: null, at: null, drop: null };
  const drop = { x0: x, y0: to, t0: t };
  const r = fall(st, x, to, t, gone, dropWidths(st, f, sw, t0 - arrive));
  if (!r.ok) return { ok: false, hit: false, t: r.at, f, x: r.x, dx: 0, w: 0, reason: 'saw', at: r.at, drop };
  return { ok: true, hit: false, t: r.t, f: r.f, x: r.x, dx: r.dx, w: r.w, reason: null, at: null, drop };
}

/** 跳んで k tick 後の位置 { x, y }（y は階 f からの高さ。GAP 単位）。x0 は跳んだときの x */
export function jumpX(st, f, x0, t0, k, kind) {
  kind = kindAt(st, f, kind);
  const to = f + kind;
  let x = x0;
  const n = Math.min(k, kind === 2 ? J2 : J1);
  for (let j = 1; j <= n; j++) x = clamp(x + windAt(st, Math.min(to, f + (lift(j, kind) < 1 ? 1 : 2)), t0 + j), PR, W - PR);
  return { x, y: lift(n, kind) };
}

/** 入力の形を確かめる: [[tick, 1|2], ...] */
export function validTaps(taps, max = MAX_TAPS) {
  return Array.isArray(taps) && taps.length <= max && taps.every((p) => Array.isArray(p) && p.length === 2 && Number.isInteger(p[0]) && p[0] >= 0 && p[0] < 1e6 && (p[1] === 1 || p[1] === 2));
}

/** 最初の状態（階 0 に立っている）。s = { f, dx, t（その階に着いた tick）, gone（崩れて落ちた階のビット）, w（立っている足場の幅） } */
export function startState() { return { f: 0, dx: 0, t: 0, gone: 0, w: W }; }

/**
 * 立っている状態 s から、tick tap に kind で跳ぶところまで進める（その前に足場が崩れたら落ちる）。
 * segs を渡すと、ゴースト用の区間をそこに足していく。
 * 返り値: { s（次に立つ状態）, end: null | { cleared, floor, ticks, reason } }
 */
export function advance(st, s, tap, kind, segs = null) {
  for (;;) {
    const dl = deadline(st, s.f, s.t);
    if (tap <= dl.t) break;
    if (segs) segs.push({ k: 'stand', f: s.f, dx: s.dx, from: s.t, to: dl.t });
    if (dl.reason === 'time') {
      if (segs) segs[segs.length - 1].dead = true;
      return { s, end: { cleared: false, floor: s.f, ticks: dl.t, reason: 'time' } };
    }
    // 崩れる足場: 足場ごと落ちる。崩れた足場はこの挑戦のあいだ戻らない
    const x = posOn(st, s.f, s.dx, dl.t), gone = s.gone | (1 << s.f);
    const r = fall(st, x, s.f, dl.t, gone, dropWidths(st, s.f, 0, 0));
    if (segs) segs.push({ k: 'drop', x0: x, y0: s.f, t0: dl.t, to: r.ok ? r.t : r.at, dead: !r.ok });
    if (!r.ok) return { s, end: { cleared: false, floor: s.f, ticks: r.at, reason: 'saw' } };
    s = { f: r.f, dx: r.dx, t: r.t, gone, w: r.w };
    const e = late(st, s, segs);
    if (e) return { s, end: e };
  }
  // 崩れて落ちているあいだに押していた（画面では落ちている間の入力は効かない）
  if (tap < s.t) return { s, end: null };
  if (segs) segs.push({ k: 'stand', f: s.f, dx: s.dx, from: s.t, to: tap });
  const r = tryJump(st, s.f, s.dx, tap, kind, s.t, s.gone, s.w);
  if (segs) {
    const jk = kindAt(st, s.f, kind);
    segs.push({ k: 'jump', f: s.f, x0: posOn(st, s.f, s.dx, tap), t0: tap, kind: jk, to: r.drop ? r.drop.t0 : r.ok ? r.t : r.at, dead: !r.ok && !r.drop });
    if (r.drop) segs.push({ k: 'drop', x0: r.drop.x0, y0: r.drop.y0, t0: r.drop.t0, to: r.ok ? r.t : r.at, dead: !r.ok });
  }
  if (!r.ok) return { s, end: { cleared: false, floor: s.f, ticks: r.at, reason: 'saw' } };
  const n = { f: r.f, dx: r.dx, t: r.t, gone: s.gone, w: r.w };
  if (r.hit && n.f === st.floors) {
    // 時間切れのあとに最上階に着いてもクリアにしない
    if (segs) segs.push({ k: 'stand', f: n.f, dx: n.dx, from: n.t, to: Infinity, done: n.t <= st.limit });
    return { s: n, end: n.t <= st.limit ? { cleared: true, floor: n.f, ticks: n.t, reason: null } : { cleared: false, floor: n.f, ticks: st.limit, reason: 'time' } };
  }
  return { s: n, end: late(st, n, segs) };
}
// 着いたときにもう時間切れなら終わり
function late(st, s, segs) {
  if (s.t <= st.limit) return null;
  if (segs) segs.push({ k: 'stand', f: s.f, dx: s.dx, from: s.t, to: s.t, dead: true });
  return { cleared: false, floor: s.f, ticks: st.limit, reason: 'time' };
}

/**
 * 入力の列でレベルを最初から動かす。跳んでいる・落ちている間の入力は無視する。
 * 返り値: { cleared, floor（最後に立っていた階）, ticks, reason: 'saw'|'time'|'quit'|null }
 * 失敗のときの ticks は終わった tick（通しのタイムに足す）
 */
export function simulate(st, taps) {
  let s = startState();
  for (const p of taps) {
    if (!Array.isArray(p)) continue;
    const [tap, kind] = p;
    if (!Number.isInteger(tap) || tap < s.t || (kind !== 1 && kind !== 2)) continue;
    const r = advance(st, s, tap, kind);
    if (r.end) return r.end;
    s = r.s;
  }
  return { cleared: false, floor: s.f, ticks: s.t, reason: 'quit' };
}

/**
 * ゴースト用。入力の列を、時間ごとの区間に分ける。
 * 返り値: [{ k: 'stand', f, dx, from, to } | { k: 'jump', f, x0, t0, kind, to } | { k: 'drop', x0, y0, t0, to }]（終わりの区間に dead / done）
 */
export function trace(st, taps) {
  const segs = [];
  let s = startState();
  for (const p of taps) {
    const [tap, kind] = p;
    if (tap < s.t) continue;
    const r = advance(st, s, tap, kind, segs);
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
    if (s.k === 'jump') {
      const p = jumpX(st, s.f, s.x0, s.t0, Math.min(t, s.to) - s.t0, s.kind);
      return { x: p.x, y: s.f + p.y, dead };
    }
    if (s.k === 'drop') {
      const p = fallPos(st, s.x0, s.y0, s.t0, Math.min(t, s.to) - s.t0);
      return { x: p.x, y: p.y, dead };
    }
    return { x: posOn(st, s.f, s.dx, Math.min(t, s.to === Infinity ? t : s.to)), y: s.f, done: !!s.done, dead };
  }
  return null;
}

/** 階 f（ずれ dx、arrive に着いた）で、tick from 以降に押せば成功する幅を並べる: [{ start, end, len }] */
export function windows(st, f, dx, arrive, from, kind = 1, wait = MAX_WAIT, max = 99, gone = 0, sw = W) {
  const out = [];
  const last = Math.min(from + wait, deadline(st, f, arrive).t);
  let s = -1;
  for (let t = from; t <= last; t++) {
    const ok = tryJump(st, f, dx, t, kind, arrive, gone, sw).hit;
    if (ok && s < 0) s = t;
    if ((!ok || t === last) && s >= 0) {
      const e = ok ? t : t - 1;
      out.push({ start: s, end: e, len: e - s + 1 });
      s = -1;
      if (out.length >= max) break;
    }
  }
  return out;
}

/**
 * 階 f で、tick from 以降に押すと「落ちて、今より上の階に乗る」幅を、乗る階ごとに並べる（AI 用）。
 * 2段跳びで上の階を越えてから落ちて乗る道（上の足場の下をくぐらず、上から乗る）。返り値: [{ start, end, len, to }]
 */
function dropWindows(st, f, dx, arrive, from, kind, gone, sw, wait = MAX_WAIT) {
  const out = [], last = Math.min(from + wait, deadline(st, f, arrive).t);
  let cur = null;
  for (let t = from; t <= last + 1; t++) {
    const r = t <= last ? tryJump(st, f, dx, t, kind, arrive, gone, sw) : null;
    const to = r && r.ok && !r.hit && r.f > f ? r.f : -1;
    if (cur && cur.to === to) { cur.end = t; continue; }
    if (cur && cur.to > 0) out.push({ start: cur.start, end: cur.end, len: cur.end - cur.start + 1, to: cur.to });
    cur = { to, start: t, end: t };
  }
  return out;
}

/**
 * AI（いちばん速い道を探す）。各階で1段・2段それぞれ、幅 AI_MIN 以上の押しどころを早い順に per 個試し、
 * 階ごとに着いた tick の早いものを beam 個残して進める。押すのは押しどころの左端から AI_MARGIN tick 内側。
 * drops のときは、2段跳びで越えて落ち、上の階に乗る道も試す。両方で探して速いほうを返す。
 * 返り値: { cleared, taps, ticks }
 */
export function solveFast(st, opts = {}) {
  const a = solveBeam(st, { ...opts, drops: false });
  if (opts.drops === false) return a;
  const b = solveBeam(st, { ...opts, drops: true });
  if (!a.cleared) return b;
  return b.cleared && b.ticks < a.ticks ? b : a;
}
function solveBeam(st, { minWin = AI_MIN, margin = AI_MARGIN, beam = 8, per = 3, drops = false } = {}) {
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
      for (const kind of [1, 2]) {
        if (kind === 2 && f + 2 > st.floors) continue;
        let ws = windows(st, f, s.dx, s.t, s.t, kind, MAX_WAIT, 12, s.gone, s.w).filter((w) => w.len >= minWin).slice(0, per);
        if (drops && kind === 2) {
          const byTo = {};
          for (const w of dropWindows(st, f, s.dx, s.t, s.t, kind, s.gone, s.w)) if (w.len >= minWin) (byTo[w.to] ||= []).push(w);
          for (const list of Object.values(byTo)) ws = ws.concat(list.slice(0, per));
        }
        for (const w of ws) {
          const tap = w.start + margin;
          const r = tryJump(st, f, s.dx, tap, kind, s.t, s.gone, s.w);
          if (!r.ok || r.f <= f) continue;
          at[r.f].push({ f: r.f, dx: r.dx, t: r.t, gone: s.gone, w: r.w, taps: s.taps.concat([[tap, kind]]) });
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

/**
 * 人に近い bot（試験用）。skill 0〜1。
 * 着いてから反応するまでに少しかかり、押す時刻がずれる（どちらも腕前しだい）。
 * 腕前に合う幅の押しどころを待ち、上手なほど押しどころの早いほうを押す。上手な bot は2段跳びも使う。
 */
export function playAsBot(st, skill, rand) {
  const sigma = 1 + (1 - skill) * 5;                 // 押す時刻のずれ（tick）
  const react = Math.round(10 + (1 - skill) * 16);    // 着いてから押せるようになるまで
  const z = 1.5 + (1 - skill) * 0.8;                   // 押しどころの端からどれだけ離して押すか（ずれの何倍）
  const want = Math.ceil(2 * z * sigma + 1);          // 欲しい押しどころの幅
  const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += rand(); return (s - 2) / 0.577; };
  const pick = (ws) => ws.find((x) => x.len >= want) || null;
  const taps = [];
  let s = startState();
  while (s.f < st.floors && taps.length < MAX_TAPS) {
    const from = s.t + react, win = (kind) => windows(st, s.f, s.dx, s.t, from, kind, 240, 8, s.gone, s.w);
    const one = pick(win(1));
    let w = one, kind = 1;
    if (skill >= 0.6 && s.f + 2 <= st.floors && rand() < skill) {
      const two = pick(win(2));
      // 2段のほうが、1段を2回より早く着きそうなら2段
      if (two && (!one || two.start + J2 < one.start + J1 + react + J1)) { w = two; kind = 2; }
    }
    if (!w) w = win(1).reduce((a, b) => (!a || b.len > a.len ? b : a), null);
    // 押しどころが見つからなければ、とりあえず跳ぶ（外れたら落ちて、乗った階からやり直す）
    let tap;
    if (!w) tap = from;
    else {
      // 押しどころが「押せるようになった時刻」から始まっているなら、左に端はない
      const aim = w.start === from ? from + sigma : w.start + Math.min((w.len - 1) / 2, z * sigma);
      tap = Math.max(s.t, Math.round(aim + gauss() * sigma));
    }
    taps.push([tap, kind]);
    const r = advance(st, s, tap, kind);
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
