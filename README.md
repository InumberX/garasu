# garasu

ブラウザの中でその場で描かれる 3DCG とシェーダー作品の展示サイト。

- 公開 URL（予定）: `garasu.afterworks.jp`
- 姉妹プロジェクト: [yorozu](https://github.com/InumberX/yorozu)、[sugidama](https://github.com/InumberX/sugidama)

## 使い方

```sh
npm install
npm run dev      # 開発サーバー
npm run build    # dist/ に出力し、作品ごとの zip を dist/downloads/ に作る
npm run preview  # ビルド結果を配信する
npm run typecheck  # 型と .astro の検査
npm run format     # 整形の確認（format-fix で直す）
npm run stylelint  # CSS の検査（stylelint-fix で直す）
npm run lint
npm run storybook  # 共通の見た目の一覧（Storybook）を :6006 で起動する
npm test           # Vitest（1 回だけ走らせるときは npm test -- --run）
```

Node は `.node-version` の版（26.13.0）を使う。

## 構成

- [Astro](https://astro.build) で静的な HTML を出力し、Cloudflare Workers で配信する。
- 作品はフレームワークを使わない JavaScript のモジュールで、`src/works/<id>/` に 1 作品 1 ディレクトリで置く。
- サイトの背景は [three.js](https://threejs.org) で描くガラスの造形で、ページを移っても同じものが動き続ける。
- 作品ごとに、ソース一式と単体で動く HTML を zip で配布する。

作りの詳細と作品の足し方は [CLAUDE.md](./CLAUDE.md) にある。

## ブランチ

- `develop`: 既定のブランチ。作業ブランチはここへプルリクエストを出す。
- `main`: 公開用。`develop` からのプルリクエストで更新する。

## ライセンス

[MIT](./LICENSE)。利用しているコードのライセンスは [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
