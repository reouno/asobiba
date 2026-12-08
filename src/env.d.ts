interface ImportMetaEnv {
  /** ゲーム配信用オリジン（例: https://play.example.com）。空ならポータルの /play/ から配信（開発・プレビュー用） */
  readonly PUBLIC_PLAY_ORIGIN?: string;
  /** AdSense のパブリッシャーID（ca-pub-xxxx）。空なら広告は出さない */
  readonly PUBLIC_ADSENSE_CLIENT?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
