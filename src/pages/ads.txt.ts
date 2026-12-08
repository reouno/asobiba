import type { APIRoute } from 'astro';
import { ADSENSE_CLIENT } from '../site.config';

// AdSense の ads.txt。パブリッシャーIDが設定されたときだけ中身を出す
export const GET: APIRoute = () => {
  const pub = ADSENSE_CLIENT.replace(/^ca-/, '');
  const body = pub ? `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n` : '';
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
