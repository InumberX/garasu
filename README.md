# garasu

ブラウザの中でその場で描かれる 3DCG とシェーダー作品の展示サイト。

- 公開 URL（予定）: `garasu.afterworks.jp`
- 姉妹プロジェクト: [yorozu](https://github.com/InumberX/yorozu)、[sugidama](https://github.com/InumberX/sugidama)

## 状態

準備中。サイトの実装はこれから入る。

## 構成（予定）

- Astro で静的な HTML を出力し、Cloudflare Workers で配信する。
- 作品はフレームワークを使わない JavaScript のモジュールとして、1 作品 1 ディレクトリで持つ。
- 作品ごとにソース一式を配布する。

## ブランチ

- `develop`: 既定のブランチ。作業ブランチはここへプルリクエストを出す。
- `main`: 公開用。`develop` からのプルリクエストで更新する。

## ライセンス

[MIT](./LICENSE)
