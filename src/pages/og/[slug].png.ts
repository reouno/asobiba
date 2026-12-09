import type { APIRoute, GetStaticPaths } from 'astro';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { getGames, thumbPath } from '../../lib/games';
import { SITE } from '../../site.config';

// SNS共有用の 1200x630 PNG をビルド時に作る（サムネ画像を中央に配置。文字は入れない。SVG / WebP どちらでも可）
// src/assets/og/<slug>.webp（1040x585 の大きめ版、配信はしない）があればサムネの代わりにそれを使う
export const getStaticPaths: GetStaticPaths = async () => {
  const games = await getGames();
  return [
    { params: { slug: 'default' }, props: { file: 'public/favicon.svg' } },
    ...games.map((g) => ({ params: { slug: g.id }, props: { file: existsSync(`src/assets/og/${g.id}.webp`) ? `src/assets/og/${g.id}.webp` : `public${thumbPath(g)}` } })),
  ];
};

export const GET: APIRoute = async ({ params, props }) => {
  const file = (props as { file: string }).file;
  const svg = await readFile(file);
  const inner = await sharp(svg, { density: 300 })
    .resize(params.slug === 'default' ? 360 : 1040, params.slug === 'default' ? 360 : 585, { fit: 'contain', background: SITE.themeColor })
    .png()
    .toBuffer();
  const png = await sharp({ create: { width: 1200, height: 630, channels: 4, background: SITE.themeColor } })
    .composite([{ input: inner, gravity: 'center' }])
    // イラストはそのままだと 1MB 前後になるので減色して軽くする（目安 300KB 以下）
    .png({ compressionLevel: 9, palette: true, quality: 80, effort: 10 })
    .toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
