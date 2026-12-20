// Uncleared を、ほかのサイト（CrazyGames、itch.io、Newgrounds）に置ける zip に包む。
//   node scripts/uncleared/bundle.mjs --src crazygames [--home https://asobiba.surpassone.workers.dev]
// 中身はリポジトリのゲームそのまま。index.html を zip の一番上に置き、../_sdk/ と ../_shared/ の参照を中に入れ、
// 記録を送る先（HOME）と来た場（SRC）を書き込むだけ。受ける側のホストは worker/uncleared.js の OFFSITE。
import { mkdirSync, rmSync, readFileSync, writeFileSync, copyFileSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const src = arg('src');
const home = arg('home', 'https://asobiba.surpassone.workers.dev');
// /stats で名前のまま見える場（worker/uncleared.js の KNOWN_SRC）だけ
if (!['crazygames', 'itch', 'newgrounds'].includes(src)) { console.error('--src は crazygames / itch / newgrounds のどれか'); process.exit(1); }
let u; try { u = new URL(home); } catch (e) {}
if (!u || u.protocol !== 'https:' || u.pathname !== '/') { console.error('--home は https://ホスト の形で'); process.exit(1); }

const root = resolve(import.meta.dirname, '../..');
const game = join(root, 'games/uncleared');
const work = mkdtempSync(join(tmpdir(), 'uncleared-'));
mkdirSync(join(work, '_sdk')); mkdirSync(join(work, '_shared'));

let html = readFileSync(join(game, 'index.html'), 'utf8');
const sdk = '<script src="../_sdk/portal-sdk.js"></script>';
if (!html.includes(sdk) || !html.includes('<script src="../_shared/fx.js"></script>')) { console.error('index.html の読み込みが想定と違う'); process.exit(1); }
html = html.replace(sdk, `<script>window.UNCLEARED_HOME = ${JSON.stringify(u.origin)}; window.UNCLEARED_SRC = ${JSON.stringify(src)};</script>\n` + sdk)
  .replaceAll('../_sdk/', './_sdk/').replaceAll('../_shared/', './_shared/');
writeFileSync(join(work, 'index.html'), html);
for (const f of ['sim.js', 'levels.json', 'weekly.json']) copyFileSync(join(game, f), join(work, f));
copyFileSync(join(root, 'games/_sdk/portal-sdk.js'), join(work, '_sdk/portal-sdk.js'));
for (const f of ['fx.js', 'ja.js', 'look.js', 'bot-game.css']) copyFileSync(join(root, 'games/_shared', f), join(work, '_shared', f));
mkdirSync(join(work, '_shared/fonts'));
for (const f of ['archivo.woff2', 'OFL-Archivo.txt', 'yuji-syuku-num.woff2', 'yuji-boku-kan.woff2', 'OFL-Yuji.txt']) copyFileSync(join(root, 'games/_shared/fonts', f), join(work, '_shared/fonts', f));

const outDir = join(root, 'dist-bundles');
mkdirSync(outDir, { recursive: true });
const out = join(outDir, `uncleared-${src}.zip`);
rmSync(out, { force: true });
execFileSync('zip', ['-qr', '-X', out, '.'], { cwd: work });
rmSync(work, { recursive: true, force: true });
console.log(out);
