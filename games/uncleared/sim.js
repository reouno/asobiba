/*
 * Uncleared の中身（ゲーム画面・サーバー・試験用スクリプトで共通）。
 * レベル n は種から決まり、動きはすべて「レベル開始からの tick（1/60 秒）」だけで決まる。
 * だから同じレベルと同じ入力（跳んだ tick と、1段か2段か）なら、どこで動かしても同じ結果になる
 * （サーバーはこれでクリアとタイムを確かめる）。
 *
 * 遊び方: ボタン1つ。押すと真上の階へ跳ぶ。押したまま HOLD tick 続けると2階まとめて跳ぶ。
 * 上の足場は左右に動いていて、着地の瞬間に足場の上にいれば次の階へ。外れたら落ちて終わり。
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
export const RESPAWN = 30;     // 通しで落ちてから同じレベルをやり直すまでの tick
export const MAX_WAIT = 300;   // bot が1つの階で待つ最長の tick（5 秒）
export const RUN_LEVELS = 20;  // 通しの部門のレベル数
export const AI_MIN = 3;       // AI が使う押しどころの幅の最小（tick）。1 tick の隙間は使わない
export const AI_MARGIN = 1;    // AI は押しどころの端から 1 tick 内側を押す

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

/**
 * 階 f（足場からのずれ dx、arrive に着いた）から tick t0 に跳ぶ。kind 1 = 1段、2 = 2段。
 * 返り値: { ok, t（着地の tick）, f（着地した階）, x, dx, w（着地した足場の幅）, reason: 'saw'|'miss'|null, at（失敗した tick） }
 * 跳んでいる途中の x は jumpX と同じ計算
 */
