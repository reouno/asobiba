/*
 * /api/uncleared … 試作「Uncleared」（AI が先にクリアしたレベルを、人がタイムで追う）のサーバー。
 *   記録は1つの Durable Object（SQLite 版。Workers Free の範囲）に置く。
 *   レベルの中身と AI の手順は games/uncleared/levels.json（scripts/uncleared/levels.mjs で作る）。サーバーは作らない。
 *   クリアの申告は信じず、送られた入力（押した tick と押していた長さ）でレベルを動かし直して確かめる（games/uncleared/sim.js を共用）。
 *
 *   GET  /api/uncleared/list?player=<id>&src=<場>  レベルごとの AI・最速・自分の最速、通しの部門、自分の名前。開いた回（visits）と来た場も残す
 *   POST /api/uncleared/attempt { player, level, taps }   1レベルの挑戦1回。結果と記録を返す
 *   POST /api/uncleared/start   { player }                 通しの部門を始めた（終わりの申告が速すぎないかの確かめに使う）
 *   POST /api/uncleared/run     { player, attempts }       通しの部門を終えた。attempts: [{ n, taps }]（やり直した回も全部）
 *   GET  /api/uncleared/ghost?player=<id>&level=<n>     自分の最速の手順（ゴースト用）
 *   GET  /api/uncleared/stats   試験の数字（人を特定するものは返さない）。場ごとの人数・遊んだ割合・戻った日数、どこで止まったか、レベルごとの数字
 *
 *   ほかのサイト（CrazyGames、itch.io、Newgrounds）に置いたゲームからの読み書きは、OFFSITE のホストだけ受ける（CORS）
 *
 *   前の版（ステージが子を生む案）の表 stages / attempts は消さずに残している（もう読まない）。
 *   動きの決まり（RULES）を変えたときは、前の決まりの記録の表を名前を変えて残し（lv_best_r1 など）、記録を数え直す。
 *   前の決まりのタイムとは比べられないため。開いたレベル（どこまで遊べるか）だけは前の記録からも引き継ぐ。
 */
import { DurableObject } from 'cloudflare:workers';
import { level, simulate, validTaps, runTime, RUN_LEVELS } from '../games/uncleared/sim.js';
import LEVELS from '../games/uncleared/levels.json';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const ID = /^[a-z0-9]{16,40}$/;
const N = LEVELS.levels.length;
const AI_RUN = LEVELS.levels.slice(0, RUN_LEVELS).reduce((a, l) => a + l.ai.ticks, 0);
const stCache = new Map();
function stOf(n) {
  if (!Number.isInteger(n) || n < 1 || n > N) return null;
  if (!stCache.has(n)) stCache.set(n, level(n, LEVELS.levels[n - 1].v));
  return stCache.get(n);
}
const name = (num) => 'Player #' + num;
// 動きの決まりの版。1 = 作りものの跳び上がり、2 = 押している間の力と重力、3 = 地面に落ちたら終わり（どちらも 2026-12-18）
const RULES = 3;
const RECORD_TABLES = ['lv_attempts', 'lv_best', 'lv_runs'];

// ゲームを置いてよいほかのサイト（ゲームのファイルが配られるホスト）。ここにないサイトからは読み書きさせない
const OFFSITE = /(^|\.)(crazygames\.com|itch\.zone|ungrounded\.net|newgrounds\.com)$/;

export async function handleUncleared(request, env, url) {
  // Origin がある場合は、同じホストか OFFSITE だけ
  const origin = request.headers.get('Origin');
  let cors = null;
  if (origin) {
    let host = '';
    try { host = new URL(origin).hostname; if (new URL(origin).protocol !== 'https:' && host !== url.hostname) host = ''; } catch (e) {}
    if (!host) return json({ error: 'forbidden' }, 403);
    if (new URL(origin).host !== url.host) {
      if (!OFFSITE.test(host)) return json({ error: 'forbidden' }, 403);
      cors = { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type',
        'access-control-max-age': '86400', vary: 'Origin' };
    }
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 405, headers: cors || {} });
  const stub = env.LAB.get(env.LAB.idFromName('lab-1'));
  const res = await stub.fetch(new Request('https://lab' + url.pathname.replace('/api/uncleared', '') + url.search, request));
  if (!cors) return res;
  const h = new Headers(res.headers);
  for (const k in cors) h.set(k, cors[k]);
  return new Response(res.body, { status: res.status, headers: h });
}
const SRC = /^[a-z0-9.-]{1,40}$/;
// /stats で場ごとに分けて見せる場。ほかは other にまとめる（だれでも好きな名前を送れるので）
const KNOWN_SRC = /^(before-tracking|direct|crazygames|itch|newgrounds|asobiba|(old\.|m\.)?reddit\.com|x\.com|t\.co|twitter\.com|news\.ycombinator\.com|google|bing\.com|duckduckgo\.com)$/;
const VISIT_GAP = 30 * 60 * 1000; // 30 分あいたら別の回として数える

