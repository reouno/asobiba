import type { APIRoute } from 'astro';

// 検索エンジンも生成AIのクローラーも許可する（AIO/LLMO のため）
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap-index.xml', site)}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
