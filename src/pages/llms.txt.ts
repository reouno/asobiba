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
    '- The site is framed as a weekly battle-manga magazine: each game is a "series" with its own poster, rivals and a reader poll.',
    '- All games are free and need no account. Open a series page and press Read & Play to start.',
    '- Each game is labeled with its supported devices: Mobile, PC (keyboard), or Mobile & PC.',
    '',
    '## Series',
    '',
    ...games.map(
      (g) => `- [${g.data.title}](${new URL(gamePath(g.id), site)}): ${g.data.logline} ${g.data.description} (${CATEGORIES[g.data.category].label}; ${deviceLabel(g.data.devices)}; controls: ${g.data.controls})`,
    ),
    '',
    '## Categories',
    '',
    ...Object.entries(CATEGORIES).map(([k, c]) => `- [${c.label}](${new URL(`/category/${k}/`, site)}): ${c.description}`),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
