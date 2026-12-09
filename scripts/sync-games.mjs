// games/ 以下のゲーム本体を配信用フォルダにコピーする。
//   ビルド時: dist/play/ （本番はこれを play 用オリジンに出す）
//   PUBLIC_PLAY_ORIGIN 未設定のビルド: dist/portal/play/ にも置く（同一オリジンでのプレビュー用）
//   --dev: public/play/ に置く（astro dev 用）
import { cp, rm, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const dev = process.argv.includes('--dev');
const src = 'games';
const targets = dev ? ['public/play'] : ['dist/play', ...(process.env.PUBLIC_PLAY_ORIGIN ? [] : ['dist/portal/play'])];

for (const dest of targets) {
  await rm(dest, { recursive: true, force: true });
  await mkdir(dest, { recursive: true });
  await cp(src, dest, { recursive: true, filter: (p) => !p.endsWith('_headers') });
}

if (!dev) {
  const portal = (process.env.SITE_URL ?? 'https://example.com').replace(/\/$/, '');
  // play 用オリジンのヘッダー: 検索に載せない / ポータル以外から埋め込ませない / 長めにキャッシュ
  const headers = `/*
  X-Robots-Tag: noindex
  Content-Security-Policy: frame-ancestors ${portal}
  X-Content-Type-Options: nosniff
  Cache-Control: public, max-age=3600
`;
  await writeFile('dist/play/_headers', headers);
  if (!existsSync('dist/play/index.html')) {
    await writeFile('dist/play/index.html', `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${portal}/">`);
  }
}
// お試し公開用: NOINDEX=1 でビルドすると、ポータル全体を検索エンジンに載せない
if (!dev && process.env.NOINDEX === '1') {
  await writeFile('dist/portal/_headers', `/*\n  X-Robots-Tag: noindex, nofollow\n`);
  console.log('NOINDEX=1: dist/portal/_headers に noindex を出力');
}
console.log('games synced to', targets.join(', '));
