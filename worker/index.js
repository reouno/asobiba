/*
 * ポータルの Worker。静的アセットはそのまま返し、/api/swarm だけをここで受ける。
 *
 * /api/uncleared … 試作「Uncleared」のステージと記録（worker/uncleared.js）。
 * /api/swarm … 「The Last Fly: Swarm」の対戦ルーム（WebSocket）。
 *   ハエたたき1人 vs ハエ5匹。空いた席は人間らしいボット（CPU）が埋め、
 *   人が入るとボットの席をそのまま引き継ぐ（待ち時間なしで遊べる）。
 *   ルームは Durable Object（SQLite 版。Workers Free でも使える）。人がいる間だけ動き、
 *   誰もいなくなったら止まる（無料枠を食いつぶさない）。
 */
import { DurableObject } from 'cloudflare:workers';
import { handleUncleared } from './uncleared.js';
export { StageLab } from './uncleared.js';

const ROOMS = 8; // ルームの上限。全部埋まったら「満席」を返す

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/uncleared/')) return handleUncleared(request, env, url);
    if (url.pathname === '/api/swarm') {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      // 他サイトからルームを使わせない（Origin がある場合は同じホストだけ）
      const origin = request.headers.get('Origin');
      let ok = !origin;
      try { ok = ok || new URL(origin).host === url.host; } catch (e) { ok = false; }
      if (!ok) return new Response('Forbidden', { status: 403 });
      const role = url.searchParams.get('role') === 'swatter' ? 'swatter' : 'fly';
      for (let i = 1; i <= ROOMS; i++) {
        const stub = env.SWARM.get(env.SWARM.idFromName('kitchen-' + i));
        const res = await stub.fetch('https://room/join?role=' + role, { headers: { Upgrade: 'websocket' } });
        if (res.status === 101) return res;
      }
      return new Response('Every kitchen is full', { status: 503 });
    }
    return env.ASSETS.fetch(request);
  },
};

// ---- 対戦のルール（座標はゲームと同じ縦 360x640 の論理座標） ----
const W = 360, H = 640, TOP = 64;
const FLIES = 5, TICK_MS = 66, ROUND = 40, BREAK = 5;
const HALF = 44; // ハエたたきの当たり判定（網の半分より少し小さく）
const R_FLY = 15; // ハエ同士がぶつかる半径
const SWAT_CD = 0.55, MAX_SHADOWS = 2;
const HUMAN_MAX_SPEED = 520; // 送られてきた位置をこれ以上の速さでは動かさない（ずる防止）
const MOVE_BUDGET = 90; // 一度に動ける量の上限（px）。通信の揺れの分だけ余裕を見る

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clampX = (x) => Math.max(18, Math.min(W - 18, x));
const clampY = (y) => Math.max(TOP + 20, Math.min(H - 18, y));
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);

function underHead(s, x, y, pad) {
  // ハエたたきの向きに合わせて、ハエの位置を網の座標に直して判定する（ゲーム側と同じ）
  const c = Math.cos(-s.ang), sn = Math.sin(-s.ang), dx = x - s.x, dy = y - s.y;
  const lx = dx * c - dy * sn, ly = dx * sn + dy * c;
  return Math.abs(lx) < HALF + pad && Math.abs(ly) < HALF + pad;
}

// ボットの名前（作中のハエとハエたたき。実在の人物にしない）
const FLY_NAMES = ['Larva No. 9', 'Sticky Sam', 'Crumb Thief', 'Old Bluebottle', 'Buzzcut', 'Mr. Drain', 'Gnat Junior', 'Sugar Baron', 'Fruit Bat', 'Lil Maggot', 'Jam Fiend', 'The Smudge'];
const SWATTER_NAMES = ['Grandma Rolled-Up', 'The Night Cook', 'Uncle Flip-Flop', 'Chef Slapdash', 'The Landlord'];

