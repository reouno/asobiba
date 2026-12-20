// 週のレベル（全員に同じ時刻に開く、難しいレベル）を作って games/uncleared/weekly.json に足す。
//   node scripts/uncleared/weekly.mjs <週の番号> <開く時刻 ISO> [本数=3]
// 決め方:
//   - 30 階（ふだんのレベルの最大 16 階の倍ほど）。1回の挑戦が長く、1つのミスで最初から
//   - ボット（solveFast、ふだんと同じ押しどころの決まり）がクリアできる = 解けることの証明
//   - いちばん上手な bot（skill 1）が 200 回中 1〜10%、腕前 0.85 の bot が 2% 以下しかクリアできない
//     （bot の腕前は式で置いたもので、人では測っていない）
// レベルは種から決まるので、残すのは n・v・階の数とボットの手順だけ。ボットの手順は画面では初クリアまで隠す
// （このファイルは公開なので、手順を読める人には隠せない。道具の部門はそれを前提に分けている）
import { writeFile, readFile } from 'node:fs/promises';
import { rng, level, solveFast, playAsBot, simulate } from '../../games/uncleared/sim.js';

const week = Number(process.argv[2]), opens = process.argv[3], count = Number(process.argv[4] ?? 3);
if (!Number.isInteger(week) || week < 1 || !opens || Number.isNaN(Date.parse(opens))) throw new Error('使い方: weekly.mjs <週> <開く時刻 ISO> [本数]');
const FLOORS = 30, TRIES = 200;
const path = 'games/uncleared/weekly.json';
let data = { weeks: [] };
try { data = JSON.parse(await readFile(path, 'utf8')); } catch (e) {}
data.weeks = data.weeks.filter((w) => w.week !== week);
const n = 1000 + week; // ふだんのレベル（1〜200）と種が重ならない番号
const levels = [];
for (let v = 0; levels.length < count && v < 400; v++) {
  const st = level(n, v, { floors: FLOORS });
  const ai = solveFast(st);
  if (!ai.cleared || !simulate(st, ai.taps).cleared) continue;
  const rand = rng(n * 131 + v);
  const rate = (skill) => { let c = 0; for (let i = 0; i < TRIES; i++) if (playAsBot(st, skill, rand).cleared) c++; return c / TRIES; };
  const top = rate(1);
  if (top < 0.01 || top > 0.1) continue;
  const good = rate(0.85);
  if (good > 0.02) continue;
  const id = `${week}${'abcdefgh'[levels.length]}`;
  levels.push({ id, n, v, floors: FLOORS, bot: { ticks: ai.ticks, taps: ai.taps }, check: { top, good } });
  console.log(id, 'v', v, 'bot', ai.ticks, 'top', top, 'good', good);
}
if (levels.length < count) throw new Error(`${count} 本そろわなかった（${levels.length} 本）`);
data.weeks.push({ week, opens: new Date(opens).toISOString(), levels });
data.weeks.sort((a, b) => a.week - b.week);
await writeFile(path, JSON.stringify(data) + '\n');
console.log(`週 ${week}: ${levels.length} 本を ${path} に書いた`);