export class StageLab extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, num INTEGER, mode TEXT, created_at INTEGER, last_at INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)`);
    // 動きの決まりが変わったら、前の記録の表を残したまま脇へ置く（索引の名前がぶつからないよう索引は消す）
    const rules = this.meta('rules', 1);
    if (rules < RULES) {
      const has = (t) => this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", t).toArray().length > 0;
      if (has('lv_best')) {
        this.sql.exec('DROP INDEX IF EXISTS lv_attempts_player');
        this.sql.exec('DROP INDEX IF EXISTS lv_best_level');
        for (const t of RECORD_TABLES) if (has(t)) this.sql.exec(`ALTER TABLE ${t} RENAME TO ${t}_r${rules}`);
        this.sql.exec('DROP TABLE IF EXISTS lv_open');
        this.setMeta('archives', this.meta('archives', []).concat([`lv_best_r${rules}`]));
      }
      this.setMeta('rules', RULES);
    }
    this.sql.exec(`CREATE TABLE IF NOT EXISTS lv_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, player INTEGER, level INTEGER, mode TEXT,
      cleared INTEGER, floor INTEGER, reason TEXT, ticks INTEGER, at INTEGER)`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS lv_attempts_player ON lv_attempts (player, at)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS lv_best (player INTEGER, level INTEGER, ticks INTEGER, taps TEXT, at INTEGER, PRIMARY KEY (player, level))`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS lv_best_level ON lv_best (level, ticks)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS lv_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, player INTEGER, ticks INTEGER, splits TEXT, tries INTEGER, at INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS lv_open (player INTEGER PRIMARY KEY, at INTEGER)`);
    // 利用状況（2026-12-19〜）: 最初に来た場と、一覧を開いた回
    if (!this.sql.exec('PRAGMA table_info(players)').toArray().some((c) => c.name === 'src')) this.sql.exec('ALTER TABLE players ADD COLUMN src TEXT');
    // 数え始める前からいた人（作り手の試しなど）は、あとで来ても direct に混ぜない
    if (!this.meta('srcMarked', false)) { this.sql.exec("UPDATE players SET src = 'before-tracking' WHERE src IS NULL"); this.setMeta('srcMarked', true); }
    this.sql.exec(`CREATE TABLE IF NOT EXISTS visits (id INTEGER PRIMARY KEY AUTOINCREMENT, player INTEGER, src TEXT, at INTEGER)`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS visits_player ON visits (player, at)');
  }

  meta(k, d) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : d; }
  setMeta(k, v) { this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)); }
  one(q, ...a) { return this.sql.exec(q, ...a).toArray()[0] || {}; }

  player(id, now) {
    let p = this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0];
    if (!p) {
      const num = this.meta('nextPlayer', 1);
      this.setMeta('nextPlayer', num + 1);
      this.sql.exec('INSERT INTO players (id, num, mode, created_at, last_at) VALUES (?, ?, ?, ?, ?)', id, num, 'off', now, now);
      p = { id, num, mode: 'off', created_at: now, last_at: now };
    }
    return p;
  }
  /** 自分がクリアしたいちばん先のレベル（0 = まだ） */
  top(num) { return this.one('SELECT COALESCE(MAX(level), 0) n FROM lv_best WHERE player = ?', num).n; }
  /** 開いているレベルの先頭（前の決まりでクリアしたレベルも開いたままにする） */
  opened(num) {
    let n = this.top(num);
    for (const t of this.meta('archives', [])) n = Math.max(n, this.one(`SELECT COALESCE(MAX(level), 0) n FROM ${t} WHERE player = ?`, num).n);
    return n;
  }
  /** レベル n の人の最速 */
  record(n) {
    const r = this.one('SELECT player, ticks FROM lv_best WHERE level = ? ORDER BY ticks, at LIMIT 1', n);
    return r.ticks ? { ticks: r.ticks, by: name(r.player) } : null;
  }
  runRecord() {
    const r = this.one('SELECT player, ticks FROM lv_runs ORDER BY ticks, at LIMIT 1');
    return r.ticks ? { ticks: r.ticks, by: name(r.player) } : null;
  }
  myRun(num) {
    const r = this.one('SELECT ticks, splits FROM lv_runs WHERE player = ? ORDER BY ticks, at LIMIT 1', num);
    return r.ticks ? { ticks: r.ticks, splits: JSON.parse(r.splits) } : null;
  }
  /** 速ければ自分の最速を書きかえる。前の最速を返す */
  keepBest(num, n, ticks, taps, now) {
    const prev = this.one('SELECT ticks FROM lv_best WHERE player = ? AND level = ?', num, n).ticks || null;
    if (prev == null || ticks < prev) {
      this.sql.exec(`INSERT INTO lv_best (player, level, ticks, taps, at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(player, level) DO UPDATE SET ticks = excluded.ticks, taps = excluded.taps, at = excluded.at`, num, n, ticks, JSON.stringify(taps), now);
    }
    return prev;
  }

  async fetch(request) {
    const url = new URL(request.url), now = Date.now();
    if (request.method === 'GET' && url.pathname === '/list') {
      const id = url.searchParams.get('player') || '';
      if (!ID.test(id)) return json({ error: 'bad player' }, 400);
      const p = this.player(id, now);
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      const src = (url.searchParams.get('src') || '').toLowerCase();
      this.visit(p, SRC.test(src) ? src : 'direct', now);
      const myTop = this.opened(p.num);
      const show = Math.min(N, Math.max(myTop + 3, 5));
      const recs = new Map(this.sql.exec(`SELECT b.level, b.player, b.ticks FROM lv_best b
        WHERE b.level <= ? AND b.ticks = (SELECT MIN(ticks) FROM lv_best c WHERE c.level = b.level) GROUP BY b.level`, show).toArray()
        .map((r) => [r.level, { ticks: r.ticks, by: name(r.player) }]));
      const mine = new Map(this.sql.exec('SELECT level, ticks FROM lv_best WHERE player = ?', p.num).toArray().map((r) => [r.level, r.ticks]));
      const levels = LEVELS.levels.slice(0, show).map((l) => ({ n: l.n, floors: l.floors, ai: l.ai.ticks, best: recs.get(l.n) || null, mine: mine.get(l.n) ?? null, open: l.n <= myTop + 1 }));
      const hTop = this.one('SELECT level, player FROM lv_best ORDER BY level DESC, at LIMIT 1');
      const furthest = hTop.level ? { level: hTop.level, by: name(hTop.player) } : null;
      const tot = this.one('SELECT COUNT(*) n, COALESCE(SUM(cleared), 0) c FROM lv_attempts');
      return json({
        me: { name: name(p.num), top: myTop },
        ai: { levels: N }, furthest,
        levels, run: { levels: RUN_LEVELS, ai: AI_RUN, best: this.runRecord(), mine: this.myRun(p.num) },
        totals: { attempts: tot.n, clears: tot.c },
      });
    }
    if (request.method === 'POST' && url.pathname === '/attempt') {
      let b; try { b = await request.json(); } catch (e) { return json({ error: 'bad body' }, 400); }
      if (!b || !ID.test(b.player || '') || !validTaps(b.taps)) return json({ error: 'bad body' }, 400);
      const st = stOf(b.level);
      if (!st) return json({ error: 'no level' }, 404);
      const p = this.player(b.player, now);
      if (b.level > this.opened(p.num) + 1) return json({ error: 'locked' }, 403);
      const res = simulate(st, b.taps);
      // 前の記録（または一覧を開いたとき）から、そのプレイにかかる時間も経っていないクリアは受けない
      if (res.cleared && now - (p.last_at || 0) < res.ticks * (1000 / 60) * 0.7) return json({ error: 'too fast' }, 429);
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      this.sql.exec('INSERT INTO lv_attempts (player, level, mode, cleared, floor, reason, ticks, at) VALUES (?,?,?,?,?,?,?,?)',
        p.num, b.level, 'level', res.cleared ? 1 : 0, res.floor, res.reason, res.ticks, now);
      const before = this.record(b.level);
      const prev = res.cleared ? this.keepBest(p.num, b.level, res.ticks, b.taps, now) : this.one('SELECT ticks FROM lv_best WHERE player = ? AND level = ?', p.num, b.level).ticks || null;
      return json({
        result: res, prev, best: this.record(b.level), ai: LEVELS.levels[b.level - 1].ai.ticks,
        record: res.cleared && (!before || res.ticks < before.ticks), name: name(p.num), next: b.level < N && res.cleared ? b.level + 1 : null,
      });
    }
    if (request.method === 'POST' && url.pathname === '/start') {
      let b; try { b = await request.json(); } catch (e) { return json({ error: 'bad body' }, 400); }
      if (!b || !ID.test(b.player || '')) return json({ error: 'bad body' }, 400);
      const p = this.player(b.player, now);
      this.sql.exec('INSERT INTO lv_open (player, at) VALUES (?, ?) ON CONFLICT(player) DO UPDATE SET at = excluded.at', p.num, now);
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      return json({ ok: true });
    }
    if (request.method === 'POST' && url.pathname === '/run') {
      let b; try { b = await request.json(); } catch (e) { return json({ error: 'bad body' }, 400); }
      if (!b || !ID.test(b.player || '') || !Array.isArray(b.attempts) || b.attempts.length > 600) return json({ error: 'bad body' }, 400);
      const p = this.player(b.player, now);
      const open = this.one('SELECT at FROM lv_open WHERE player = ?', p.num).at;
      if (!open) return json({ error: 'no run' }, 409);
      const r = runTime(stOf, b.attempts);
      if (!r) return json({ error: 'bad run' }, 400);
      // 始めてから、申告したタイムの 9 割も経っていない通しは受けない
      if (now - open < r.total * (1000 / 60) * 0.9) return json({ error: 'too fast' }, 429);
      this.sql.exec('DELETE FROM lv_open WHERE player = ?', p.num);
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      const before = this.runRecord(), prev = this.myRun(p.num);
      this.sql.exec('INSERT INTO lv_runs (player, ticks, splits, tries, at) VALUES (?,?,?,?,?)', p.num, r.total, JSON.stringify(r.splits), b.attempts.length, now);
      // 通しの中でクリアした回は、そのレベルの記録にもなる
      for (const a of b.attempts) {
        const res = simulate(stOf(a.n), a.taps);
        this.sql.exec('INSERT INTO lv_attempts (player, level, mode, cleared, floor, reason, ticks, at) VALUES (?,?,?,?,?,?,?,?)',
          p.num, a.n, 'run', res.cleared ? 1 : 0, res.floor, res.reason, res.ticks, now);
        if (res.cleared) this.keepBest(p.num, a.n, res.ticks, a.taps, now);
      }
      return json({ total: r.total, splits: r.splits, prev: prev && prev.ticks, best: this.runRecord(), ai: AI_RUN,
        record: !before || r.total < before.ticks, name: name(p.num) });
    }
    if (request.method === 'GET' && url.pathname === '/ghost') {
      const id = url.searchParams.get('player') || '', n = Number(url.searchParams.get('level'));
      if (!ID.test(id) || !stOf(n)) return json({ error: 'bad query' }, 400);
      const p = this.sql.exec('SELECT num FROM players WHERE id = ?', id).toArray()[0];
      const r = p && this.one('SELECT ticks, taps FROM lv_best WHERE player = ? AND level = ?', p.num, n);
      return json({ mine: r && r.taps ? { ticks: r.ticks, taps: JSON.parse(r.taps) } : null });
    }
    if (request.method === 'GET' && url.pathname === '/stats') return json(this.stats());
    return json({ error: 'not found' }, 404);
  }

  /** 開いた回を残す。前の回から 30 分たっていなければ同じ回。最初の場は人ごとに1つ */
  visit(p, src, now) {
    if (p.src == null) this.sql.exec('UPDATE players SET src = ? WHERE id = ?', src, p.id);
    const last = this.one('SELECT at FROM visits WHERE player = ? ORDER BY at DESC LIMIT 1', p.num).at;
    if (!last || now - last >= VISIT_GAP) this.sql.exec('INSERT INTO visits (player, src, at) VALUES (?, ?, ?)', p.num, src, now);
  }

  /** 試験の数字。「もう1回」= 結果のあと 10 分以内に同じ人が次の挑戦をしたか */
  stats() {
    const tot = this.one('SELECT COUNT(*) n, COALESCE(SUM(cleared), 0) c FROM lv_attempts');
    const again = this.one(`SELECT COUNT(*) n, SUM(CASE WHEN EXISTS (SELECT 1 FROM lv_attempts b WHERE b.player = a.player AND b.id > a.id AND b.at - a.at < 600000) THEN 1 ELSE 0 END) again
      FROM lv_attempts a WHERE a.mode = 'level'`);
    const players = this.one('SELECT COUNT(DISTINCT player) n FROM lv_attempts').n;
    const days = this.sql.exec(`SELECT player, COUNT(DISTINCT CAST(at / 86400000 AS INTEGER)) d FROM lv_attempts GROUP BY player ORDER BY d DESC LIMIT 10`).toArray()
      .map((r) => ({ player: name(r.player), days: r.d }));
    const top = this.one('SELECT MAX(level) n FROM lv_best').n || 0;
    const runs = this.one('SELECT COUNT(*) n, COUNT(DISTINCT player) p, MIN(ticks) best FROM lv_runs');
    // 自己ベストが縮んだか: 人×レベルごとに、最初のクリアのタイムと今の最速の比（2回以上クリアした組だけ）
    const pairs = this.sql.exec(`SELECT a.player, a.level, MIN(a.ticks) best, COUNT(*) n,
        (SELECT b.ticks FROM lv_attempts b WHERE b.player = a.player AND b.level = a.level AND b.cleared = 1 ORDER BY b.id LIMIT 1) first
      FROM lv_attempts a WHERE a.cleared = 1 GROUP BY a.player, a.level HAVING n >= 2`).toArray();
    const ratios = pairs.map((r) => r.best / r.first).sort((x, y) => x - y);
    // 利用状況: 場ごとに、来た人、遊んだ人、何日来たか（一覧を開いた日と挑戦した日。UTC の日）
    const DAY = 86400000;
    const dayRows = this.sql.exec(`SELECT player, COUNT(DISTINCT d) n FROM (SELECT player, CAST(at / ${DAY} AS INTEGER) d FROM visits
      UNION SELECT player, CAST(at / ${DAY} AS INTEGER) d FROM lv_attempts) GROUP BY player`).toArray();
    const daysOf = new Map(dayRows.map((r) => [r.player, r.n]));
    const played = new Set(this.sql.exec('SELECT DISTINCT player FROM lv_attempts').toArray().map((r) => r.player));
    const topOf = new Map(this.sql.exec('SELECT player, MAX(level) n FROM lv_best GROUP BY player').toArray().map((r) => [r.player, r.n]));
    const bySource = {};
    for (const p of this.sql.exec('SELECT num, src FROM players').toArray()) {
      const s = p.src && /^google\./.test(p.src) ? 'google' : p.src;
      const k = s == null ? 'before-tracking' : KNOWN_SRC.test(s) ? s : 'other';
      const b = bySource[k] || (bySource[k] = { visitors: 0, played: 0, days: { 1: 0, 2: 0, '3-6': 0, '7+': 0 } });
      b.visitors++;
      if (played.has(p.num)) b.played++;
      const d = daysOf.get(p.num) || 1;
      b.days[d >= 7 ? '7+' : d >= 3 ? '3-6' : d]++;
    }
    // どこで止まったか: 遊んだ人ごとの、クリアしたいちばん先のレベル（0 = 1つもクリアしていない）
    const stopAt = {};
    for (const n of played) { const t = topOf.get(n) || 0; stopAt[t] = (stopAt[t] || 0) + 1; }
    // レベルごと: 挑戦、クリア、遊んだ人、最速と bot の比（1 より大きいほど bot より遅い）
    const perLevel = this.sql.exec(`SELECT level, COUNT(*) attempts, SUM(cleared) clears, COUNT(DISTINCT player) players FROM lv_attempts GROUP BY level ORDER BY level`).toArray()
      .map((r) => { const rec = this.record(r.level), ai = LEVELS.levels[r.level - 1].ai.ticks;
        return { level: r.level, attempts: r.attempts, clears: r.clears, players: r.players, record: rec ? rec.ticks : null, bot: ai, recordOverBot: rec ? rec.ticks / ai : null }; });
    return {
      ai: { levels: N, run: AI_RUN }, furthestTop: top,
      attempts: tot.n, clearRate: tot.n ? tot.c / tot.n : null, players,
      againRate: again.n ? again.again / again.n : null,
      runs: { count: runs.n, players: runs.p, best: runs.best || null }, mostDays: days,
      personalBest: { pairs: ratios.length, medianBestOverFirst: ratios.length ? ratios[Math.floor(ratios.length / 2)] : null },
      bySource, stopAt, perLevel,
    };
  }
}
