// 塔（CANON 論理14）の区切りを作って games/uncleared/tower.json に書き出す。
//   node scripts/uncleared/tower.mjs [区切りの数=40] [機械が登り始める時刻 ISO] [1階に何時間=2]
// 塔は10階ずつの区切り。区切り c は「レベル k の足場」を下から上へ徐々に上げたもの（sim.js の opt.ramp）。
// k は区切りごとに 5 → 200 へ上がり、200 に届いたらそのまま（限りなく上げるのは未決。CANON 論理14）。
// チェック:
//   - ボット（solveFast、ふだんと同じ押しどころの決まり）がクリアできる（解けることの証明。U1）
//   - いちばん上手な bot が 60 回中 5% 以上クリアできる（ありえないほど難しい区切りを作らない）
//   - いちばん下の区切りは、腕前ふつうの bot が 30% 以上クリアできる（最初の区切りで止まりきらない）
//   （bot の腕前は式で置いたもので、人では測っていない）
import { writeFile } from 'node:fs/promises';
import { rng, level, solveFast, playAsBot, simulate } from '../../games/uncleared/sim.js';

const COUNT = Number(process.argv[2] ?? 40);
const start = process.argv[3] || new Date().toISOString();
const hoursPerFloor = Number(process.argv[4] ?? 2);
const FLOORS = 10;
const kAt = (c) => Math.min(200, 5 + 8 * c);
const sections = [];
for (let c = 0; c < COUNT; c++) {
  const n = 3000 + c, ramp = [kAt(c), kAt(c + 1)];
  let ok = null;
  for (let v = 0; v < 200 && !ok; v++) {
    const st = level(n, v, { floors: FLOORS, ramp });
    const ai = solveFast(st);
    if (!ai.cleared || !simulate(st, ai.taps).cleared) continue;
    const rand = rng(n * 17 + v);
    const rate = (skill, T) => { let k = 0; for (let i = 0; i < T; i++) if (playAsBot(st, skill, rand).cleared) k++; return k / T; };
    if (rate(1, 60) < 0.05) continue;
    if (c === 0 && rate(0.5, 60) < 0.3) continue;
    ok = { c, n, v, floors: FLOORS, ramp, bot: { ticks: ai.ticks, taps: ai.taps } };
  }
  if (!ok) throw new Error(`区切り ${c} が作れない`);
  sections.push(ok);
  console.log(c, 'v', ok.v, 'ramp', ramp.join('-'), 'bot', ok.bot.ticks);
}
await writeFile('games/uncleared/tower.json', JSON.stringify({ start: new Date(start).toISOString(), hoursPerFloor, floors: FLOORS, sections }) + '\n');
console.log(`塔: ${sections.length} 区切り（${sections.length * FLOORS} 階）を games/uncleared/tower.json に書いた`);
