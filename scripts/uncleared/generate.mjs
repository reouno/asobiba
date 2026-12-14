// 「作れるか」の試験。ステージを自動で作って自動チェックに通し、通った割合と中身を数える。
// 通ったものから試遊用の 20 個を games/uncleared/review.json に書き出す（?review=1 で順に遊べる）。
//   node scripts/uncleared/generate.mjs [作る数=100] [--seed 1] [--hard]   （--hard は最初の世代用の手加減なし）
import { writeFile } from 'node:fs/promises';
import { rng, randomGenes, quant, check, pack } from '../../games/uncleared/sim.js';

const args = process.argv.slice(2);
const n = Number(args.find((a) => /^\d+$/.test(a)) ?? 100);
const si = args.indexOf('--seed');
const seed = si >= 0 ? Number(args[si + 1]) : 1;
const hard = args.includes('--hard');
const HARDER = [0, 2, 3, 4, 7, 8, 9, 10, 11, 15];

const rand = rng(seed);
const t0 = Date.now();
const passed = [], why = {};
for (let i = 0; i < n; i++) {
  let g = randomGenes(rand);
  if (!hard) for (const k of HARDER) g[k] *= 0.55;
  g = quant(g);
  const c = check(g);
  if (c.ok) passed.push({ genes: g, c });
  else why[c.why] = (why[c.why] || 0) + 1;
}
const ms = Date.now() - t0;
const pct = (x) => (x * 100).toFixed(0) + '%';
console.log(`作った数 ${n} / 通った数 ${passed.length}（${pct(passed.length / n)}）/ 1個あたり ${(ms / n).toFixed(0)} ms（費用 0 円。LLM は使っていない）`);
console.log('落ちた理由:', Object.entries(why).map(([k, v]) => `${k === 'unsolvable' ? 'bot でもクリアできない' : '簡単すぎる'} ${v}`).join(' / ') || 'なし');
const casual = passed.map((p) => p.c.casual).sort((a, b) => a - b);
const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
console.log(`腕前ふつうの bot のクリア率（通ったもの）: 下位25% ${pct(q(casual, 0.25))} / 中央 ${pct(q(casual, 0.5))} / 上位25% ${pct(q(casual, 0.75))}`);
const narrow = passed.map((p) => p.c.best.narrowest).sort((a, b) => a - b);
console.log(`いちばん狭い押しどころ（tick、1 tick = 1/60 秒）: 最小 ${narrow[0]} / 中央 ${q(narrow, 0.5)}`);

// 試遊用: 難しさがばらけるように、クリア率の順に並べて等間隔に 20 個
const sorted = passed.slice().sort((a, b) => b.c.casual - a.c.casual);
const pickN = Math.min(20, sorted.length);
const review = Array.from({ length: pickN }, (_, i) => sorted[Math.floor((i * sorted.length) / pickN)]).map((p, i) => ({
  n: i + 1, genes: pack(p.genes), floors: p.c.st.floors, casual: p.c.casual, narrowest: p.c.best.narrowest,
}));
await writeFile('games/uncleared/review.json', JSON.stringify({ seed, made: n, passed: passed.length, stages: review }) + '\n');
console.log(`試遊用 ${review.length} 個を games/uncleared/review.json に書いた`);
