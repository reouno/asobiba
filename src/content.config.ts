import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const games = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/games' }),
  schema: z.object({
    title: z.string(),
    /** 一覧・meta description 用。英語で 160 文字以内 */
    description: z.string().max(160),
    category: z.enum(['puzzle', 'action']),
    tags: z.array(z.string()).default([]),
    /** 対応デバイス。片方だけなら「スマホ向け」「PC向け」と表示する */
    devices: z.array(z.enum(['mobile', 'pc'])).min(1),
    /** ゲーム画面の向き。iframe の比率に使う */
    orientation: z.enum(['portrait', 'landscape']),
    controls: z.string(),
    /** 連載のあおり文（表紙・目次に出す一行）。英語で 90 文字以内 */
    logline: z.string().max(90),
    /** 連載を象徴するカタカナの擬音（目次や結果の見開きに出す） */
    sfx: z.string().default('ドンッ'),
    /**
     * 連載のライバル（作中の架空キャラ。実在のプレイヤーではない）。
     * score は better の向きで並べた「越えるべき記録」。line は負けている相手にかける煽り
     */
    rivals: z.array(z.object({ name: z.string(), score: z.number(), line: z.string() })).default([]),
    /** スコアの見せ方。ベスト記録の比較と表示に使う */
    score: z
      .object({
        label: z.string(),
        unit: z.string().default(''),
        better: z.enum(['lower', 'higher']),
        decimals: z.number().int().min(0).max(3).default(0),
      })
      .default({ label: 'Score', unit: '', better: 'higher', decimals: 0 }),
    /** 連載の扉絵（縦 9:16）。省略時は /series/<slug>.webp。Gemini で描いて WebP にし public/series/ に置く */
    thumb: z.string().optional(),
    /** 将来の有料ゲーム用。初期版は free のみ */
    price: z.literal('free').default('free'),
    /** 将来のユーザー投稿用。初期版は運営のみ */
    author: z.object({ type: z.enum(['official', 'user']), name: z.string() }).default({ type: 'official', name: 'Asobiba' }),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date().optional(),
    /** 並び順。大きいほど上 */
    weight: z.number().default(0),
  }),
});

export const collections = { games };
