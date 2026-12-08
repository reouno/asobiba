/*
 * プレイ記録（ブラウザの localStorage のみ。サーバーには送らない）。
 * 中毒性のための「連続プレイ日数」「ベスト記録」「遊んだ回数」を持つ。
 * 将来ログインやポイントを入れるときは、ここをサーバー同期に置き換える。
 */
export type Better = 'lower' | 'higher';
type Store = {
  plays: number;
  streak: number;
  lastDay: string;
  best: Record<string, number>;
  played: Record<string, number>;
};

const KEY = 'asobiba:v1';

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);
}

export function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { plays: 0, streak: 0, lastDay: '', best: {}, played: {}, ...JSON.parse(raw) };
  } catch {}
  return { plays: 0, streak: 0, lastDay: '', best: {}, played: {} };
}

function save(s: Store) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

/** 今日の連続日数（昨日以前で途切れていたら 0 とみなす） */
export function currentStreak(s: Store): number {
  if (!s.lastDay) return 0;
  return dayDiff(s.lastDay, today()) <= 1 ? s.streak : 0;
}

/** プレイ開始を記録。連続日数が伸びたら true */
export function recordPlay(slug: string): { store: Store; streakUp: boolean } {
  const s = load();
  const t = today();
  let streakUp = false;
  if (s.lastDay !== t) {
    s.streak = s.lastDay && dayDiff(s.lastDay, t) === 1 ? s.streak + 1 : 1;
    s.lastDay = t;
    streakUp = true;
  }
  s.plays += 1;
  s.played[slug] = (s.played[slug] ?? 0) + 1;
  save(s);
  return { store: s, streakUp };
}

/** スコアを記録。ベスト更新なら isBest=true、prev は更新前のベスト */
export function recordScore(slug: string, value: number, better: Better): { isBest: boolean; prev: number | undefined } {
  const s = load();
  const prev = s.best[slug];
  const isBest = prev === undefined || (better === 'lower' ? value < prev : value > prev);
  if (isBest) {
    s.best[slug] = value;
    save(s);
  }
  return { isBest, prev };
}

export function formatScore(v: number, unit: string, decimals: number): string {
  return `${v.toFixed(decimals)}${unit ? (unit.length > 1 ? ' ' : '') + unit : ''}`;
}
