// 腕の差がタイムに出るかの机上試験。腕前の違う bot にレベル 1〜20 を遊ばせて、
// クリア率、クリアしたときのタイム、通し（丸ノコか時間切れでやり直し、時間は止まらない）のタイムを比べる。
//   node scripts/uncleared/bots.mjs [1レベルあたりの回数=30] [--runs 8]
import { rng, level, solveFast, playAsBot, botLevelTime, RUN_LEVELS, TPS } from '../../games/uncleared/sim.js';
import { readFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const per = Number(args.find((a) => /^\d+$/.test(a)) ?? 30);
const ri = args.indexOf('--runs');
const runs = ri >= 0 ? Number(args[ri + 1]) : 8;
let data = null;
try { data = JSON.parse(await readFile('games/uncleared/levels.json', 'utf8')); } catch (e) {}
const stOf = (n) => level(n, data ? data.levels[n - 1].v : 0);
const ai = Array.from({ length: RUN_LEVELS }, (_, i) => (data ? data.levels[i].ai : solveFast(stOf(i + 1))));
const aiRun = ai.reduce((a, b) => a + b.ticks, 0);
const fmt = (t) => { const s = t / TPS; return s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` : s.toFixed(1) + 's'; };
const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
console.log(`AI: 通し ${fmt(aiRun)}`);
const rows = [];
for (const skill of [0.2, 0.5, 0.8, 1.0]) {
  const rand = rng(Math.round(skill * 1000) + 7);
  let clears = 0, n = 0;
  const ratio = [];
  for (let lv = 1; lv <= RUN_LEVELS; lv++) {
    const st = stOf(lv);
    for (let i = 0; i < per; i++) {
      const r = playAsBot(st, skill, rand); n++;
      if (r.cleared) { clears++; ratio.push(r.ticks / ai[lv - 1].ticks); }
    }
  }
  const full = [];
  let gaveUp = 0;
  for (let k = 0; k < runs; k++) {
    let tot = 0;
    for (let lv = 1; lv <= RUN_LEVELS; lv++) { const r = botLevelTime(stOf(lv), skill, rand); tot += r.ticks; if (r.gaveUp) gaveUp++; }
    full.push(tot);
  }
  rows.push({ skill, clear: clears / n, ratio: med(ratio), full: med(full), gaveUp });
  console.log(`skill ${skill}: クリア率 ${(100 * clears / n).toFixed(0)}% / クリアしたときのタイム（AI 比、中央）${med(ratio).toFixed(2)} / 通し ${fmt(med(full))}（AI 比 ${(med(full) / aiRun).toFixed(2)}）${gaveUp ? ` / あきらめ ${gaveUp}` : ''}`);
}
const mid = rows.find((r) => r.skill === 0.5), top = rows.find((r) => r.skill === 1);
console.log(`いちばん上手な bot は、ふつうの bot より 1レベルのタイムが ${(100 * (1 - top.ratio / mid.ratio)).toFixed(0)}% 速い / 通しが ${(100 * (1 - top.full / mid.full)).toFixed(0)}% 速い（目安 15% 以上）`);
