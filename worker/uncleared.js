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
 *   GET  /api/uncleared/week?player=<id>             今の週のレベル（全員に同じ時刻に開く、難しいレベル。games/uncleared/weekly.json）。
 *                                                    挑んだ人数、初クリアと最速（順位表ごと）、自分の最速。ボットのタイムは「遊んだ」の初クリアが出るまで出さない
 *   POST /api/uncleared/week/attempt { player, id, taps, board }  board: 'play'（ゲームの画面で遊んだ）か 'input'（入力を送った）
 *   GET  /api/uncleared/week/replay?id=<id>&what=<first-play|first-input|bot|mine>&player=<id>  再生用の入力
 *     2つの順位表は、記録がどこから来たかの申告で分けているだけ。「遊んだ」が人の手だとは示せない（CANON B10、論理13）
 *   塔（CANON 論理14。games/uncleared/tower.json）: 全員で1本の塔を10階ずつの区切りで登る。各階に最初に届いた人の名前が付き、
 *   落ちた所が墨の跡として残る。機械は暦の時間で下から登り、追いついた階の名前は出さなくなる。
 *   GET  /api/uncleared/tower?player=<id>                塔の様子（機械の高さ、いちばん上、自分の区切り、区切りごとの名前とタイム）
 *   POST /api/uncleared/tower/attempt { player, c, taps } 区切り c の挑戦1回
 *   GET  /api/uncleared/tower/marks?c=<区切り>            区切りの落ちた跡（新しい順に最大 200）
 *   GET  /api/uncleared/tower/ghost?player=<id>&c=<区切り> 自分の最速の手順
 *
 *   ほかのサイト（CrazyGames、itch.io、Newgrounds）に置いたゲームからの読み書きは、OFFSITE のホストだけ受ける（CORS）
 *
 *   前の版（ステージが子を生む案）の表 stages / attempts は消さずに残している（もう読まない）。
 *   動きの決まり（RULES）を変えたときは、前の決まりの記録の表を名前を変えて残し（lv_best_r1 など）、記録を数え直す。
 *   前の決まりのタイムとは比べられないため。開いたレベル（どこまで遊べるか）だけは前の記録からも引き継ぐ。
 */
