// 腕前を変えた bot で、腕の差がタイムに出るかを見る（人では測っていない）。
//   node scripts/oversteer/bots.mjs [種]
// 各レベルを 40 回ずつ走らせ、走りきれた回の最速を、ボットのタイムに対する倍率で出す。
import { readFile } from 'node:fs/promises';
import { level, trace, playAsBot, rng } from '../../games/oversteer/sim.js';

const LV = JSON.parse(await readFile(new URL('../../games/oversteer/levels.json', import.meta.url)));
const seed = Number(process.argv[2] || 1);
const SK = [0.5, 0.9];
const sum = Object.fromEntries(SK.map((s) => [s, { best: 0, ai: 0, clears: 0, tries: 0, all: true }]));
for (const l of LV.levels) {
  const st = level(l.n, l.v), line = trace(st, l.ai.inputs);
  const row = [`level ${l.n}`, `bot ${(l.ai.ticks / 60).toFixed(2)}`];
  for (const sk of SK) {
    const R = rng(seed * 1000 + l.n * 7 + Math.round(sk * 10));
    let best = Infinity, ok = 0;
    for (let i = 0; i < 40; i++) { const r = playAsBot(st, line, sk, R); if (r.result === 'finish') { ok++; best = Math.min(best, r.ticks); } }
    const S = sum[sk];
    S.tries += 40; S.clears += ok;
    if (ok) { S.best += best; S.ai += l.ai.ticks; } else S.all = false;
    row.push(`skill ${sk}: ${ok ? (best / l.ai.ticks).toFixed(2) + 'x' : '-'} (${ok}/40)`);
  }
  console.log(row.join('  '));
}
for (const sk of SK) {
  const S = sum[sk];
  console.log(`skill ${sk}: 走りきれたレベルのベストの合計はボットの ${(S.best / S.ai).toFixed(2)} 倍、走りきれた回 ${(S.clears / S.tries * 100).toFixed(0)}%`);
}
const a = sum[0.5], b = sum[0.9];
console.log(`上手な bot はふつうの bot より ${((1 - (b.best / b.ai) / (a.best / a.ai)) * 100).toFixed(0)}% 速い（同じレベルどうしではない目安）`);
