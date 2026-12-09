/*
 * 毒舌の編集長（サイトの顔）。CONCEPT.md の「飴と鞭」の鞭担当。
 * けなすのはプレイの出来だけ。人柄・国・見た目には触れない。ほめるのはまれに、しぶしぶ。
 * 絵は public/art/editor-<mood>.webp（Gemini 生成、オリジナル）
 */
export type EditorMood = 'sneer' | 'rage' | 'smirk';

/** 表紙の一言 */
export const COVER_LINES = [
  'Another reader. Fine. Pick a series and try not to embarrass yourself.',
  'Every chapter you play is a vote. The weakest series gets the axe.',
  'This magazine has no room for quitters. The exit is that way.',
];

/** 負けた（自己ベストに届かなかった）とき */
export const DEFEAT_LINES = [
  'Slower than your own ghost. Again.',
  'Is that a chapter or an apology? Rise again.',
  "I've read better from the mailroom. Go again.",
  'You call that a fight? The reader poll is watching.',
  'Pathetic. One more, and make it count.',
];

/** 初めての記録 */
export const FIRST_LINES = [
  "First chapters are always ugly. Now beat it.",
  'A record. Barely. Do it again, faster.',
];

/** 自己ベスト更新（しぶしぶほめる） */
export const BEST_LINES = [
  "...Not bad. Don't let it go to your head.",
  "Hmph. I'll allow it. Now do it again.",
  'The poll might even notice. Might.',
];

export function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}
