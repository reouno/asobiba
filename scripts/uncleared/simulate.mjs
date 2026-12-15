// 「回るか」の机上試験。人の代わりに腕前のばらついた bot を遊ばせて、世代が進むか・初挑戦でクリアできる率が下がるかを見る。
//   node scripts/uncleared/simulate.mjs [1日の挑戦数...] [--days 30] [--mode attempts|daily] [--every 30]
// 例: node scripts/uncleared/simulate.mjs 50 200 1000
import { rng, playAsBot, decode } from '../../games/uncleared/sim.js';
import { CONFIG, addAttempt, due, step, refill } from '../../games/uncleared/evolve.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const days = Number(opt('days', 30));
const mode = opt('mode', 'attempts');
const every = Number(opt('every', CONFIG.STEP.every));
const rates = args.filter((a, i) => /^\d+$/.test(a) && !args[i - 1]?.startsWith('--')).map(Number);
const cfg = { ...CONFIG, STEP: mode === 'daily' ? { mode: 'daily' } : { mode: 'attempts', every } };

function run(perDay, seed = 1) {
  const rand = rng(seed), botRand = rng(seed * 7 + 3);
  let id = 0; const newId = () => ++id;
  const DAY = 24 * 3600 * 1000;
  // 遊ぶ人: 1日の挑戦数の 1/5 くらいの人数。腕前はふつうを中心にばらつく
  const people = Array.from({ length: Math.max(20, Math.round(perDay / 5)) }, () => {
    let s = 0; for (let i = 0; i < 4; i++) s += rand();
    return Math.min(1, Math.max(0, 0.5 + ((s - 2) / 0.577) * 0.18));
  });
  let active = refill([], cfg, rand, newId, 0);
  let total = 0, lastAt = 0, lastTotal = 0, steps = 0, made = 0, makeMs = 0;
  const seen = new Set(), rows = [];
  for (let d = 0; d < days; d++) {
    let first = 0, firstWins = 0, wins = 0;
    for (let k = 0; k < perDay; k++) {
      const now = d * DAY + (k / perDay) * DAY;
      const p = Math.floor(rand() * people.length);
      const st = active[Math.floor(rand() * active.length)];
      const res = playAsBot(decode(st.genes), people[p], botRand);
      const key = p + ':' + st.id;
      if (!seen.has(key)) { seen.add(key); first++; if (res.cleared) firstWins++; }
      if (res.cleared) wins++;
      total++;
      if (addAttempt(st, res.cleared, p, now)) {
        active = active.filter((s) => s.status === 'active');
        const t1 = performance.now();
        const more = refill(active, cfg, rand, newId, now);
        makeMs += performance.now() - t1; made += more.length;
        active = active.concat(more);
      }
      if (due(cfg, total, lastAt, lastTotal, now)) {
        const t1 = performance.now();
        const out = step(active, cfg, rand, newId, now);
        makeMs += performance.now() - t1; made += out.created.length;
        active = out.active;
        lastAt = now; lastTotal = total; steps++;
      }
    }
    const gens = active.map((s) => s.gen);
    rows.made = made; rows.makeMs = makeMs;
    rows.push({ day: d + 1, firstRate: first ? firstWins / first : 0, clearRate: wins / perDay, maxGen: Math.max(...gens), meanGen: gens.reduce((a, b) => a + b, 0) / gens.length, steps });
  }
  return rows;
}

for (const perDay of rates.length ? rates : [50, 200, 1000]) {
  const t0 = Date.now();
  const rows = run(perDay);
  console.log(`\n== 1日 ${perDay} 回 / ${days} 日 / 世代交代: ${cfg.STEP.mode === 'daily' ? '1日1回' : '挑戦 ' + cfg.STEP.every + ' 回ごと'} (${((Date.now() - t0) / 1000).toFixed(0)} 秒) ==`);
  console.log('日\t初挑戦のクリア率\t全体のクリア率\t最大の世代\t平均の世代');
  for (const r of rows) if (r.day === 1 || r.day % 7 === 0 || r.day === 14 || r.day === days)
    console.log(`${r.day}\t${(r.firstRate * 100).toFixed(0)}%\t\t${(r.clearRate * 100).toFixed(0)}%\t\t${r.maxGen}\t\t${r.meanGen.toFixed(1)}`);
  console.log(`新しく作ったステージ: ${rows.made} 個（1日あたり ${(rows.made / days).toFixed(0)} 個）/ 作るのにかかった計算: 1日あたり ${(rows.makeMs / days / 1000).toFixed(1)} 秒、1個あたり ${(rows.makeMs / Math.max(1, rows.made)).toFixed(0)} ms`);
}
