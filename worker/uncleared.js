/*
 * /api/uncleared … 試作「Uncleared」（ステージ進化案）のサーバー。
 *   ステージの一覧、挑戦の記録、世代交代を、1つの Durable Object（SQLite 版。Workers Free の範囲）に置く。
 *   クリアの申告は信じず、送られたタップの tick 列でステージを動かし直して確かめる（games/uncleared/sim.js を共用）。
 *
 *   GET  /api/uncleared/list?player=<id>[&onetry=on|off]  一覧、クリア済み、自分の名前と遊び方
 *   POST /api/uncleared/attempt  { player, stage, taps, via }  挑戦1回。結果と次のステージを返す
 *   GET  /api/uncleared/stats  試験の数字（人を特定するものは返さない）
 */
import { DurableObject } from 'cloudflare:workers';
import { decode, simulate, solve, pack, unpack } from '../games/uncleared/sim.js';
import { CONFIG, addAttempt, due, step, refill, nextFor } from '../games/uncleared/evolve.js';

// 1回きり（同じステージには1人1回）。'off' | 'on' | 'split'（人で半々に分ける）。
// 期間で分けるか人で分けるかは礼於が決める（Doc「最初の版と試し方」）。決まるまでは off。
// ?onetry=on / off を付けると、その人だけ切り替わる（試作の確認用。記録には切り替えた値が残る）
const ONE_TRY = 'off';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const ID = /^[a-z0-9]{16,40}$/;

export async function handleUncleared(request, env, url) {
  // 他サイトから書き込ませない（Origin がある場合は同じホストだけ）
  const origin = request.headers.get('Origin');
  if (origin) { try { if (new URL(origin).host !== url.host) return json({ error: 'forbidden' }, 403); } catch (e) { return json({ error: 'forbidden' }, 403); } }
  const stub = env.LAB.get(env.LAB.idFromName('lab-1'));
  return stub.fetch(new Request('https://lab' + url.pathname.replace('/api/uncleared', '') + url.search, request));
}

