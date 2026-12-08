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
    '- すべて無料、会員登録不要。ゲームページを開いて「プレイする」を押すとその場で遊べる。',
    '- 各ゲームに対応デバイス（スマホ向け / PC向け / スマホ・PC対応）を表示している。',
    '',
    '## ゲーム一覧',
    '',
    ...games.map(
      (g) => `- [${g.data.title}](${new URL(gamePath(g.id), site)}): ${g.data.description}（${CATEGORIES[g.data.category].label}、${deviceLabel(g.data.devices)}、操作: ${g.data.controls}）`,
    ),
    '',
    '## カテゴリ',
    '',
    ...Object.entries(CATEGORIES).map(([k, c]) => `- [${c.label}](${new URL(`/category/${k}/`, site)}): ${c.description}`),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
