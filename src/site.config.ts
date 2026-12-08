export const SITE = {
  name: 'ブラウザゲーム広場（仮）',
  shortName: 'ゲーム広場',
  description:
    'インストール不要、ブラウザですぐ遊べる無料ゲームを集めたサイト。スマホでもPCでも、ページを開けばすぐプレイできる。',
  lang: 'ja',
  locale: 'ja_JP',
  themeColor: '#1f6feb',
} as const;

/** ゲーム本体を配信するオリジン。本番はポータルと別オリジン（サブドメイン）にする */
export const PLAY_ORIGIN = (import.meta.env.PUBLIC_PLAY_ORIGIN ?? '').replace(/\/$/, '');

export function playUrl(slug: string): string {
  return PLAY_ORIGIN ? `${PLAY_ORIGIN}/${slug}/` : `/play/${slug}/`;
}

export const ADSENSE_CLIENT = import.meta.env.PUBLIC_ADSENSE_CLIENT ?? '';

export const CATEGORIES = {
  puzzle: { label: 'パズル・脳トレ', description: '考えて解く、反射神経より頭を使うゲーム。' },
  action: { label: 'アクション', description: '指やキーボードで素早く操作するゲーム。' },
} as const;

export type CategoryKey = keyof typeof CATEGORIES;
