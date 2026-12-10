import type { APIRoute } from 'astro';
import { getGames, gamePath, deviceLabel } from '../lib/games';
import { SITE, CATEGORIES } from '../site.config';

// 生成AI向けのサイト要約（https://llmstxt.org/ の形式）
export const GET: APIRoute = async ({ site }) => {
  const games = await getGames();
  const lines = [
    `# ${SITE.name}`,
    '',
    `> ${SITE.description}`,
    '',
    '- All games are free and need no account. Open a game page and press Play to start.',
    '- Some games are live versus matches. Empty seats are filled by CPU players, which are always labeled CPU.',
    '- Each game is labeled with its supported devices: Mobile, PC (keyboard), or Mobile & PC.',
    '',
    '## Games',
    '',
    ...games.map(
      (g) => `- [${g.data.title}](${new URL(gamePath(g.id), site)}): ${g.data.logline} ${g.data.description} (${CATEGORIES[g.data.category].label}; ${deviceLabel(g.data.devices)}; controls: ${g.data.controls})`,
    ),
    '',
    '## Categories',
    '',
    ...Object.entries(CATEGORIES).filter(([k]) => games.some((g) => g.data.category === k)).map(([k, c]) => `- [${c.label}](${new URL(`/category/${k}/`, site)}): ${c.description}`),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