import { DurableObject } from 'cloudflare:workers';
import { level, simulate, validTaps, runTime, trace, tracePos, RUN_LEVELS } from '../games/uncleared/sim.js';
import LEVELS from '../games/uncleared/levels.json';
import WEEKLY from '../games/uncleared/weekly.json';
import TOWER from '../games/uncleared/tower.json';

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
// 週のレベル。今の週 = 開く時刻を過ぎたうちで、いちばん新しい週
const WEEK_LV = new Map(WEEKLY.weeks.flatMap((w) => w.levels.map((l) => [l.id, { ...l, week: w.week, opens: Date.parse(w.opens) }])));
const wkSt = new Map();
function wkOf(id) {
  const l = typeof id === 'string' ? WEEK_LV.get(id) : null;
  if (!l) return null;
  if (!wkSt.has(id)) wkSt.set(id, level(l.n, l.v, { floors: l.floors, ramp: l.ramp }));
  return { l, st: wkSt.get(id) };
}
const thisWeek = (now) => WEEKLY.weeks.filter((w) => Date.parse(w.opens) <= now).pop() || null;
const BOARDS = ['play', 'input'];
// 塔
const TW_FLOORS = TOWER.floors, TW_START = Date.parse(TOWER.start), TW_PER = TOWER.hoursPerFloor * 3600 * 1000;
const twSt = new Map();
function twOf(c) {
  const sec = Number.isInteger(c) ? TOWER.sections[c] : null;
  if (!sec) return null;
  if (!twSt.has(c)) twSt.set(c, level(sec.n, sec.v, { floors: sec.floors, ramp: sec.ramp }));
  return { sec, st: twSt.get(c) };
}
/** 機械がいる階（この階まで、名前を出さない）。暦の時間で登る。塔の上より先には行かない */
const machineFloor = (now) => Math.max(0, Math.min(TOWER.sections.length * TW_FLOORS, Math.floor((now - TW_START) / TW_PER)));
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
    // 週のレベル（2026-12-20〜）。board = 'play' | 'input'
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wk_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, player INTEGER, level TEXT, board TEXT,
      cleared INTEGER, floor INTEGER, reason TEXT, ticks INTEGER, at INTEGER)`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS wk_attempts_level ON wk_attempts (level, board)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wk_best (player INTEGER, level TEXT, board TEXT, ticks INTEGER, taps TEXT, at INTEGER, PRIMARY KEY (player, level, board))`);
    // いちばん上に立った階（2026-12-20 に足した。それより前の挑戦は floor で代える）
    if (!this.sql.exec('PRAGMA table_info(wk_attempts)').toArray().some((c) => c.name === 'top')) this.sql.exec('ALTER TABLE wk_attempts ADD COLUMN top INTEGER');
    // 塔（2026-12-20〜）。floor は塔全体の階（区切り c の i 階 = c*10+i）
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tw_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, player INTEGER, c INTEGER, cleared INTEGER,
      top INTEGER, reason TEXT, ticks INTEGER, mx REAL, my REAL, at INTEGER)`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS tw_attempts_c ON tw_attempts (c, id)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tw_first (floor INTEGER PRIMARY KEY, player INTEGER, at INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tw_best (player INTEGER, c INTEGER, ticks INTEGER, taps TEXT, at INTEGER, PRIMARY KEY (player, c))`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wk_first (level TEXT, board TEXT, player INTEGER, ticks INTEGER, taps TEXT, at INTEGER, PRIMARY KEY (level, board))`);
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
    if (url.pathname.startsWith('/week')) return this.week(request, url, now);
    if (url.pathname.startsWith('/tower')) return this.tower(request, url, now);
    return json({ error: 'not found' }, 404);
  }

  /** 週のレベルの記録（レベル id ごと）。me は人の番号（なければ自分の記録は付けない） */
  wkInfo(l, me) {
    const first = {}, best = {}, mine = {};
    for (const b of BOARDS) {
      const f = this.one('SELECT player, ticks, at FROM wk_first WHERE level = ? AND board = ?', l.id, b);
      first[b] = f.ticks ? { by: name(f.player), ticks: f.ticks, at: f.at } : null;
      const r = this.one('SELECT player, ticks FROM wk_best WHERE level = ? AND board = ? ORDER BY ticks, at LIMIT 1', l.id, b);
      best[b] = r.ticks ? { by: name(r.player), ticks: r.ticks } : null;
      if (me != null) mine[b] = this.one('SELECT ticks FROM wk_best WHERE player = ? AND level = ? AND board = ?', me, l.id, b).ticks ?? null;
    }
    const t = this.one(`SELECT COUNT(*) n, COUNT(DISTINCT player) p, COALESCE(SUM(cleared), 0) c FROM wk_attempts WHERE level = ? AND board = 'play'`, l.id);
    // 届いた階（「遊んだ」の順位表）。いちばん上に先に届いた人と、自分のいちばん上。初クリアの前に、どこまで来ているかを見せる。
    // 数え方はゲームの画面の「Floor x / N」と同じ（目指していた階 = 立っていた階 + 1。スタートで落ちたら 1）
    const shown = (f) => (f == null ? null : Math.min(f + 1, l.floors));
    // いちばん上に立った階（top）で数える。挑戦の終わりの階（floor）は、下に落ちたあとのことがあるので使わない
    const hi = this.one(`SELECT player, COALESCE(top, floor) f FROM wk_attempts WHERE level = ? AND board = 'play' ORDER BY COALESCE(top, floor) DESC, at LIMIT 1`, l.id);
    const reach = { top: hi.f != null ? { floor: shown(hi.f), by: name(hi.player) } : null,
      mine: me != null ? shown(this.one(`SELECT MAX(COALESCE(top, floor)) f FROM wk_attempts WHERE level = ? AND board = 'play' AND player = ?`, l.id, me).f) : null };
    // ボットのタイムは「遊んだ」の初クリアが出てから
    return { id: l.id, floors: l.floors, tries: t.n, players: t.p, clears: t.c, first, best, mine, reach, bot: first.play ? { ticks: l.bot.ticks } : null };
  }

  async week(request, url, now) {
    if (request.method === 'GET' && url.pathname === '/week') {
      const id = url.searchParams.get('player') || '';
      if (!ID.test(id)) return json({ error: 'bad player' }, 400);
      const p = this.player(id, now);
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      const w = thisWeek(now);
      const next = WEEKLY.weeks.find((x) => Date.parse(x.opens) > now);
      return json({ week: w ? { week: w.week, opens: w.opens, levels: w.levels.map((l) => this.wkInfo(WEEK_LV.get(l.id), p.num)) } : null,
        next: next ? { week: next.week, opens: next.opens } : null, me: { name: name(p.num) } });
    }
    if (request.method === 'POST' && url.pathname === '/week/attempt') {
      let b; try { b = await request.json(); } catch (e) { return json({ error: 'bad body' }, 400); }
      if (!b || !ID.test(b.player || '') || !validTaps(b.taps) || !BOARDS.includes(b.board)) return json({ error: 'bad body' }, 400);
      const w = wkOf(b.id);
      if (!w) return json({ error: 'no level' }, 404);
      if (w.l.opens > now) return json({ error: 'not open' }, 403);
      const p = this.player(b.player, now);
      const res = simulate(w.st, b.taps);
      // 「遊んだ」は、前の記録（または一覧を開いたとき）から、そのプレイにかかる時間も経っていない挑戦は受けない
      // （クリアでなくても、届いた階の順位に載るので）
      if (b.board === 'play' && now - (p.last_at || 0) < res.ticks * (1000 / 60) * 0.7) return json({ error: 'too fast' }, 429);
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      this.sql.exec('INSERT INTO wk_attempts (player, level, board, cleared, floor, top, reason, ticks, at) VALUES (?,?,?,?,?,?,?,?,?)',
        p.num, w.l.id, b.board, res.cleared ? 1 : 0, res.floor, res.top, res.reason, res.ticks, now);
      let firstClear = false, prev = null, record = false;
      if (res.cleared) {
        const before = this.one('SELECT ticks FROM wk_best WHERE level = ? AND board = ? ORDER BY ticks LIMIT 1', w.l.id, b.board).ticks || null;
        record = before == null || res.ticks < before;
        prev = this.one('SELECT ticks FROM wk_best WHERE player = ? AND level = ? AND board = ?', p.num, w.l.id, b.board).ticks || null;
        if (prev == null || res.ticks < prev) this.sql.exec(`INSERT INTO wk_best (player, level, board, ticks, taps, at) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(player, level, board) DO UPDATE SET ticks = excluded.ticks, taps = excluded.taps, at = excluded.at`, p.num, w.l.id, b.board, res.ticks, JSON.stringify(b.taps), now);
        if (!this.one('SELECT 1 x FROM wk_first WHERE level = ? AND board = ?', w.l.id, b.board).x) {
          this.sql.exec('INSERT INTO wk_first (level, board, player, ticks, taps, at) VALUES (?, ?, ?, ?, ?, ?)', w.l.id, b.board, p.num, res.ticks, JSON.stringify(b.taps), now);
          firstClear = true;
        }
      } else prev = this.one('SELECT ticks FROM wk_best WHERE player = ? AND level = ? AND board = ?', p.num, w.l.id, b.board).ticks || null;
      return json({ result: res, board: b.board, firstClear, record, prev, name: name(p.num), level: this.wkInfo(w.l, p.num) });
    }
    if (request.method === 'GET' && url.pathname === '/week/replay') {
      const w = wkOf(url.searchParams.get('id')), what = url.searchParams.get('what') || '';
      if (!w) return json({ error: 'no level' }, 404);
      if (w.l.opens > now) return json({ error: 'not open' }, 403);
      const playFirst = this.one(`SELECT 1 x FROM wk_first WHERE level = ? AND board = 'play'`, w.l.id).x;
      if (what === 'bot') return json(playFirst ? { ticks: w.l.bot.ticks, taps: w.l.bot.taps } : { sealed: true });
      if (what === 'first-play' || what === 'first-input') {
        const f = this.one('SELECT player, ticks, taps FROM wk_first WHERE level = ? AND board = ?', w.l.id, what.slice(6));
        return json(f.ticks ? { by: name(f.player), ticks: f.ticks, taps: JSON.parse(f.taps) } : { none: true });
      }
      if (what === 'mine') {
        const id = url.searchParams.get('player') || '';
        if (!ID.test(id)) return json({ error: 'bad player' }, 400);
        const p = this.sql.exec('SELECT num FROM players WHERE id = ?', id).toArray()[0];
        const r = p && this.one(`SELECT ticks, taps FROM wk_best WHERE player = ? AND level = ? AND board = 'play'`, p.num, w.l.id);
        return json(r && r.taps ? { ticks: r.ticks, taps: JSON.parse(r.taps) } : { none: true });
      }
      return json({ error: 'bad query' }, 400);
    }
    return json({ error: 'not found' }, 404);
  }

  /** 塔で、その人がクリアした区切りの次（そこから登る）と、届いたいちばん上の階 */
  twMe(num) {
    const cl = this.one('SELECT MAX(c) c FROM tw_attempts WHERE player = ? AND cleared = 1', num).c;
    const top = this.one('SELECT MAX(c * ? + top) f FROM tw_attempts WHERE player = ?', TW_FLOORS, num).f;
    return { next: Math.min(TOWER.sections.length - 1, cl == null ? 0 : cl + 1), top: top ?? 0 };
  }
  /** 塔の様子。区切りは、0 から「いちばん上の区切り・自分の区切り・機械の区切り」の先 1 つまで */
  twState(num, now) {
    const machine = machineFloor(now);
    // いちばん上も、機械が来ていない階だけ（機械が来た階の名前は出さない）
    const hi = this.one('SELECT floor, player FROM tw_first WHERE floor > ? ORDER BY floor DESC LIMIT 1', machine);
    const me = num != null ? this.twMe(num) : null;
    const upTo = Math.min(TOWER.sections.length - 1, Math.max(Math.floor((hi.floor || 0) / TW_FLOORS), me ? me.next : 0, Math.floor(machine / TW_FLOORS)) + 1);
    // 名前: 機械より上の階だけ。区切りごとに、人と階の範囲にまとめる
    const names = this.sql.exec('SELECT floor, player FROM tw_first WHERE floor > ? AND floor <= ? ORDER BY floor', machine, (upTo + 1) * TW_FLOORS).toArray();
    const sections = [];
    for (let c = 0; c <= upTo; c++) {
      const lo = c * TW_FLOORS + 1, hiF = (c + 1) * TW_FLOORS;
      const runs = [];
      for (const r of names) {
        if (r.floor < lo || r.floor > hiF) continue;
        const last = runs[runs.length - 1];
        if (last && last.by === name(r.player) && last.to === r.floor - 1) last.to = r.floor; else runs.push({ from: r.floor, to: r.floor, by: name(r.player) });
      }
      const b = this.one('SELECT player, ticks FROM tw_best WHERE c = ? ORDER BY ticks, at LIMIT 1', c);
      const t = this.one('SELECT COUNT(*) n, COUNT(DISTINCT player) p FROM tw_attempts WHERE c = ?', c);
      sections.push({ c, from: lo, to: hiF, held: machine >= hiF ? 'all' : machine >= lo ? 'part' : null, names: runs,
        best: b.ticks ? { ticks: b.ticks, by: name(b.player) } : null,
        mine: num != null ? this.one('SELECT ticks FROM tw_best WHERE player = ? AND c = ?', num, c).ticks ?? null : null, tries: t.n, players: t.p });
    }
    return { start: TOWER.start, hoursPerFloor: TOWER.hoursPerFloor, machine, nextMachineAt: TW_START + (machine + 1) * TW_PER,
      top: hi.floor ? { floor: hi.floor, by: name(hi.player) } : null, me, sections, floors: TOWER.sections.length * TW_FLOORS };
  }

  async tower(request, url, now) {
    if (request.method === 'GET' && url.pathname === '/tower') {
      const id = url.searchParams.get('player') || '';
      if (!ID.test(id)) return json({ error: 'bad player' }, 400);
      const p = this.player(id, now);
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      return json({ ...this.twState(p.num, now), name: name(p.num) });
    }
    if (request.method === 'POST' && url.pathname === '/tower/attempt') {
      let b; try { b = await request.json(); } catch (e) { return json({ error: 'bad body' }, 400); }
      if (!b || !ID.test(b.player || '') || !validTaps(b.taps)) return json({ error: 'bad body' }, 400);
      const w = twOf(b.c);
      if (!w) return json({ error: 'no section' }, 404);
      const p = this.player(b.player, now);
      // 登れるのは、クリアした区切りの次まで（飛ばして上には行けない）
      if (b.c > this.twMe(p.num).next) return json({ error: 'locked' }, 403);
      const res = simulate(w.st, b.taps);
      // そのプレイにかかる時間も経っていない挑戦は受けない（名前が付くので、クリアでなくても）
      if (now - (p.last_at || 0) < res.ticks * (1000 / 60) * 0.7) return json({ error: 'too fast' }, 429);
      this.sql.exec('UPDATE players SET last_at = ? WHERE id = ?', now, p.id);
      // 落ちた跡: 丸ノコと時間切れは終わった所、地面に落ちたときは最後に跳んだ所の少し上
      let mx = null, my = null;
      if (!res.cleared && res.reason !== 'quit') {
        const segs = trace(w.st, b.taps), last = segs.filter((g) => g.k === 'air').pop();
        if (res.reason === 'ground' && last) { mx = last.x0; my = last.y0 + 0.5; }
        else { const q = tracePos(w.st, segs, res.ticks); if (q) { mx = q.x; my = q.y; } }
      }
      this.sql.exec('INSERT INTO tw_attempts (player, c, cleared, top, reason, ticks, mx, my, at) VALUES (?,?,?,?,?,?,?,?,?)',
        p.num, b.c, res.cleared ? 1 : 0, res.top, res.reason, res.ticks, mx, my, now);
      // 名前: この挑戦で立った階のうち、まだ名前のない階（機械より上だけ）
      const machine = machineFloor(now), base = b.c * TW_FLOORS;
      const named = [];
      for (let i = 1; i <= res.top; i++) {
        const f = base + i;
        if (f <= machine) continue;
        if (!this.one('SELECT 1 x FROM tw_first WHERE floor = ?', f).x) { this.sql.exec('INSERT INTO tw_first (floor, player, at) VALUES (?, ?, ?)', f, p.num, now); named.push(f); }
      }
      let prev = null, record = false;
      if (res.cleared) {
        const before = this.one('SELECT ticks FROM tw_best WHERE c = ? ORDER BY ticks LIMIT 1', b.c).ticks || null;
        record = before == null || res.ticks < before;
        prev = this.one('SELECT ticks FROM tw_best WHERE player = ? AND c = ?', p.num, b.c).ticks || null;
        if (prev == null || res.ticks < prev) this.sql.exec(`INSERT INTO tw_best (player, c, ticks, taps, at) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(player, c) DO UPDATE SET ticks = excluded.ticks, taps = excluded.taps, at = excluded.at`, p.num, b.c, res.ticks, JSON.stringify(b.taps), now);
      } else prev = this.one('SELECT ticks FROM tw_best WHERE player = ? AND c = ?', p.num, b.c).ticks || null;
      return json({ result: res, c: b.c, named, prev, record, name: name(p.num), tower: this.twState(p.num, now) });
    }
    if (request.method === 'GET' && url.pathname === '/tower/marks') {
      const c = Number(url.searchParams.get('c'));
      if (!twOf(c)) return json({ error: 'no section' }, 404);
      const marks = this.sql.exec('SELECT mx, my FROM tw_attempts WHERE c = ? AND mx IS NOT NULL ORDER BY id DESC LIMIT 200', c).toArray().map((r) => [Math.round(r.mx), Math.round(r.my * 100) / 100]);
      return json({ marks });
    }
    if (request.method === 'GET' && url.pathname === '/tower/ghost') {
      const id = url.searchParams.get('player') || '', c = Number(url.searchParams.get('c'));
      if (!ID.test(id) || !twOf(c)) return json({ error: 'bad query' }, 400);
      const p = this.sql.exec('SELECT num FROM players WHERE id = ?', id).toArray()[0];
      const r = p && this.one('SELECT ticks, taps FROM tw_best WHERE player = ? AND c = ?', p.num, c);
      return json({ mine: r && r.taps ? { ticks: r.ticks, taps: JSON.parse(r.taps) } : null });
    }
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
