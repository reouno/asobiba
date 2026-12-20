// 塔（CANON 論理14）の区切りを作って games/uncleared/tower.json に書き出す。
//   node scripts/uncleared/tower.mjs [区切りの数=40] [機械が登り始める時刻 ISO] [1階に何時間=2]
// 塔は10階ずつの区切り。区切り c は「レベル k の足場」を下から上へ徐々に上げたもの（sim.js の opt.ramp）。
// k は区切りごとに 5 → 200 へ上がり、200 に届いたらそのまま（限りなく上げるのは未決。CANON 論理14）。
// 難しさは上に行くほど上がるようにそろえる。物差しは「腕前 0.7 と 0.85 の bot のクリア率の平均」
// （腕前 1 の bot は速い道を狙って落ちることがあり、クリア率が腕前の順に並ばないので物差しに入れない）。
// 区切り 0 の 0.80 から最後の区切りの 0.06 まで、区切りごとに同じ割合で下がる値を目標にし、
// 目標の ±15%（小さいところは ±0.03）に入る種を区切りごとに CAND 個まで集める（同じ k でも種で難しさがばらつくため）。
// そのうえで、腕前 0.5 / 0.7 / 0.85 のどれでも、上の区切りのほうがクリア率が上がらないように並びを選ぶ
// （上がる分の合計がいちばん小さい並び。0.05 までの上がりは測りの揺れとして数えない）。
// チェック:
//   - ボット（solveFast、ふだんと同じ押しどころの決まり）がクリアできる（解けることの証明。U1）
//   - いちばん上手な bot が 5% 以上クリアできる（ありえないほど難しい区切りを作らない）
//   - いちばん下の区切りは、腕前ふつうの bot が 30% 以上クリアできる（最初の区切りで止まりきらない）
//   （bot の腕前は式で置いたもので、人では測っていない）
// 区切りは CPU の数だけ並べて作る。
import { writeFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { rng, level, solveFast, playAsBot, simulate } from '../../games/uncleared/sim.js';

const FLOORS = 10, SKILLS = [0.5, 0.7, 0.85, 1], M0 = 0.8, M1 = 0.06, TOL = 0.15, CAND = 5, SLACK = 0.05;
const kAt = (c) => Math.min(200, 5 + 8 * c);
const target = (c, count) => M0 * (M1 / M0) ** (c / Math.max(1, count - 1));

// 腕前ごとのクリア率（T 回ずつ）
function rates(st, seed, T) {
  const rand = rng(seed);
  return SKILLS.map((sk) => { let k = 0; for (let i = 0; i < T; i++) if (playAsBot(st, sk, rand).cleared) k++; return k / T; });
}
const mean = (r) => (r[1] + r[2]) / 2;
const near = (m, want, k = 1) => Math.abs(m - want) <= k * Math.max(want * TOL, 0.03);

// 区切り c の候補（目標に入り、ボットが解ける種）を CAND 個まで
function make(c, count) {
  const n = 3000 + c, ramp = [kAt(c), kAt(c + 1)], want = target(c, count), out = [];
  for (let v = 0; v < 600 && out.length < CAND; v++) {
    const st = level(n, v, { floors: FLOORS, ramp });
    // まず 40 回ずつで大まかに見て、近いものだけ 150 回ずつで測り直す
    const quick = mean(rates(st, n * 17 + v, 40));
    if (!near(quick, want, 2.5)) continue;
    const r = rates(st, n * 31 + v, 150), m = mean(r);
    if (r[3] < 0.05) continue;
    if (c === 0 && r[0] < 0.3) continue;
    if (!near(m, want)) continue;
    const ai = solveFast(st);
    if (!ai.cleared || !simulate(st, ai.taps).cleared) continue;
    out.push({ c, n, v, floors: FLOORS, ramp, rates: r.map((x) => Math.round(x * 100) / 100), bot: { ticks: ai.ticks, taps: ai.taps } });
  }
  if (!out.length) throw new Error(`区切り ${c} が目標（${want.toFixed(2)}）に入らない`);
  return { c, out };
}
// 下の区切りより上がったクリア率の合計（腕前 0.5 / 0.7 / 0.85）
const rise = (lo, hi) => [0, 1, 2].reduce((a, i) => a + Math.max(0, hi.rates[i] - lo.rates[i] - SLACK), 0);
// 区切りごとの候補から、上がる分の合計がいちばん小さい並びを選ぶ
function pick(cands) {
  let cost = cands[0].map(() => 0), from = [];
  for (let c = 1; c < cands.length; c++) {
    const nc = [], nf = [];
    for (const hi of cands[c]) {
      let b = Infinity, bi = 0;
      cands[c - 1].forEach((lo, i) => { const x = cost[i] + rise(lo, hi); if (x < b) { b = x; bi = i; } });
      nc.push(b); nf.push(bi);
    }
    cost = nc; from.push(nf);
  }
  let i = cost.indexOf(Math.min(...cost));
  const total = cost[i], path = [i];
  for (let c = cands.length - 1; c > 0; c--) { i = from[c - 1][i]; path.unshift(i); }
  return { total, sections: path.map((j, c) => cands[c][j]) };
}

if (!isMainThread) {
  const { list, count } = workerData;
  for (const c of list) parentPort.postMessage(make(c, count));
} else {
  const COUNT = Number(process.argv[2] ?? 40);
  const start = process.argv[3] || new Date().toISOString();
  const hoursPerFloor = Number(process.argv[4] ?? 2);
  const P = Math.max(1, Math.min(availableParallelism(), COUNT));
  const cands = [];
  await Promise.all(Array.from({ length: P }, (_, i) => new Promise((res, rej) => {
    const list = []; for (let c = i; c < COUNT; c += P) list.push(c);
    const w = new Worker(new URL(import.meta.url), { workerData: { list, count: COUNT } });
    w.on('message', (m) => { cands[m.c] = m.out; console.log(m.c, 'candidates', m.out.length); });
    w.on('error', rej); w.on('exit', res);
  })));
  if (cands.filter(Boolean).length !== COUNT) throw new Error('作れなかった区切りがある');
  const { total, sections } = pick(cands);
  for (const s of sections) console.log(s.c, 'v', s.v, 'ramp', s.ramp.join('-'), 'rates', s.rates.join(' / '), 'target', target(s.c, COUNT).toFixed(2), 'bot', s.bot.ticks);
  console.log('上がる分の合計', total.toFixed(2));
  await writeFile('games/uncleared/tower.json', JSON.stringify({ start: new Date(start).toISOString(), hoursPerFloor, floors: FLOORS, sections }) + '\n');
  console.log(`塔: ${sections.length} 区切り（${sections.length * FLOORS} 階）を games/uncleared/tower.json に書いた`);
}
