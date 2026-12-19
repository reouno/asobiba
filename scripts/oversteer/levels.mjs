// Oversteer のレベルを作り、ボットの入力とタイムを games/oversteer/levels.json に書く。
//   node scripts/oversteer/levels.mjs
// ボットが走りきれないレベルと、いちばん上手な bot が 30 回中 15% 未満しか走りきれないレベルは、作り直す（v を増やす）。
// お金はかからない（自前の計算だけ）。
import { writeFile } from 'node:fs/promises';
import { level, solve, trace, playAsBot, rng, LEVELS } from '../../games/oversteer/sim.js';

const out = { version: 1, levels: [] };
for (let n = 1; n <= LEVELS; n++) {
  let done = null;
  for (let v = 0; v < 20 && !done; v++) {
    const st = level(n, v);
    const sol = solve(st);
    if (!sol) { console.log(`level ${n} v${v}: ボットが走りきれない`); continue; }
    const line = trace(st, sol.inputs), R = rng(n * 977 + v);
    let ok = 0;
    for (let i = 0; i < 30; i++) if (playAsBot(st, line, 0.9, R).result === 'finish') ok++;
    if (ok < 5) { console.log(`level ${n} v${v}: 上手な bot が ${ok}/30 しか走りきれない`); continue; }
    done = { n, v, ai: { ticks: sol.ticks, inputs: sol.inputs } };
    console.log(`level ${n} v${v}: bot ${(sol.ticks / 60).toFixed(2)} s, 上手な bot ${ok}/30`);
  }
  if (!done) throw new Error('作れなかった: ' + n);
  out.levels.push(done);
}
await writeFile(new URL('../../games/oversteer/levels.json', import.meta.url), JSON.stringify(out));
console.log('levels.json に', out.levels.length, 'レベル');
