/*
 * 日本語表示（CLAUDE.md「言語」。本番でも残す）。表示の基本は英語で、静的HTMLも英語のまま。
 * ?lang=ja / ?lang=en は Base.astro の先頭のインラインスクリプトが読んで端末に覚え、
 * 日本語なら <html data-lang="ja"> にする。ここではそのときだけ辞書（games/_shared/ja.js）を読んで画面を訳す。
 */
export type Lang = 'ja' | 'en';
export const currentLang = (): Lang => (document.documentElement.dataset.lang === 'ja' ? 'ja' : 'en');

export async function initLang() {
  const html = document.documentElement;
  if (currentLang() !== 'ja') return;
  try {
    const ja = await import('../../games/_shared/ja.js');
    ja.translateDom();
    // 英語に戻すボタン。日本語表示のときだけ出す（英語の画面には切り替えを出さない）
    const back = document.createElement('a');
    back.className = 'lang-back';
    back.href = location.pathname + '?lang=en';
    back.textContent = 'EN';
    back.setAttribute('aria-label', 'English');
    document.body.append(back);
  } finally {
    html.classList.remove('ja-wait');
    // 隠している間に #play で始まったゲームには focus() が効かないので、見えるようになってから入れ直す
    // （そうしないと Space や矢印キーがゲームに届かない）
    const frame = document.querySelector<HTMLIFrameElement>('.stage iframe');
    if (frame && (document.activeElement === document.body || document.activeElement === null)) frame.focus({ preventScroll: true });
  }
}
