// レベルを作って自動チェックに通し、AI の手順（決まりの中で探した速い道。いちばん速いとは限らない）と一緒に games/uncleared/levels.json に書き出す。
// ゲーム画面とサーバーはこのファイルを読む（レベルは種から決まるので、保存するのは作り直しの番号 v と AI の手順だけ）。
//   node scripts/uncleared/levels.mjs [レベル数=200]
//   node scripts/uncleared/levels.mjs --ai-only   今のレベル（v）はそのままで、AI の手順だけ探し直す（遊び方の決まりを変えたとき）
// チェック:
//   - AI（solveFast）がクリアできる
//   - レベル 1〜20（通しの部門）は、腕前ふつうの bot が 30 回中 45% 以上、いちばん上手な bot が 50% 以上クリアする
//   - 21 以降は、いちばん上手な bot が 30 回中 15% 以上クリアする（人が届く余地は残す）
import { writeFile, readFile } from 'node:fs/promises';
import { rng, level, solveFast, playAsBot, simulate, RUN_LEVELS, TPS } from '../../games/uncleared/sim.js';

if (process.argv.includes('--ai-only')) {
  const data = JSON.parse(await readFile('games/uncleared/levels.json', 'utf8'));
  let faster = 0;
  for (const l of data.levels) {
    const ai = solveFast(level(l.n, l.v));
    if (!ai.cleared || !simulate(level(l.n, l.v), ai.taps).cleared) throw new Error(`レベル ${l.n} を AI がクリアできない`);
    // 探し方を広げても、前に見つけた道より遅くなることはある（残す数に限りがあるので）。そのときは前の道を残す
    if (ai.ticks >= l.ai.ticks) continue;
    faster++;
    l.ai = { ticks: ai.ticks, taps: ai.taps };
  }
  await writeFile('games/uncleared/levels.json', JSON.stringify(data) + '\n');
  const run = data.levels.slice(0, RUN_LEVELS).reduce((a, l) => a + l.ai.ticks, 0);
  console.log(`AI の手順を探し直した（${data.levels.length} レベル、速くなった ${faster}）。AI の通し（1〜${RUN_LEVELS}）${(run / TPS).toFixed(2)} 秒`);
  process.exit(0);
}

const N = Number(process.argv[2] ?? 200);
const out = [];
const t0 = Date.now();
let redo = 0;
for (let n = 1; n <= N; n++) {
  for (let v = 0; v < 60; v++) {
    const st = level(n, v);
    const ai = solveFast(st);
    if (!ai.cleared || !simulate(st, ai.taps).cleared) { redo++; continue; }
    const rand = rng(n * 31 + v);
    const rate = (skill) => { let c = 0; for (let i = 0; i < 30; i++) if (playAsBot(st, skill, rand).cleared) c++; return c / 30; };
    if (n <= RUN_LEVELS ? rate(0.5) < 0.45 || rate(1) < 0.5 : rate(1) < 0.15) { redo++; continue; }
    out.push({ n, v, floors: st.floors, ai: { ticks: ai.ticks, taps: ai.taps } });
    break;
  }
  if (out.length !== n) throw new Error(`レベル ${n} が 60 回作り直しても通らない`);
}
const run = out.slice(0, RUN_LEVELS).reduce((a, l) => a + l.ai.ticks, 0);
await writeFile('games/uncleared/levels.json', JSON.stringify({ made: N, levels: out }) + '\n');
console.log(`${N} レベル（作り直し ${redo} 回、${((Date.now() - t0) / 1000).toFixed(0)} 秒）。AI の通し（1〜${RUN_LEVELS}）${(run / TPS).toFixed(2)} 秒`);
