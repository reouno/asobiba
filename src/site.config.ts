export const SITE = {
  // サイト名は仮。公開前に確定する
  name: 'Asobiba',
  shortName: 'Asobiba',
  description:
    'Free browser games you can play instantly. No downloads, no sign-up. Open a game on your phone or PC and start playing.',
  lang: 'en',
  locale: 'en_US',
  themeColor: '#ff5fa2',
} as const;

/** ゲーム本体を配信するオリジン。本番はポータルと別オリジン（サブドメイン）にする */
export const PLAY_ORIGIN = (import.meta.env.PUBLIC_PLAY_ORIGIN ?? '').replace(/\/$/, '');

export function playUrl(slug: string): string {
  return PLAY_ORIGIN ? `${PLAY_ORIGIN}/${slug}/` : `/play/${slug}/`;
}

export const ADSENSE_CLIENT = import.meta.env.PUBLIC_ADSENSE_CLIENT ?? '';

export const CATEGORIES = {
  puzzle: { label: 'Puzzle & Brain', description: 'Games where thinking beats reflexes.' },
  action: { label: 'Action', description: 'Fast games for quick fingers and sharp reactions.' },
} as const;

export type CategoryKey = keyof typeof CATEGORIES;
