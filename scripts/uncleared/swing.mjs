// 勢いの試作（sim.js の level の opt.swing）のレベルを作って games/uncleared/swing.json に書き出す。
//   node scripts/uncleared/swing.mjs [レベルの数=8]
// レベル i は難しさ d を 0 から 0.7 へ上げ、10 階。各レベルで種を選ぶ:
//   - ボット（solveFast、ふだんと同じ押しどころの決まり）がクリアできる（U1）
//   - 勢いを使わないと（同じ足場で横の速さ 0）、ボットが解けないか、15% 以上遅い（勢いが道を変えるレベルだけ残す）
//   - 腕前 0.7 の bot のクリア率が、0.7 から 0.1 へ同じ割合で下がる目標の近く（±40%）。いちばん近いものを採る
//   （bot の腕前は式で置いたもので、人では測っていない。面白いかは bot では分からない）
// 結果には、比べるための数字（勢いなしのボットのタイム、腕前ごとのクリア率、勢いを使った跳びの数）も入れる。
import { writeFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { rng, level, solveFast, playAsBot, simulate, trace } from '../../games/uncleared/sim.js';

const FLOORS = 10, TRIES = 24, T = 120;
const dOf = (i, count) => 0.7 * i / Math.max(1, count - 1);
const want = (i, count) => 0.7 * (0.1 / 0.7) ** (i / Math.max(1, count - 1));
const rate = (st, sk, seed) => { const r = rng(seed); let k = 0; for (let j = 0; j < T; j++) if (playAsBot(st, sk, r).cleared) k++; return k / T; };

function make(i, count) {
  const n = i + 1, d = dOf(i, count), w = want(i, count);
  let best = null;
  for (let v = 0; v < TRIES; v++) {
    const st = level(n, v, { swing: true, d, floors: FLOORS });
    const ai = solveFast(st);
    if (!ai.cleared || !simulate(st, ai.taps).cleared) continue;
    const off = solveFast({ ...st, swing: false });
    if (off.cleared && off.ticks < ai.ticks * 1.15) continue;
    const r7 = rate(st, 0.7, n * 101 + v);
    const miss = Math.abs(r7 - w) / w;
    if (miss > 0.4 || (best && best.miss <= miss)) continue;
    // 勢いを使った跳び（跳んだ瞬間の横の速さが 1 を超える）の数
    const swings = trace(st, ai.taps).filter((g) => g.k === 'air' && Math.abs(g.vx0 || 0) > 1).length;
    best = { miss, out: { n, v, d: Math.round(d * 100) / 100, floors: FLOORS, bot: { ticks: ai.ticks, taps: ai.taps },
      check: { noSwing: off.cleared ? off.ticks : null, swings, jumps: ai.taps.length,
        rates: [0.5, 0.7, 0.85, 1].map((sk, k) => Math.round((sk === 0.7 ? r7 : rate(st, sk, n * 101 + v + k * 7)) * 100) / 100) } } };
  }
  if (!best) throw new Error(`レベル ${n} が作れない`);
  return best.out;
}

if (!isMainThread) {
  for (const i of workerData.list) parentPort.postMessage(make(i, workerData.count));
} else {
  const COUNT = Number(process.argv[2] ?? 8), P = Math.max(1, Math.min(availableParallelism(), COUNT));
  const levels = [];
  await Promise.all(Array.from({ length: P }, (_, p) => new Promise((res, rej) => {
    const list = []; for (let i = p; i < COUNT; i += P) list.push(i);
    const w = new Worker(new URL(import.meta.url), { workerData: { list, count: COUNT } });
    w.on('message', (l) => { levels.push(l); console.log(l.n, 'v', l.v, 'd', l.d, 'bot', l.bot.ticks, 'noSwing', l.check.noSwing, 'swings', l.check.swings + '/' + l.check.jumps, 'rates', l.check.rates.join(' / ')); });
    w.on('error', rej); w.on('exit', res);
  })));
  levels.sort((a, b) => a.n - b.n);
  await writeFile('games/uncleared/swing.json', JSON.stringify({ levels }) + '\n');
  console.log(`勢いの試作: ${levels.length} レベルを games/uncleared/swing.json に書いた`);
}