export class StageLab extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS stages (id INTEGER PRIMARY KEY, gen INTEGER, parent INTEGER, genes TEXT, status TEXT, attempts INTEGER, clears INTEGER,
      created_at INTEGER, cleared_by INTEGER, cleared_at INTEGER, bot TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, num INTEGER, mode TEXT, created_at INTEGER, last_at INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, stage INTEGER, player INTEGER, mode TEXT, via TEXT,
      first INTEGER, cleared INTEGER, floor INTEGER, floors INTEGER, reason TEXT, ticks INTEGER, at INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS attempts_player ON attempts (player, at)`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS attempts_stage ON attempts (stage, at)');
  }

  meta(k, d) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : d; }
  setMeta(k, v) { this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)); }
  newId() { const n = this.meta('nextId', 1); this.setMeta('nextId', n + 1); return n; }

  row(r) {
    return { id: r.id, gen: r.gen, parent: r.parent, genes: unpack(JSON.parse(r.genes)), status: r.status, attempts: r.attempts, clears: r.clears,
      createdAt: r.created_at, clearedBy: r.cleared_by, clearedAt: r.cleared_at, bot: JSON.parse(r.bot || '{}') };
  }
  active() { return this.sql.exec("SELECT * FROM stages WHERE status = 'active' ORDER BY id").toArray().map((r) => this.row(r)); }
  save(s) {
    this.sql.exec(`INSERT INTO stages (id, gen, parent, genes, status, attempts, clears, created_at, cleared_by, cleared_at, bot) VALUES (?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET status = excluded.status, attempts = excluded.attempts, clears = excluded.clears, cleared_by = excluded.cleared_by, cleared_at = excluded.cleared_at`,
      s.id, s.gen, s.parent, JSON.stringify(pack(s.genes)), s.status, s.attempts, s.clears, s.createdAt, s.clearedBy, s.clearedAt, JSON.stringify(s.bot || {}));
  }
  ensurePool(now) {
    const act = this.active();
    for (const s of refill(act, CONFIG, Math.random, () => this.newId(), now)) this.save(s);
  }
  player(id, now) {
    let p = this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0];
    if (!p) {
      const num = this.meta('nextPlayer', 1);
      this.setMeta('nextPlayer', num + 1);
      const mode = ONE_TRY === 'split' ? (num % 2 ? 'on' : 'off') : ONE_TRY;
      this.sql.exec('INSERT INTO players (id, num, mode, created_at, last_at) VALUES (?, ?, ?, ?, ?)', id, num, mode, now, now);
      p = { id, num, mode, created_at: now, last_at: now };
    }
    return p;
  }
  modeFor(p, q) { return q === 'on' || q === 'off' ? q : p.mode; }
  tried(num) { return new Set(this.sql.exec('SELECT DISTINCT stage FROM attempts WHERE player = ?', num).toArray().map((r) => r.stage)); }
  view(s, tried) {
    return { id: s.id, gen: s.gen, parent: s.parent, genes: pack(s.genes), attempts: s.attempts, clears: s.clears, floors: decode(s.genes).floors, tried: tried.has(s.id) };
  }

  /** AI のクリアの手順。作ったときに保存した手順を、念のためもう一度動かして確かめる。古いステージには保存がないので解き直す */
  aiTaps(s) {
    const st = decode(s.genes);
    if (Array.isArray(s.bot && s.bot.taps) && simulate(st, s.bot.taps).cleared) return s.bot.taps;
    const sol = solve(st);
    return sol.cleared ? sol.taps : null;
  }

  async fetch(request) {
    const url = new URL(request.url), now = Date.now();
    if (request.method === 'GET' && url.pathname === '/list') {
      const id = url.searchParams.get('player') || '';
      if (!ID.test(id)) return json({ error: 'bad player' }, 400);
      this.ensurePool(now);
      const p = this.player(id, now), tried = this.tried(p.num);
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      // try = 最初のクリアが何回目の挑戦だったか（そのあとの挑戦は数えない）
      const hall = this.sql.exec(`SELECT s.id, s.gen, s.attempts, s.clears, s.cleared_at, pl.num,
          (SELECT COUNT(*) FROM attempts a WHERE a.stage = s.id AND a.at <= s.cleared_at) try
        FROM stages s LEFT JOIN players pl ON pl.num = s.cleared_by
        WHERE s.status = 'cleared' ORDER BY s.cleared_at DESC LIMIT 20`).toArray()
        .map((r) => ({ id: r.id, gen: r.gen, attempts: r.attempts, clears: r.clears, try: r.try, by: r.num ? 'Player #' + r.num : null, at: r.cleared_at }));
      // クリア率 = クリア数 ÷ 挑戦回数（同じ人の何度もの挑戦も数える。全ステージの合計）
      // stages の attempts / clears は全部の挑戦を数えている（一覧から外れたあとも）ので、attempts 表を読まずに足し合わせる
      const tot = this.sql.exec('SELECT COALESCE(SUM(attempts), 0) n, COALESCE(SUM(clears), 0) c FROM stages').toArray()[0];
      return json({ me: { name: 'Player #' + p.num }, mode: this.modeFor(p, url.searchParams.get('onetry')), stages: this.active().map((s) => this.view(s, tried)), hall,
        totals: { attempts: tot.n, clears: tot.c } });
    }
    if (request.method === 'POST' && url.pathname === '/attempt') {
      let b; try { b = await request.json(); } catch (e) { return json({ error: 'bad body' }, 400); }
      if (!b || !ID.test(b.player || '') || !Number.isInteger(b.stage) || !Array.isArray(b.taps) || b.taps.length > 60) return json({ error: 'bad body' }, 400);
      const p = this.player(b.player, now);
      const r = this.sql.exec('SELECT * FROM stages WHERE id = ?', b.stage).toArray()[0];
      if (!r) return json({ error: 'no stage' }, 404);
      const s = this.row(r);
      const mode = b.mode === 'on' || b.mode === 'off' ? b.mode : p.mode;
      const tried = this.tried(p.num);
      const first = !tried.has(s.id);
      if (mode === 'on' && !first) return json({ error: 'tried' }, 409);
      const st = decode(s.genes);
      const res = simulate(st, b.taps.map((t) => Number(t)));
      // 前の記録（または一覧を開いたとき）から、そのプレイにかかる時間も経っていないクリアは受けない
      if (res.cleared && now - (p.last_at || 0) < res.ticks * (1000 / 60) * 0.7) return json({ error: 'too fast' }, 429);
      const via = ['list', 'again', 'next'].includes(b.via) ? b.via : 'list';
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      this.sql.exec('INSERT INTO attempts (stage, player, mode, via, first, cleared, floor, floors, reason, ticks, at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        s.id, p.num, mode, via, first ? 1 : 0, res.cleared ? 1 : 0, res.floor, st.floors, res.reason, res.ticks, now);
      let firstClear = false;
      if (s.status === 'active') {
        firstClear = addAttempt(s, res.cleared, p.num, now);
        this.save(s);
        if (firstClear) this.ensurePool(now);
        const total = this.meta('total', 0) + 1;
        this.setMeta('total', total);
        if (due(CONFIG, total, this.meta('lastStepAt', now), this.meta('lastStepTotal', 0), now)) {
          const out = step(this.active(), CONFIG, Math.random, () => this.newId(), now);
          for (const x of out.retired) this.save(x);
          for (const x of out.created) this.save(x);
          this.setMeta('lastStepAt', now); this.setMeta('lastStepTotal', total);
          this.setMeta('steps', this.meta('steps', 0) + 1);
        }
        if (this.meta('lastStepAt', null) == null) this.setMeta('lastStepAt', now);
      } else {
        // 世代交代で一覧から外れた（子を生んだ・あふれた）が、まだ誰もクリアしていないステージ。
        // 外れる直前の一覧から選んだ人や、続けて挑んだ人のクリアも、最初のクリアとして名前を残す
        s.attempts++;
        if (res.cleared) {
          s.clears++;
          if (s.clearedBy == null) { s.status = 'cleared'; s.clearedBy = p.num; s.clearedAt = now; firstClear = true; }
        }
        this.save(s);
      }
      // 世代交代で状態が変わっていることがあるので、返す前に読み直す
      const fresh = this.sql.exec('SELECT * FROM stages WHERE id = ?', s.id).toArray()[0];
      const now_s = fresh ? this.row(fresh) : s;
      const act = this.active(), triedNow = this.tried(p.num);
      const nx = nextFor(act, now_s, mode === 'on' ? triedNow : new Set());
      return json({ result: res, firstClear, name: 'Player #' + p.num, stage: { id: s.id, attempts: now_s.attempts, status: now_s.status },
        next: nx ? this.view(nx, triedNow) : null, canAgain: mode === 'off' });
    }
    if (request.method === 'GET' && url.pathname === '/replay') {
      // AI のクリアの記録（押した時刻の並び）。人がクリアしたステージ（一覧から外れたもの）か、自分がクリアしたステージだけ見せる
      const id = url.searchParams.get('player') || '', sid = Number(url.searchParams.get('stage'));
      if (!ID.test(id) || !Number.isInteger(sid)) return json({ error: 'bad query' }, 400);
      const r = this.sql.exec('SELECT * FROM stages WHERE id = ?', sid).toArray()[0];
      if (!r) return json({ error: 'no stage' }, 404);
      const s = this.row(r);
      const p = this.sql.exec('SELECT num FROM players WHERE id = ?', id).toArray()[0];
      const mine = p && this.sql.exec('SELECT 1 FROM attempts WHERE stage = ? AND player = ? AND cleared = 1 LIMIT 1', sid, p.num).toArray().length > 0;
      if (s.status !== 'cleared' && !mine) return json({ error: 'locked' }, 403);
      const taps = this.aiTaps(s);
      if (!taps) return json({ error: 'no replay' }, 404);
      return json({ stage: this.view(s, new Set()), taps });
    }
    if (request.method === 'GET' && url.pathname === '/stats') return json(this.stats(now));
    return json({ error: 'not found' }, 404);
  }

  /** 試験の数字。「もう1回」= 結果のあと 10 分以内に同じ人が次の挑戦をしたか */
  stats(now) {
    const one = (q, ...a) => this.sql.exec(q, ...a).toArray()[0] || {};
    const byMode = this.sql.exec(`SELECT a.mode, COUNT(*) n,
        SUM(CASE WHEN EXISTS (SELECT 1 FROM attempts b WHERE b.player = a.player AND b.id > a.id AND b.at - a.at < 600000) THEN 1 ELSE 0 END) again,
        SUM(a.first) firsts, SUM(CASE WHEN a.first = 1 AND a.cleared = 1 THEN 1 ELSE 0 END) firstClears
      FROM attempts a GROUP BY a.mode`).toArray();
    // 初めて遊んだ人のうち、最初の1回のあと自分からもう1回押した人の割合
    const newbies = one(`SELECT COUNT(*) n, SUM(CASE WHEN (SELECT COUNT(*) FROM attempts b WHERE b.player = p.num AND b.at - p.created_at < 600000) >= 2 THEN 1 ELSE 0 END) again
      FROM players p WHERE EXISTS (SELECT 1 FROM attempts a WHERE a.player = p.num)`);
    const days = this.sql.exec(`SELECT player, COUNT(DISTINCT CAST(at / 86400000 AS INTEGER)) d FROM attempts GROUP BY player ORDER BY d DESC LIMIT 10`).toArray().map((r) => ({ player: 'Player #' + r.player, days: r.d }));
    const gen = one("SELECT MAX(gen) maxGen, AVG(gen) meanGen FROM stages WHERE status = 'active'");
    const byDay = this.sql.exec(`SELECT CAST(at / 86400000 AS INTEGER) day, COUNT(*) n, SUM(first) firsts, SUM(CASE WHEN first = 1 AND cleared = 1 THEN 1 ELSE 0 END) firstClears
      FROM attempts GROUP BY day ORDER BY day DESC LIMIT 30`).toArray()
      .map((r) => ({ day: new Date(r.day * 86400000).toISOString().slice(0, 10), attempts: r.n, firstTryClearRate: r.firsts ? r.firstClears / r.firsts : null }));
    // 一覧にあるステージを、AI の手順で今もう一度動かしてクリアできるか確かめる
    const act = this.active();
    const aiCleared = act.filter((s) => this.aiTaps(s)).length;
    const tot = one('SELECT COUNT(*) n, COALESCE(SUM(cleared), 0) c FROM attempts');
    return {
      aiCheck: { active: act.length, aiCleared },
      clearRate: tot.n ? tot.c / tot.n : null, clears: tot.c,
      stagesMade: one('SELECT COUNT(*) n FROM stages').n,
      total: tot.n, players: one('SELECT COUNT(*) n FROM players').n,
      cleared: one("SELECT COUNT(*) n FROM stages WHERE status = 'cleared'").n, steps: this.meta('steps', 0),
      maxGen: gen.maxGen, meanGen: gen.meanGen, config: { ...CONFIG, ONE_TRY },
      firstPlayersWhoPlayedAgain: newbies.n ? newbies.again / newbies.n : null, firstPlayers: newbies.n,
      byMode: byMode.map((r) => ({ mode: r.mode, attempts: r.n, againRate: r.n ? r.again / r.n : null, firstTryClearRate: r.firsts ? r.firstClears / r.firsts : null })),
      mostDays: days, byDay,
    };
  }
}
