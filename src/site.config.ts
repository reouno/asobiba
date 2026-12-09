export const SITE = {
  // サイト名は仮。公開前に確定する
  name: 'Asobiba',
  shortName: 'Asobiba',
  /** 誌名。サイトは「週刊少年バトル漫画誌」の体裁（CONCEPT.md） */
  masthead: 'WEEKLY ASOBIBA',
  description:
    'A weekly battle-manga magazine you play. Every game is a series: free, no download, no sign-up. Lose, rise again, and beat the rivals.',
  lang: 'en',
  locale: 'en_US',
  themeColor: '#0d0d0d',
  /** 創刊号の週（月曜）。号数はここからの週数で数える */
  firstIssue: '2026-12-07',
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
