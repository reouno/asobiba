/*
 * 世代交代のきまり（サーバーと机上の試験で共通）。ステージの一覧を受け取って、変えたものを返すだけの関数。
 *
 * - 誰かにクリアされたステージは、その場でクリア済み一覧に移る（新しいステージは生まない）
 * - 世代交代のとき、JUDGE_AFTER 回以上挑戦されて誰にもクリアされていないステージだけが、新しいステージを CHILDREN 個生む
 *   （設定値を少しずらしたもの。もう1つの未クリアと混ぜることもある）。生んだステージは一覧から下がる
 * - 一覧が POOL 個より少なくなったら、未クリアのステージから作って足す（未クリアがなければゼロから作る）
 * - 世代交代の間隔は「挑戦 every 回ごと」か「1日1回」
 */
import { child, fresh } from './sim.js';

export const CONFIG = {
  POOL: 9,          // 一覧に並べる数
  JUDGE_AFTER: 15,  // 何回挑戦されたら判定するか
  CHILDREN: 3,      // 1つが生む数
  STEP: { mode: 'attempts', every: 30 }, // または { mode: 'daily' }
};

/** 挑戦1回の結果を足す。クリアならそのステージはクリア済みに */
export function addAttempt(stage, cleared, who, now) {
  stage.attempts++;
  if (cleared) {
    stage.clears++;
    if (stage.status === 'active') { stage.status = 'cleared'; stage.clearedBy = who; stage.clearedAt = now; return true; }
  }
  return false;
}

/** 世代交代をする時か */
export function due(cfg, totalAttempts, lastStepAt, lastStepTotal, now) {
  if (cfg.STEP.mode === 'daily') return now - lastStepAt >= 24 * 3600 * 1000;
  return totalAttempts - lastStepTotal >= cfg.STEP.every;
}

function make(src, partner, rand, newId, now) {
  const c = src ? child(src.genes, partner && partner.genes, rand) : null;
  const f = c || fresh(rand);
  if (!f) return null;
  return {
    id: newId(), gen: c ? src.gen + 1 : 0, parent: c ? src.id : null, genes: f.genes,
    status: 'active', attempts: 0, clears: 0, createdAt: now, clearedBy: null, clearedAt: null,
    bot: { narrowest: f.check.best.narrowest, casual: f.check.casual, taps: f.check.best.taps },
  };
}

/**
 * 世代交代。active は今の一覧（status 'active' のもの）。
 * 返り値: { active: 新しい一覧, created: 作ったもの, retired: 一覧から下がったもの }
 */
export function step(active, cfg, rand, newId, now) {
  const parents = active.filter((s) => s.attempts >= cfg.JUDGE_AFTER && s.clears === 0);
  const rest = active.filter((s) => !parents.includes(s));
  const created = [], retired = [];
  // 長く生き残ったものから順に生ませる
  parents.sort((a, b) => b.attempts - a.attempts);
  for (const p of parents) {
    p.status = 'bred';
    retired.push(p);
    const partner = parents.length > 1 ? parents[Math.floor(rand() * parents.length)] : null;
    for (let k = 0; k < cfg.CHILDREN; k++) {
      const c = make(p, partner === p ? null : partner, rand, newId, now);
      if (c) created.push(c);
    }
  }
  let next = created.concat(rest);
  // 多すぎたら、まだ判定していない古い世代から下げる
  if (next.length > cfg.POOL) {
    const keep = created.slice(0, cfg.POOL);
    const room = cfg.POOL - keep.length;
    const restSorted = rest.slice().sort((a, b) => b.gen - a.gen || b.attempts - a.attempts);
    for (const d of restSorted.slice(room)) { d.status = 'dropped'; retired.push(d); }
    for (const d of created.slice(cfg.POOL)) d.status = 'dropped'; // 作ったが並べないもの（保存もしない）
    next = keep.concat(restSorted.slice(0, room));
  }
  const more = refill(next, cfg, rand, newId, now);
  return { active: next.concat(more), created: created.filter((c) => c.status === 'active').concat(more), retired };
}

/** 一覧が POOL 個より少なければ足す。未クリアで挑戦の多いものから作る */
export function refill(active, cfg, rand, newId, now) {
  const out = [];
  const src = active.filter((s) => s.status === 'active').sort((a, b) => b.attempts - a.attempts);
  while (active.length + out.length < cfg.POOL) {
    const base = src.length ? src[Math.floor(rand() * Math.min(3, src.length))] : null;
    const c = make(base, null, rand, newId, now);
    if (!c) break;
    out.push(c);
  }
  return out;
}

/** 1回きりのときに次に出すステージ: 同じ親から作られたもの → ほかの未挑戦 → なし */
export function nextFor(active, current, tried) {
  const open = active.filter((s) => s.status === 'active' && s.id !== current.id && !tried.has(s.id));
  const sib = open.filter((s) => current.parent != null && s.parent === current.parent);
  return sib[0] || open[0] || null;
}
