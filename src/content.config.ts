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
    /** スコアの見せ方。ベスト記録の比較と表示に使う */
    score: z
      .object({
        label: z.string(),
        unit: z.string().default(''),
        better: z.enum(['lower', 'higher']),
        decimals: z.number().int().min(0).max(3).default(0),
      })
      .default({ label: 'Score', unit: '', better: 'higher', decimals: 0 }),
    /** サムネイル（16:9）。省略時は /thumbs/<slug>.svg。生成画像は WebP にして public/thumbs/ に置く */
    thumb: z.string().optional(),
    /** カード上のテーマ色（アニメ調の色分け） */
    color: z.enum(['pink', 'sky', 'yellow', 'mint', 'lilac']).default('pink'),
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
