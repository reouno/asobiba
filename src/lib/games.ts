import { getCollection, type CollectionEntry } from 'astro:content';
import { SITE } from '../site.config';

export type Game = CollectionEntry<'games'>;

export async function getGames(): Promise<Game[]> {
  const all = await getCollection('games');
  return all.sort(
    (a, b) => b.data.weight - a.data.weight || b.data.publishedAt.getTime() - a.data.publishedAt.getTime(),
  );
}

export function deviceLabel(devices: readonly ('mobile' | 'pc')[]): string {
  const m = devices.includes('mobile');
  const p = devices.includes('pc');
  if (m && p) return 'Mobile & PC';
  return m ? 'Mobile' : 'PC (keyboard)';
}

export function gamePath(slug: string): string {
  return `/games/${slug}/`;
}

/** サイト内の導線用。連載ページを開いた瞬間にゲームが始まる（Read & Play を押す1タップを省く） */
export function playPath(slug: string): string {
  return `${gamePath(slug)}#play`;
}

export function absolute(path: string, site: URL | undefined): string {
  return new URL(path, site ?? 'https://example.com').toString();
}

export function videoGameJsonLd(game: Game, site: URL | undefined) {
  const url = absolute(gamePath(game.id), site);
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: game.data.title,
    description: game.data.description,
    url,
    image: absolute(`/og/${game.id}.png`, site),
    genre: game.data.tags,
    inLanguage: SITE.lang,
    gamePlatform: game.data.devices.map((d) => (d === 'mobile' ? 'Mobile web browser' : 'Desktop web browser')),
    applicationCategory: 'Game',
    operatingSystem: 'Any (Web browser)',
    playMode: 'SinglePlayer',
    datePublished: game.data.publishedAt.toISOString().slice(0, 10),
    ...(game.data.updatedAt ? { dateModified: game.data.updatedAt.toISOString().slice(0, 10) } : {}),
    author: { '@type': 'Organization', name: SITE.name },
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD', availability: 'https://schema.org/InStock' },
  };
}

export function thumbPath(game: Game): string {
  return game.data.thumb ?? `/series/${game.id}.webp`;
}

/** 公開から14日以内なら NEW を付ける（ビルド時点で判定） */
export function isNew(game: Game, now = new Date()): boolean {
  return now.getTime() - game.data.publishedAt.getTime() < 14 * 86400_000;
}

/** 今週の号数（創刊週を No.1 とする） */
export function issueNo(now = new Date()): number {
  const start = Date.parse(`${SITE.firstIssue}T00:00:00Z`);
  return Math.max(1, Math.floor((now.getTime() - start) / (7 * 86400_000)) + 1);
}
