import type { APIRoute, GetStaticPaths } from 'astro';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { getGames } from '../../lib/games';
import { SITE } from '../../site.config';

// SNS共有用の 1200x630 PNG をビルド時に作る。
// src/assets/og/<slug>.webp（1200px幅の横長、配信はしない）があればそれを使い、なければサイトのマークを白地の中央に置く
export const getStaticPaths: GetStaticPaths = async () => {
  const games = await getGames();
  return [
    { params: { slug: 'default' }, props: { file: 'public/favicon.svg' } },
    ...games.map((g) => ({ params: { slug: g.id }, props: { file: existsSync(`src/assets/og/${g.id}.webp`) ? `src/assets/og/${g.id}.webp` : 'public/favicon.svg' } })),
  ];
};

export const GET: APIRoute = async ({ props }) => {
  const file = (props as { file: string }).file;
  const isMark = file.endsWith('.svg');
  const inner = await sharp(await readFile(file), { density: 300 })
    .resize(isMark ? 280 : 1040, isMark ? 280 : 585, { fit: 'contain', background: SITE.themeColor })
    .png()
    .toBuffer();
  const png = await sharp({ create: { width: 1200, height: 630, channels: 4, background: SITE.themeColor } })
    .composite([{ input: inner, gravity: 'center' }])
    // イラストはそのままだと 1MB 前後になるので減色して軽くする（目安 300KB 以下）
    .png({ compressionLevel: 9, palette: true, quality: 80, effort: 10 })
    .toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