export function tryJump(st, f, dx, t0, kind = 1, arrive = 0) {
  kind = kindAt(st, f, kind);
  const J = kind === 2 ? J2 : J1, to = f + kind;
  let x = posOn(st, f, dx, t0);
  for (let k = 1; k <= J; k++) {
    const y = lift(k, kind);
    x = clamp(x + windAt(st, Math.min(to, f + (y < 1 ? 1 : 2)), t0 + k), PR, W - PR);
    for (let i = f + 1; i <= to; i++) {
      if (!st.list[i].saw) continue;
      const dy = (y - (i - f - 0.5)) * GAP;
      const dxs = x - sawX(st, i, t0 + k);
      const rr = st.list[i].saw.r + PR - 3;
      if (dxs * dxs + dy * dy < rr * rr) return { ok: false, t: t0 + k, f, x, dx: 0, w: 0, reason: 'saw', at: t0 + k };
    }
  }
  const t = t0 + J, px = platX(st, to, t), w = landWidth(st, to, t0 - arrive, kind);
  if (!solidAt(st, to, t) || Math.abs(x - px) > w / 2) return { ok: false, t, f, x, dx: 0, w, reason: 'miss', at: t };
  return { ok: true, t, f: to, x, dx: x - px, w, reason: null, at: null };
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
export function validTaps(taps, max = 40) {
  return Array.isArray(taps) && taps.length <= max && taps.every((p) => Array.isArray(p) && p.length === 2 && Number.isInteger(p[0]) && p[0] >= 0 && p[0] < 1e6 && (p[1] === 1 || p[1] === 2));
}

/**
 * 入力の列でレベルを最初から動かす。跳んでいる間の入力は無視する。
 * 返り値: { cleared, floor（たどり着いた階）, ticks, reason: 'saw'|'miss'|'crumble'|'time'|'quit'|null }
 * 失敗のときの ticks は落ちた tick（通しのタイムに足す）
 */
export function simulate(st, taps) {
  let f = 0, dx = 0, t = 0, arrive = 0;
  for (const p of taps) {
    if (!Array.isArray(p)) continue;
    const [tap, kind] = p;
    if (!Number.isInteger(tap) || tap < t || (kind !== 1 && kind !== 2)) continue;
    const dl = deadline(st, f, arrive);
    if (tap > dl.t) return { cleared: false, floor: f, ticks: dl.t, reason: dl.reason };
    const r = tryJump(st, f, dx, tap, kind, arrive);
    if (!r.ok) return { cleared: false, floor: f, ticks: r.at, reason: r.reason };
    f = r.f; dx = r.dx; t = r.t; arrive = r.t;
    if (f === st.floors) return t <= st.limit ? { cleared: true, floor: f, ticks: t, reason: null } : { cleared: false, floor: f, ticks: st.limit, reason: 'time' };
  }
  return { cleared: false, floor: f, ticks: t, reason: 'quit' };
}

/**
 * ゴースト用。入力の列を、時間ごとの区間に分ける。
 * 返り値: [{ f, dx, from, to } 立っている | { f, x0, t0, kind, to, end, dead } 跳んでいる]
 */
export function trace(st, taps) {
  const segs = [];
  let f = 0, dx = 0, t = 0, arrive = 0;
  for (const p of taps) {
    const [tap, kind] = p;
    if (tap < t) continue;
    const dl = deadline(st, f, arrive);
    if (tap > dl.t) { segs.push({ f, dx, from: t, to: dl.t, dead: true }); return segs; }
    segs.push({ f, dx, from: t, to: tap });
    const r = tryJump(st, f, dx, tap, kind, arrive);
    const k = kindAt(st, f, kind);
    segs.push({ f, x0: posOn(st, f, dx, tap), t0: tap, kind: k, to: r.ok ? r.t : r.at, dead: !r.ok });
    if (!r.ok) return segs;
    f = r.f; dx = r.dx; t = r.t; arrive = r.t;
    if (f === st.floors) { segs.push({ f, dx, from: t, to: Infinity, done: true }); return segs; }
  }
  segs.push({ f, dx, from: t, to: Infinity });
  return segs;
}
/** trace の区間から tick t の位置 { x, y（GAP 単位の高さ）, done, dead } */
export function tracePos(st, segs, t) {
  for (const s of segs) {
    if (t > s.to && s !== segs[segs.length - 1]) continue;
    if (s.t0 != null) {
      const p = jumpX(st, s.f, s.x0, s.t0, Math.min(t, s.to) - s.t0, s.kind);
      return { x: p.x, y: s.f + p.y, dead: s.dead && t >= s.to };
    }
    return { x: posOn(st, s.f, s.dx, Math.min(t, s.to === Infinity ? t : s.to)), y: s.f, done: !!s.done, dead: s.dead && t >= s.to };
  }
  return null;
}

/** 階 f（ずれ dx、arrive に着いた）で、tick from 以降に押せば成功する幅を並べる: [{ start, end, len }] */
export function windows(st, f, dx, arrive, from, kind = 1, wait = MAX_WAIT, max = 99) {
  const out = [];
  const last = Math.min(from + wait, deadline(st, f, arrive).t);
  let s = -1;
  for (let t = from; t <= last; t++) {
    const ok = tryJump(st, f, dx, t, kind, arrive).ok;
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
 * AI（いちばん速い道を探す）。各階で1段・2段それぞれ、幅 AI_MIN 以上の押しどころを早い順に per 個試し、
 * 階ごとに着いた tick の早いものを beam 個残して進める。押すのは押しどころの左端から AI_MARGIN tick 内側。
 * 返り値: { cleared, taps, ticks }
 */
export function solveFast(st, { minWin = AI_MIN, margin = AI_MARGIN, beam = 8, per = 3 } = {}) {
  const at = Array.from({ length: st.floors + 1 }, () => []);
  at[0].push({ f: 0, dx: 0, t: 0, taps: [] });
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
        const ws = windows(st, f, s.dx, s.t, s.t, kind, MAX_WAIT, 12).filter((w) => w.len >= minWin).slice(0, per);
        for (const w of ws) {
          const tap = w.start + margin;
          const r = tryJump(st, f, s.dx, tap, kind, s.t);
          if (!r.ok) continue;
          at[r.f].push({ f: r.f, dx: r.dx, t: r.t, taps: s.taps.concat([[tap, kind]]) });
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
  let f = 0, dx = 0, t = 0;
  while (f < st.floors) {
    const from = t + react;
    const one = pick(windows(st, f, dx, t, from, 1, 240, 8));
    let w = one, kind = 1;
    if (skill >= 0.6 && f + 2 <= st.floors && rand() < skill) {
      const two = pick(windows(st, f, dx, t, from, 2, 240, 8));
      // 2段のほうが、1段を2回より早く着きそうなら2段
      if (two && (!one || two.start + J2 < one.start + J1 + react + J1)) { w = two; kind = 2; }
    }
    if (!w) {
      const ws = windows(st, f, dx, t, from, 1, 240, 8);
      w = ws.reduce((a, b) => (!a || b.len > a.len ? b : a), null);
      if (!w) return simulate(st, taps.concat([[from, 1]]));
    }
    // 押しどころが「押せるようになった時刻」から始まっているなら、左に端はない
    const aim = w.start === from ? from + sigma : w.start + Math.min((w.len - 1) / 2, z * sigma);
    const tap = Math.max(t, Math.round(aim + gauss() * sigma));
    taps.push([tap, kind]);
    const dl = deadline(st, f, t);
    if (tap > dl.t) break;
    const r = tryJump(st, f, dx, tap, kind, t);
    if (!r.ok) break;
    f = r.f; dx = r.dx; t = r.t;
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
