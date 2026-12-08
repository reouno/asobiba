import type { APIRoute, GetStaticPaths } from 'astro';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { getGames } from '../../lib/games';
import { SITE } from '../../site.config';

// SNS共有用の 1200x630 PNG をビルド時に作る（サムネSVGを中央に配置。文字は入れない）
export const getStaticPaths: GetStaticPaths = async () => {
  const games = await getGames();
  return [{ params: { slug: 'default' } }, ...games.map((g) => ({ params: { slug: g.id } }))];
};

export const GET: APIRoute = async ({ params }) => {
  const file = params.slug === 'default' ? 'public/favicon.svg' : `public/thumbs/${params.slug}.svg`;
  const svg = await readFile(file);
  const inner = await sharp(svg, { density: 300 })
    .resize(params.slug === 'default' ? 360 : 1040, params.slug === 'default' ? 360 : 585, { fit: 'contain', background: SITE.themeColor })
    .png()
    .toBuffer();
  const png = await sharp({ create: { width: 1200, height: 630, channels: 4, background: SITE.themeColor } })
    .composite([{ input: inner, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
