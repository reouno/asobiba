// 塔（CANON 論理14）の区切りを作って games/uncleared/tower.json に書き出す。
//   node scripts/uncleared/tower.mjs [区切りの数=40] [機械が登り始める時刻 ISO] [1階に何時間=2]
// 塔は10階ずつの区切り。区切り c は「レベル k の足場」を下から上へ徐々に上げたもの（sim.js の opt.ramp）。
// k は区切りごとに 5 → 200 へ上がり、200 に届いたらそのまま（限りなく上げるのは未決。CANON 論理14）。
//
// 難しさは上に行くほど上がるようにそろえる（論理14）。同じ k でも種で難しさがばらつくので、種を選ぶ。
//   物差し: 腕前 0.7 と 0.85 の bot のクリア率の平均（腕前 1 の bot は速い道を狙って落ちることがあり、
//           クリア率が腕前の順に並ばないので入れない）。区切り 0 の 0.80 から最後の 0.06 まで同じ割合で下がる目標を置く
//   1. 区切りごとに、目標の近く（±30%）の種を CAND 個まで集める（40 回ずつで大まかに見てから 200 回ずつ）
//   2. 集めた候補を、別の乱数で腕前ごとに MEASURE 回ずつ、さらに別の乱数で REFINE 回ずつ測り、合わせた値を使う
//   3. 全体を見て並びを選ぶ: 物差しは下の区切りより上がらない（ちょうど同じまで）。腕前 0.7 / 0.85 のクリア率は
//      下の区切りより 0.03 を超えて上がらない。そのうえで目標からのずれの合計がいちばん小さい並び。
//      当てはまる並びがなければ、上がる分の合計がいちばん小さい並び
//   4. 選んだ区切りを、さらに別の乱数で CHECK 回ずつ測り、その物差しが大きい順（易しい順）に並べ替える
//      （区切り 0 はいちばん下のまま）。候補の並び選びだけでは、どの候補も目標より易しい区切りが残るため。
//      足場の k は区切りの中の上がり方を決めるだけなので、並べ替えても区切りの中で下から上へ難しくなるのは変わらない
//   5. 並べ替えた後は、tower.json を作った後に別の乱数で測り直して確かめる（PR に数字を書く）
//   区切り 0 は試用環境で記録がある作り（種 0）のままにする
//   PIN の区切りは、候補から選べなかったので、別に探した種に置き換える（2026-12-20。理由は PIN の横）
//   候補は CANDS=<ファイル> で書き出し、FROM=<ファイル> で読み込んで 1 を飛ばせる
// ほかのチェック:
//   - ボット（solveFast、ふだんと同じ押しどころの決まり）がクリアできる（解けることの証明。U1）
//   - いちばん上手な bot が 5% 以上クリアできる（ありえないほど難しい区切りを作らない）
//   - いちばん下の区切りは、腕前ふつうの bot が 30% 以上クリアできる（最初の区切りで止まりきらない）
//   （bot の腕前は式で置いたもので、人では測っていない）
// 重いので、区切りは CPU の数だけ並べて作る。
import { readFile, writeFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { rng, level, solveFast, playAsBot, simulate } from '../../games/uncleared/sim.js';

const FLOORS = 10, SKILLS = [0.5, 0.7, 0.85, 1], M0 = 0.8, M1 = 0.06, CAND = 6, MEASURE = 400, REFINE = 800, CHECK = 800;
const kAt = (c) => Math.min(200, 5 + 8 * c);
// 区切り 14: 候補はどれも腕前 0.7 / 0.85 の平均が 0.38〜0.40 で、下の区切り 12（0.30）より易しかった。
// 種 800〜1400 を探して、平均 0.31（腕前 0.7 で 16%、0.85 で 45%）の種 963 にした
const PIN = { 14: 963 };
const target = (c, count) => M0 * (M1 / M0) ** (c / Math.max(1, count - 1));
const stOf = (s) => level(s.n, s.v, { floors: FLOORS, ramp: s.ramp });

// 腕前ごとのクリア率（T 回ずつ）
function rates(st, seed, T, skills = SKILLS) {
  const rand = rng(seed);
  return skills.map((sk) => { let k = 0; for (let i = 0; i < T; i++) if (playAsBot(st, sk, rand).cleared) k++; return k / T; });
}
const gauge = (r) => (r[1] + r[2]) / 2;

// 区切り c の候補（目標の近くで、ボットが解ける種）を CAND 個まで。測り直した値（r）を付ける
function make(c, count) {
  const n = 3000 + c, ramp = [kAt(c), kAt(c + 1)], want = target(c, count), out = [];
  const near = (m, k) => Math.abs(m - want) <= k * Math.max(want * 0.3, 0.02);
  for (let v = 0; v < (c === 0 ? 1 : 800) && out.length < CAND; v++) {
    const st = level(n, v, { floors: FLOORS, ramp });
    if (!near(gauge(rates(st, n * 17 + v, 40)), 2)) continue;
    const r = rates(st, n * 31 + v, 200);
    if ((c > 0 && !near(gauge(r), 1)) || r[3] < 0.05 || (c === 0 && r[0] < 0.3)) continue;
    const ai = solveFast(st);
    if (!ai.cleared || !simulate(st, ai.taps).cleared) continue;
    out.push({ c, n, v, floors: FLOORS, ramp, bot: { ticks: ai.ticks, taps: ai.taps } });
  }
  if (!out.length) throw new Error(`区切り ${c} が目標（${want.toFixed(2)}）に入らない`);
  for (const s of out) s.r = rates(stOf(s), s.n * 53 + s.v, MEASURE);
  return { c, out };
}

// 下の区切りより上がった分（物差しはちょうど同じまで、腕前 0.7 / 0.85 は 0.03 を超えたぶん）
const parts = (r) => [gauge(r), r[1], r[2]];
const SLACK = [0, 0.03, 0.03];
const rise = (lo, hi) => parts(hi.r).reduce((a, x, i) => a + Math.max(0, x - parts(lo.r)[i] - SLACK[i]), 0);
// 全体を見て、上がる分の合計がいちばん小さく、そのなかで目標からのずれの合計がいちばん小さい並びを選ぶ
function pick(cands, count) {
  const off = (s) => Math.abs(gauge(s.r) - target(s.c, count));
  const less = (a, b) => a[0] < b[0] - 1e-9 || (Math.abs(a[0] - b[0]) <= 1e-9 && a[1] < b[1]);
  let cost = cands[0].map((s) => [0, off(s)]);
  const from = [];
  for (let c = 1; c < cands.length; c++) {
    const nc = [], nf = [];
    for (const hi of cands[c]) {
      let b = null, bi = 0;
      cands[c - 1].forEach((lo, i) => { const x = [cost[i][0] + rise(lo, hi), cost[i][1] + off(hi)]; if (!b || less(x, b)) { b = x; bi = i; } });
      nc.push(b); nf.push(bi);
    }
    cost = nc; from.push(nf);
  }
  let i = 0; cost.forEach((x, j) => { if (less(x, cost[i])) i = j; });
  const total = cost[i][0], path = [i];
  for (let c = cands.length - 1; c > 0; c--) { i = from[c - 1][i]; path.unshift(i); }
  return { total, sections: path.map((j, c) => cands[c][j]) };
}

if (!isMainThread) {
  const { job, list, count, secs } = workerData;
  if (job === 'make') for (const c of list) parentPort.postMessage(make(c, count));
  else if (job === 'refine') for (const s of secs) parentPort.postMessage({ c: s.c, v: s.v, r: rates(stOf(s), s.n * 89 + s.v, REFINE) });
  else for (const s of secs) {
    // 腕前ごとに別の乱数（scripts の外で測り直すときも同じ式で再現できるように）
    const st = stOf(s), r = SKILLS.map((sk, i) => rates(st, 424242 + s.c * 7 + i, CHECK, [sk])[0]);
    parentPort.postMessage({ c: s.c, r });
  }
} else {
  const COUNT = Number(process.argv[2] ?? 40);
  const start = process.argv[3] || new Date().toISOString();
  const hoursPerFloor = Number(process.argv[4] ?? 2);
  const P = Math.max(1, Math.min(availableParallelism(), COUNT));
  const run = (data, onMsg) => Promise.all(Array.from({ length: P }, (_, i) => new Promise((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: data(i) });
    w.on('message', onMsg); w.on('error', rej); w.on('exit', res);
  })));
  let cands = [];
  if (process.env.FROM) cands = JSON.parse(await readFile(process.env.FROM, 'utf8'));
  else await run((i) => { const list = []; for (let c = i; c < COUNT; c += P) list.push(c); return { job: 'make', list, count: COUNT }; },
    (m) => { cands[m.c] = m.out; console.log(m.c, 'candidates', m.out.length); });
  if (cands.filter(Boolean).length !== COUNT) throw new Error('作れなかった区切りがある');
  if (process.env.CANDS) await writeFile(process.env.CANDS, JSON.stringify(cands));
  // 候補を別の乱数で測り足して、合わせた値にする
  const all = cands.flat();
  await run((i) => ({ job: 'refine', secs: all.filter((_, k) => k % P === i).map(({ c, n, v, ramp }) => ({ c, n, v, ramp })) }), (m) => {
    const s = cands[m.c].find((x) => x.v === m.v);
    s.r = s.r.map((x, k) => (x * MEASURE + m.r[k] * REFINE) / (MEASURE + REFINE));
  });
  const { total, sections } = pick(cands, COUNT);
  for (const [c, v] of Object.entries(PIN)) {
    const s = { c: +c, n: 3000 + +c, v, floors: FLOORS, ramp: [kAt(+c), kAt(+c + 1)] }, st = stOf(s), ai = solveFast(st);
    if (!ai.cleared || !simulate(st, ai.taps).cleared) throw new Error(`PIN の区切り ${c} がボットに解けない`);
    sections[c] = { ...s, bot: { ticks: ai.ticks, taps: ai.taps } };
  }
  console.log('選んだ測りで上がる分の合計', total.toFixed(3), '（0 なら、物差しは一度も上がらず、腕前 0.7 / 0.85 は 0.03 を超えて上がらない）');
  // 確かめ: 別の乱数で測り直す
  const check = [];
  await run((i) => ({ job: 'check', secs: sections.filter((_, c) => c % P === i).map(({ c, n, v, ramp }) => ({ c, n, v, ramp })) }), (m) => { check[m.c] = m.r; });
  const pct = (x) => Math.round(x * 100);
  // 測った物差しの大きい順（易しい順）に並べ替える。区切り 0 はいちばん下のまま
  const order = [0, ...sections.slice(1).map((_, k) => k + 1).sort((a, b) => gauge(check[b]) - gauge(check[a]))];
  order.forEach((k, c) => console.log(c, '<-', k, 'n', sections[k].n, 'v', sections[k].v, 'ramp', sections[k].ramp.join('-'), 'gauge', pct(gauge(check[k])),
    'rates', check[k].map(pct).join(' / '), 'bot', sections[k].bot.ticks));
  const out = order.map((k, c) => { const { n, v, floors, ramp, bot } = sections[k]; return { c, n, v, floors, ramp, bot }; });
  await writeFile('games/uncleared/tower.json', JSON.stringify({ start: new Date(start).toISOString(), hoursPerFloor, floors: FLOORS, sections: out }) + '\n');
  console.log(`塔: ${out.length} 区切り（${out.length * FLOORS} 階）を games/uncleared/tower.json に書いた`);
}