// ボットの一言。短く、ちょっと嫌味（人間らしく、ときどき喋る）
const SAY = {
  near: ['Missed me.', 'Too slow!', 'Close one.', 'Nope.', 'Ha!'],
  sip: ['Mine.', 'Sweet.', 'Sugar!'],
  shove: ['Move!', 'Out of my way.', 'Sorry. Not sorry.', 'Bye.'],
  death: ['One less.', 'RIP.', 'Better you than me.', 'Ouch.'],
  start: ['Bzz.', 'Here we go.', 'Not today.', "Can't touch me."],
  kill: ['Got one.', 'Splat.', 'Next.', 'Hold still.'],
  wipe: ["Kitchen's clean.", 'Too easy.'],
  miss: ['Hold STILL.', 'Lucky.', 'Stop moving!'],
};

export class SwarmRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.timer = null;
    this.sockets = new Map(); // WebSocket → { role, slot, count, windowStart }
    this.round = 0;
    this.initSlots();
    this.resetRound();
  }

  async fetch(request) {
    const role = new URL(request.url).searchParams.get('role') === 'swatter' ? 'swatter' : 'fly';
    const slot = this.claim(role);
    if (slot === null) return new Response('full', { status: 409 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.attach(server, role, slot);
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---- 席 ----
  initSlots() {
    const names = FLY_NAMES.slice().sort(() => Math.random() - 0.5);
    this.flies = [];
    for (let i = 0; i < FLIES; i++) this.flies.push(this.newFly(i, names[i]));
    this.swatter = this.newSwatterBot();
  }
  newFly(i, name) {
    return { i, name, cpu: true, ws: null, x: W / 2, y: H / 2, vx: 0, vy: 0, kx: 0, ky: 0, ang: -Math.PI / 2, alive: true, pts: 0, lastPos: 0, bot: this.newFlyBrain() };
  }
  newFlyBrain() {
    const skill = rnd(0.25, 0.95);
    return {
      skill,
      react: 0.42 - 0.27 * skill + rnd(-0.04, 0.06),
      speed: 190 + 150 * skill,
      persona: pick(['greedy', 'bully', 'coward', 'wander', 'wander']),
      seen: new Map(), // 影ごとの判断（見えた時刻・うっかり）
      wx: rnd(40, W - 40), wy: rnd(TOP + 60, H - 40), wt: 0,
      panic: 0, quiet: rnd(2, 6), phase: rnd(0, 6),
    };
  }
  newSwatterBot() {
    const skill = rnd(0.45, 0.9);
    return { name: pick(SWATTER_NAMES), cpu: true, ws: null, cd: 1, pts: 0, misses: 0, bot: { skill, next: 1.2, quiet: 3 } };
  }
  freeHumanName(role) {
    return (role === 'swatter' ? 'Swatter #' : 'Fly #') + Math.floor(rnd(100, 1000));
  }
  claim(role) {
    if (role === 'swatter') return this.swatter.cpu && !this.swatter.downWs ? 0 : null; // 負けて見開きを見ている人の席は空けておく
    // 生きているボットの席を優先して引き継ぐ（入った瞬間から遊べる）
    let best = null;
    // 負けて見開きを見ている人の預け席（heldFor）は取らない
    for (const f of this.flies) if (f.cpu && !f.heldFor && (best === null || (f.alive && !best.alive))) best = f;
    return best ? best.i : null;
  }
  attach(ws, role, slot) {
    const name = this.freeHumanName(role);
    if (role === 'swatter') Object.assign(this.swatter, { cpu: false, ws, name, cd: 0.5, misses: 0, pts: 0 });
    else {
      const f = this.flies[slot];
      Object.assign(f, { cpu: false, ws, name, kx: 0, ky: 0, px: f.x, py: f.y, lastPos: Date.now(), budget: MOVE_BUDGET, pts: 0 });
      if (!f.alive && this.phase === 'play' && this.timer) this.revive(f);
    }
    this.sockets.set(ws, { role, slot, name, count: 0, windowStart: Date.now() });
    ws.addEventListener('message', (e) => this.onMessage(ws, e.data));
    const bye = () => this.detach(ws);
    ws.addEventListener('close', bye);
    ws.addEventListener('error', bye);

    const idle = !this.timer;
    if (idle) { this.round = 0; this.newRound(); this.start(); }
    const me = role === 'swatter' ? null : this.flies[slot];
    this.send(ws, { t: 'hi', role, slot, x: me ? Math.round(me.x) : 0, y: me ? Math.round(me.y) : 0, name, n: this.round, brk: this.phase === 'break' ? Math.max(0, this.breakT) : 0 });
    this.sendRoster();
  }
  detach(ws) {
    const meta = this.sockets.get(ws);
    if (!meta) return;
    this.sockets.delete(ws);
    const { role } = meta;
    // 抜けた席はボットが引き継ぐ（名前は変えて、人だったとは見せかけない）
    if (role === 'swatter') {
      if (this.swatter.downWs === ws) this.swatter.downWs = null; // 席はもう CPU が持っている
      else { const b = this.newSwatterBot(); Object.assign(this.swatter, { cpu: true, ws: null, name: b.name, bot: b.bot, pts: 0 }); }
    } else {
      const f = this.flies[meta.slot]; f.down = false; f.heldFor = null;
      const used = new Set(this.flies.map((x) => x.name));
      Object.assign(f, { cpu: true, ws: null, name: FLY_NAMES.find((n) => !used.has(n)) || 'Stray Fly', bot: this.newFlyBrain(), kx: 0, ky: 0, pts: 0 });
    }
    if (this.sockets.size === 0) this.stop();
    else this.sendRoster();
  }
  start() { this.last = Date.now(); this.timer = setInterval(() => this.tick(), TICK_MS); }
  stop() {
    clearInterval(this.timer); this.timer = null;
    // 誰もいない部屋は最初の状態に戻す（次に来た人は新しいラウンドから）
    this.initSlots(); this.resetRound();
  }

  // ---- 通信 ----
  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch (e) { /* 閉じかけ */ } }
  broadcast(msg) { const s = JSON.stringify(msg); for (const ws of this.sockets.keys()) { try { ws.send(s); } catch (e) {} } }
  sendRoster() {
    const fl = this.flies.map((f) => ({ n: f.name, c: f.cpu ? 1 : 0 }));
    const sw = { n: this.swatter.name, c: this.swatter.cpu ? 1 : 0 };
    for (const [ws, m] of this.sockets) this.send(ws, { t: 'roster', f: fl, s: sw, you: m.role === 'swatter' ? -1 : m.slot });
  }
  onMessage(ws, data) {
    const m0 = this.sockets.get(ws);
    if (!m0) return;
    // 1秒に60通まで（それ以上は捨てる）
    const now = Date.now();
    if (now - m0.windowStart > 1000) { m0.windowStart = now; m0.count = 0; }
    if (++m0.count > 60 || typeof data !== 'string' || data.length > 200) return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (m.t === 'again') return this.again(ws, m0);
    if (this.phase !== 'play') return;
    if (m.t === 'p' && m0.role === 'fly') {
      const f = this.flies[m0.slot], x = num(m.x), y = num(m.y);
      if (!f || f.cpu || !f.alive || x === null || y === null) return;
      // 動ける量は時間でたまり（上限 MOVE_BUDGET）、動いた分だけ減る。止めてから遠くへ飛ぶ、連打で速くなる、を防ぐ
      const dt = Math.min(1, Math.max(0, (now - f.lastPos) / 1000)); f.lastPos = now;
      const b0 = f.budget ?? MOVE_BUDGET;
      f.budget = Math.max(Math.min(b0, 600), Math.min(MOVE_BUDGET, b0 + HUMAN_MAX_SPEED * dt));
      let dx = clampX(x) - f.x, dy = clampY(y) - f.y;
      const d = Math.hypot(dx, dy);
      if (d > f.budget) { dx *= f.budget / d; dy *= f.budget / d; }
      f.budget -= Math.min(d, f.budget);
      f.x += dx; f.y += dy;
      const a = num(m.a); if (a !== null) f.ang = a;
    } else if (m.t === 'w' && !this.swatter.cpu && this.swatter.ws === ws) {
      const x = num(m.x), y = num(m.y);
      if (x === null || y === null) return;
      this.trySwat(clampX(x), clampY(y), false);
    }
  }

  // 負けた人の「もう一回」（ポータルの Rise again）。待たせない
  again(ws, meta) {
    if (meta.role === 'swatter') {
      const sw = this.swatter;
      if (sw.downWs !== ws) return;
      Object.assign(sw, { cpu: false, ws, downWs: null, name: meta.name, pts: 0, cd: 0.5, misses: 0 });
      this.send(ws, { t: 'hi', role: 'swatter', slot: -1, x: 0, y: 0, name: meta.name, n: this.round, brk: 0, again: 1 });
    } else {
      let f = this.flies[meta.slot];
      if (f.heldFor === ws) {
        // 預けていた席を返してもらう
        f.heldFor = null;
        if (f.alive) {
          Object.assign(f, { cpu: false, ws, name: meta.name, kx: 0, ky: 0, px: f.x, py: f.y, lastPos: Date.now(), budget: MOVE_BUDGET, pts: 0, safe: this.t + 1, down: false });
          this.send(ws, { t: 'hi', role: 'fly', slot: f.i, x: Math.round(f.x), y: Math.round(f.y), name: meta.name, n: this.round, brk: 0, again: 1 });
          this.sendRoster();
          if (this.phase === 'break') this.newRound();
          return;
        }
        // 預けた席の CPU が叩かれていた: 人の席に戻してから、下と同じく生きた席を探す
        Object.assign(f, { cpu: false, ws, name: meta.name });
      } else if (f.alive || f.cpu) return;
      f.down = false;
      if (this.phase === 'play') {
        // 生きている CPU のハエがいれば、その席と入れ替わる（台所のハエの数は変えない）
        const donor = this.flies.find((o) => o.cpu && o.alive && !o.heldFor);
        if (donor) {
          const keep = { name: donor.name, bot: donor.bot };
          Object.assign(donor, { cpu: false, ws, name: meta.name, kx: 0, ky: 0, px: donor.x, py: donor.y, lastPos: Date.now(), budget: MOVE_BUDGET, pts: 0, safe: this.t + 1, down: false });
          Object.assign(f, { cpu: true, ws: null, name: keep.name, bot: keep.bot, pts: 0 });
          meta.slot = donor.i; f = donor;
        } else { this.revive(f); f.pts = 0; }
      }
      this.send(ws, { t: 'hi', role: 'fly', slot: f.i, x: Math.round(f.x), y: Math.round(f.y), name: meta.name, n: this.round, brk: 0, again: 1 });
    }
    this.sendRoster();
    // 休憩中なら次のラウンドをすぐ始める（Rise again のあと待たせない）
    if (this.phase === 'break') this.newRound();
  }
  // 死んでいる席を、影から離れた場所で生き返らせる（1秒は叩かれない）
  revive(f) {
    let x, y, tries = 0;
    do { x = rnd(40, W - 40); y = rnd(TOP + 80, H - 50); tries++; } while (tries < 30 && this.swats.some((s) => !s.hit && Math.hypot(s.x - x, s.y - y) < 120));
    Object.assign(f, { x, y, px: x, py: y, vx: 0, vy: 0, kx: 0, ky: 0, alive: true, safe: this.t + 1 });
  }

  // ---- ラウンド ----
  resetRound() {
    this.phase = 'play'; this.t = 0; this.breakT = 0; this.swats = []; this.sugars = []; this.sugarAcc = 0;
    this.nextSwatId = 1; this.nextSugarId = 1; this.events = []; this.pairCd = new Map(); this.sayCd = 0;
  }
  newRound() {
    this.resetRound(); this.round++;
    // ハエはばらけた位置から（近すぎると最初の1本で2匹まとめて潰れる）
    const spots = [];
    for (const f of this.flies) {
      // 負けて見開きを見ている人の席は、CPU が預かって生きたまま始める（ハエは5匹のまま。Rise again で返す）
      if (!f.cpu && f.down) {
        const used = new Set(this.flies.map((o) => o.name));
        Object.assign(f, { cpu: true, heldFor: f.ws, ws: null, down: false, name: FLY_NAMES.find((n) => !used.has(n)) || 'Stray Fly', bot: this.newFlyBrain() });
      }
      let x, y, tries = 0;
      do { x = rnd(40, W - 40); y = rnd(TOP + 80, H - 50); tries++; } while (tries < 30 && spots.some((s) => Math.hypot(s.x - x, s.y - y) < 80));
      spots.push({ x, y });
      Object.assign(f, { x, y, px: x, py: y, vx: 0, vy: 0, kx: 0, ky: 0, alive: !f.down, pts: 0 });
      if (f.cpu) { f.bot.seen.clear(); f.bot.wx = rnd(40, W - 40); f.bot.wy = rnd(TOP + 60, H - 40); }
    }
    Object.assign(this.swatter, { pts: 0, cd: 1.2, misses: 0 });
    if (this.swatter.cpu) this.swatter.bot.next = 1.2;
    this.broadcast({ t: 'round', n: this.round, len: ROUND, f: this.flies.map((f) => [Math.round(f.x), Math.round(f.y)]) });
    this.sendRoster(); // 預けた席の名前と CPU 表示を、ラウンドの頭で全員に知らせる
    // ボットがひと言（毎回ではない）
    const talker = this.flies.find((f) => f.cpu && Math.random() < 0.3);
    if (talker) this.say(talker.i, pick(SAY.start), true);
  }
  endRound(why) {
    this.phase = 'break'; this.breakT = BREAK;
    if (why === 'wipe') this.swatter.pts += 200;
    for (const f of this.flies) if (f.alive) f.pts += 150;
    if (why === 'wipe' && this.swatter.cpu) this.say(-1, pick(SAY.wipe), true);
    const res = this.flies.map((f) => ({ n: f.name, c: f.cpu ? 1 : 0, r: 'fly', i: f.i, p: Math.floor(f.pts), a: f.alive ? 1 : 0 }));
    res.push({ n: this.swatter.name, c: this.swatter.cpu ? 1 : 0, r: 'swatter', i: -1, p: Math.floor(this.swatter.pts), a: 1 });
    res.sort((a, b) => b.p - a.p);
    this.snapshot(); // 最後のひと言などを先に届ける
    this.broadcast({ t: 'end', why, res, next: BREAK });
    // ハエたたきは全滅させられなかったら負け。見開きを見ている間は CPU が代わりに叩く（CPU と出す）
    if (why === 'time' && !this.swatter.cpu) {
      const b = this.newSwatterBot();
      Object.assign(this.swatter, { cpu: true, downWs: this.swatter.ws, ws: null, name: b.name, bot: b.bot });
      this.sendRoster();
    }
  }

  // ---- 1コマ ----
  tick() {
    const now = Date.now();
    const dt = Math.min(0.12, Math.max(0.02, (now - this.last) / 1000)); this.last = now;
    if (this.phase === 'break') {
      this.breakT -= dt;
      if (this.breakT <= 0) this.newRound();
      return;
    }
    this.t += dt; this.sayCd -= dt;
    const warn = Math.max(0.5, 0.78 - (this.t / ROUND) * 0.25);
    this.warn = warn;

    // ハエたたき
    const sw = this.swatter; sw.cd -= dt;
    if (sw.cpu) this.botSwatter(dt);

    // ハエ
    for (const f of this.flies) {
      if (!f.alive) continue;
      if (f.cpu) this.botFly(f, dt);
      else { f.vx = (f.x - (f.px ?? f.x)) / dt; f.vy = (f.y - (f.py ?? f.y)) / dt; }
      f.px = f.x; f.py = f.y;
      f.pts += 10 * dt;
    }
    this.shoves(dt);

    // 叩きつけ
    for (let i = this.swats.length - 1; i >= 0; i--) {
      const s = this.swats[i]; s.t += dt;
      if (!s.hit && s.t >= s.warn) this.slam(s);
      if (s.t > s.warn + 0.4) this.swats.splice(i, 1);
    }
    // 角砂糖
    this.sugarAcc += dt;
    if (this.sugarAcc > 2.6 && this.sugars.length < 3) {
      this.sugarAcc = 0;
      this.sugars.push({ id: this.nextSugarId++, x: rnd(30, W - 30), y: rnd(TOP + 40, H - 40), life: 6 });
    }
    for (let j = this.sugars.length - 1; j >= 0; j--) {
      const g = this.sugars[j]; g.life -= dt;
      if (g.life <= 0) { this.sugars.splice(j, 1); continue; }
      const f = this.flies.find((f) => f.alive && Math.abs(f.x - g.x) < 24 && Math.abs(f.y - g.y) < 24);
      if (f) {
        this.sugars.splice(j, 1); f.pts += 50; this.events.push(['sip', f.i, g.id]);
        if (f.cpu && Math.random() < 0.25) this.say(f.i, pick(SAY.sip));
      }
    }

    const alive = this.flies.filter((f) => f.alive).length;
    this.snapshot();
    if (alive === 0) this.endRound('wipe');
    else if (this.t >= ROUND) this.endRound('time');
  }

  snapshot() {
    this.broadcast({
      t: 's',
      tl: Math.max(0, Math.round((ROUND - this.t) * 10) / 10),
      f: this.flies.map((f) => [Math.round(f.x), Math.round(f.y), Math.round(f.ang * 100) / 100, f.alive ? 1 : 0, Math.floor(f.pts)]),
      w: this.swats.map((s) => [s.id, Math.round(s.x), Math.round(s.y), Math.round(s.ang * 100) / 100, Math.round(s.warn * 100) / 100, Math.round(s.t * 100) / 100, s.hit ? 1 : 0]),
      g: this.sugars.map((g) => [g.id, Math.round(g.x), Math.round(g.y), Math.round(g.life * 10) / 10]),
      sp: Math.floor(this.swatter.pts),
      cd: Math.max(0, Math.round(this.swatter.cd * 100) / 100),
      ev: this.events,
    });
    this.events = [];
  }

  say(who, text, force) {
    // ボットが喋りすぎると冷める。全体で2.5秒に1回まで
    if (!force && this.sayCd > 0) return;
    this.sayCd = 2.5;
    this.events.push(['say', who, text]);
  }

  trySwat(x, y, byBot) {
    const sw = this.swatter;
    if (sw.cd > 0) return false;
    if (this.swats.filter((s) => !s.hit).length >= MAX_SHADOWS) return false;
    sw.cd = SWAT_CD;
    this.swats.push({ id: this.nextSwatId++, x, y, ang: rnd(0, Math.PI * 2), warn: this.warn || 0.75, t: 0, hit: false, bot: byBot });
    return true;
  }
  slam(s) {
    s.hit = true;
    this.events.push(['slam', s.id]);
    let killed = 0;
    for (const f of this.flies) {
      if (!f.alive) continue;
      if (f.safe > this.t) continue;
      if (underHead(s, f.x, f.y, f.cpu ? -2 : -8)) {
        f.alive = false; killed++;
        if (!f.cpu) f.down = true; // 人は Rise again まで戻さない
        this.swatter.pts += 100;
        this.events.push(['kill', f.i]);
        // 誰かが潰れたら、近くのボットがひと言
        const w = this.flies.find((o) => o.alive && o.cpu && Math.random() < 0.35);
        if (w) this.say(w.i, pick(SAY.death));
      } else if (underHead(s, f.x, f.y, 24)) {
        f.pts += 20; this.events.push(['near', f.i]);
        if (f.cpu && Math.random() < 0.3) this.say(f.i, pick(SAY.near));
      }
    }
    const sw = this.swatter;
    if (killed) { sw.misses = 0; if (sw.cpu && Math.random() < 0.4) this.say(-1, pick(SAY.kill)); }
    else if (++sw.misses >= 4) { sw.misses = 0; if (sw.cpu) this.say(-1, pick(SAY.miss)); }
  }

  // ---- 体当たり：速いほうが遅いほうを押し出す。押した先に影があれば…… ----
  shoves(dt) {
    for (const [k, v] of this.pairCd) { if (v - dt <= 0) this.pairCd.delete(k); else this.pairCd.set(k, v - dt); }
    const fl = this.flies.filter((f) => f.alive);
    for (let a = 0; a < fl.length; a++) for (let b = a + 1; b < fl.length; b++) {
      const A = fl[a], B = fl[b];
      let dx = B.x - A.x, dy = B.y - A.y; const d = Math.hypot(dx, dy) || 0.01;
      if (d >= R_FLY * 2) continue;
      dx /= d; dy /= d;
      const sa = Math.hypot(A.vx, A.vy), sb = Math.hypot(B.vx, B.vy);
      const key = A.i + ':' + B.i;
      // ゆっくり重なっただけなら、そっと離すだけ
      if (Math.max(sa, sb) < 90 || this.pairCd.has(key)) {
        const o = (R_FLY * 2 - d) / 2;
        if (A.cpu) { A.x = clampX(A.x - dx * o); A.y = clampY(A.y - dy * o); }
        if (B.cpu) { B.x = clampX(B.x + dx * o); B.y = clampY(B.y + dy * o); }
        continue;
      }
      this.pairCd.set(key, 1.0);
      const [P, V, nx, ny] = sa >= sb ? [A, B, dx, dy] : [B, A, -dx, -dy];
      const power = Math.min(560, 200 + 0.8 * Math.max(sa, sb));
      this.kick(V, nx * power, ny * power);
      this.kick(P, -nx * power * 0.25, -ny * power * 0.25);
      this.events.push(['shove', Math.round((A.x + B.x) / 2), Math.round((A.y + B.y) / 2), P.i, V.i]);
      if (P.cpu && Math.random() < 0.3) this.say(P.i, pick(SAY.shove));
    }
  }
  kick(f, vx, vy) {
    if (f.cpu) { f.kx += vx; f.ky += vy; }
    else if (f.ws) {
      this.send(f.ws, { t: 'push', vx: Math.round(vx), vy: Math.round(vy) }); // 人のハエは自分の画面で吹っ飛ぶ
      f.budget = (f.budget ?? MOVE_BUDGET) + Math.hypot(vx, vy) / 6; // 吹っ飛ぶ距離（勢いは毎秒 e^-6 で減る）の分だけ動いてよい
    }
  }

  // ---- ボットのハエ：反応が遅れる、うっかり固まる、欲張る、他のハエを押す、他のハエを盾にする ----
  botFly(f, dt) {
    const b = f.bot;
    b.quiet -= dt;
    let tx = f.x, ty = f.y, urgent = false;

    // 見えている影から逃げる（見えるまで反応が遅れる。たまにうっかり）
    let ex = 0, ey = 0;
    for (const s of this.swats) {
      if (s.hit) continue;
      let seen = b.seen.get(s.id);
      if (!seen) {
        const r = Math.random();
        const slip = (1 - b.skill) * 0.4;
        seen = { at: s.t + b.react + rnd(0, 0.08), oops: r < slip * 0.45 ? 'freeze' : r < slip ? 'wrong' : null, turn: rnd(0.9, 1.9) * (Math.random() < 0.5 ? -1 : 1) };
        b.seen.set(s.id, seen);
      }
      if (s.t < seen.at) continue;
      if (!underHead(s, f.x, f.y, 34)) continue;
      urgent = true;
      if (seen.oops === 'freeze' && s.t < seen.at + 0.22) { b.panic = 0.05; continue; }
      let ax = f.x - s.x, ay = f.y - s.y; const ad = Math.hypot(ax, ay) || 1;
      if (ad < 4) { ax = Math.cos(b.phase); ay = Math.sin(b.phase); } else { ax /= ad; ay /= ad; }
      if (seen.oops === 'wrong') { const c = Math.cos(seen.turn), sn = Math.sin(seen.turn); [ax, ay] = [ax * c - ay * sn, ax * sn + ay * c]; }
      const w = 1 + (s.warn - s.t);
      ex += ax * w; ey += ay * w;
    }
    for (const [id] of b.seen) if (!this.swats.some((s) => s.id === id)) b.seen.delete(id);

    if (b.panic > 0) { b.panic -= dt; tx = f.x; ty = f.y; }
    else if (urgent) {
      const d = Math.hypot(ex, ey) || 1;
      tx = f.x + (ex / d) * 110; ty = f.y + (ey / d) * 110;
    } else {
      const others = this.flies.filter((o) => o !== f && o.alive);
      const near = others.sort((p, q) => Math.hypot(p.x - f.x, p.y - f.y) - Math.hypot(q.x - f.x, q.y - f.y))[0];
      const sugar = this.sugars.slice().sort((p, q) => Math.hypot(p.x - f.x, p.y - f.y) - Math.hypot(q.x - f.x, q.y - f.y))[0];
      const shadow = this.swats.find((s) => !s.hit);
      const sd = sugar ? Math.hypot(sugar.x - f.x, sugar.y - f.y) : 1e9;
      if (sugar && (b.persona === 'greedy' || sd < 90)) { tx = sugar.x; ty = sugar.y; }
      else if (b.persona === 'bully' && near && Math.hypot(near.x - f.x, near.y - f.y) < 170) {
        // 相手を影のほうへ押し込む位置に回り込み、ぶつかりに行く
        if (shadow && Math.hypot(near.x - shadow.x, near.y - shadow.y) < 130) {
          let ux = near.x - shadow.x, uy = near.y - shadow.y; const ud = Math.hypot(ux, uy) || 1; ux /= ud; uy /= ud;
          const behindX = near.x + ux * 26, behindY = near.y + uy * 26;
          const there = Math.hypot(behindX - f.x, behindY - f.y) < 14;
          tx = there ? near.x - ux * 10 : behindX; ty = there ? near.y - uy * 10 : behindY;
        } else { tx = b.wx; ty = b.wy; b.wt -= dt; if (b.wt <= 0) { b.wx = rnd(30, W - 30); b.wy = rnd(TOP + 50, H - 30); b.wt = rnd(1.2, 2.8); } }
      } else if (b.persona === 'coward' && near) {
        // 他のハエのそばに隠れる（狙われるのは向こう）
        tx = near.x + Math.cos(b.phase) * 38; ty = near.y + Math.sin(b.phase) * 38;
      } else {
        b.wt -= dt;
        if (b.wt <= 0 || Math.hypot(b.wx - f.x, b.wy - f.y) < 14) { b.wx = rnd(30, W - 30); b.wy = rnd(TOP + 50, H - 30); b.wt = rnd(1.2, 2.8); }
        tx = b.wx; ty = b.wy;
      }
      // 人間のハエはたまに寄って絡む（対戦らしさ）
      const human = others.find((o) => !o.cpu);
      if (human && b.persona !== 'coward' && Math.random() < 0.004) { b.wx = human.x; b.wy = human.y; b.wt = 1.2; }
    }

    // ハエらしいぶれ
    b.phase += dt * rnd(2, 5);
    tx += Math.sin(b.phase * 1.7) * 10; ty += Math.cos(b.phase * 1.3) * 10;

    const max = b.speed * (urgent ? 1 : 0.7);
    let dx = tx - f.x, dy = ty - f.y; const d = Math.hypot(dx, dy);
    let wantX = 0, wantY = 0;
    if (d > 2) { const s = Math.min(max, d * 6); wantX = (dx / d) * s; wantY = (dy / d) * s; }
    const k = Math.min(1, dt * (urgent ? 10 : 5));
    f.vx += (wantX - f.vx) * k; f.vy += (wantY - f.vy) * k;
    // 押された勢いは少しずつ消える
    const decay = Math.exp(-6 * dt);
    f.x = clampX(f.x + (f.vx + f.kx) * dt); f.y = clampY(f.y + (f.vy + f.ky) * dt);
    f.kx *= decay; f.ky *= decay;
    const sp = Math.hypot(f.vx, f.vy);
    if (sp > 30) f.ang = Math.atan2(f.vy, f.vx);
  }

  // ---- ボットのハエたたき：狙いはぶれる、先読みは気分次第、砂糖で罠を張る、人間のハエを少しひいきに狙う ----
  botSwatter(dt) {
    const sw = this.swatter, b = sw.bot;
    b.next -= dt;
    if (sw.cd > 0 || b.next > 0) return;
    const alive = this.flies.filter((f) => f.alive);
    if (!alive.length) return;
    let x, y;
    const bait = this.sugars.find((g) => alive.some((f) => Math.hypot(f.x - g.x, f.y - g.y) < 80));
    if (bait && Math.random() < 0.18) { x = bait.x; y = bait.y; }
    else {
      let best = null, bestScore = -1;
      for (const f of alive) {
        const crowd = alive.filter((o) => o !== f && Math.hypot(o.x - f.x, o.y - f.y) < 60).length;
        const score = 60 / (Math.hypot(f.vx, f.vy) + 60) + crowd * 0.5 + (f.cpu ? 0 : 0.6) + Math.random() * 0.8;
        if (score > bestScore) { bestScore = score; best = f; }
      }
      const lead = rnd(0, b.skill) * (this.warn || 0.75);
      const err = 14 + 48 * (1 - b.skill);
      x = best.x + best.vx * lead + gauss() * err;
      y = best.y + best.vy * lead + gauss() * err;
    }
    if (this.trySwat(clampX(x), clampY(y), true)) b.next = rnd(0.12, 0.55) * (1.4 - b.skill);
  }
}
