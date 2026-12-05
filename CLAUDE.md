# garasu

ブラウザの中でその場で描かれる 3DCG とシェーダー作品の展示サイト。名前は「硝子」。

- 公開 URL（予定）: `garasu.afterworks.jp`（afterworks のサブドメイン）
- 姉妹プロジェクト: yorozu、sugidama
- リポジトリは公開、ライセンスは MIT。作品のソースも配布する。

## コマンド

```sh
npm run dev      # astro dev
npm run build    # astro build のあと、作品ごとの zip を dist/downloads/ に作る
npm run preview  # ビルド結果を配信する（zip のリンクはここで確認する。dev では 404）
npm run typecheck   # astro check（型と .astro の検査）
npm run format      # oxfmt --check（src・scripts・tests・workers と、直下の設定ファイルの js / mjs / ts）
npm run format-fix
npm run stylelint   # stylelint（src の css）
npm run stylelint-fix
npm run lint        # oxlint、警告もエラー扱い
npm run lint-fix
npm test            # vitest（監視モード）。1 回だけ走らせるときは npm test -- --run
npm run upgrade-check  # 新しい版が出ている依存を一覧する（npm-check-updates）
npm run upgrade        # package.json を新しい版に書き換える。そのあと npm install
npm run pre-commit  # typecheck -> format-fix -> lint-fix -> stylelint-fix
npm run bundle      # wrangler deploy --dry-run --env=production
npm run deploy-development  # NO_INDEX=true でビルドして dev-garasu へ
npm run deploy-production   # ビルドして garasu へ
```

Node は `.node-version`（26.13.0）、`package.json` は `>=26.0.0`。yorozu・sugidama・after_works と同じ。

`.npmrc` は `min-release-age=1`（yorozu・sugidama・after_works と同じ）。公開から 1 日経っていない版は、npm が入れない。

oxfmt と oxlint の設定は sugidama のものが元（セミコロンなし、シングルクォート、`printWidth` 100、import の並び）。`.astro` は oxfmt の対象外で、`astro check` が見る。`.astro` には HTML しか書かないので、整形と lint が要るコードはすべて対象に入る。

## 構成

- **Astro の静的出力**を Cloudflare Workers の静的アセットで配信する。Worker（`workers/`）は Basic 認証と 404 だけを受け持つ。サーバー処理も CMS もない。
- **作品はフレームワークを使わない JavaScript**。サイトの枠（一覧、記事）は Astro が HTML にする。
- 言語は日本語だけ。英語は未対応。

```
src/
  works/<id>/        1 作品 = 1 ディレクトリ。ディレクトリ名が URL になる
    index.md         作品の情報（src/content.config.ts のスキーマ）と概要の本文
    main.js          作品の入口。mount(canvas) を export する
    thumb.jpg        一覧と記事の静止画
  fluid/             サイトの背景（白地のガラスの造形）
  data/tags.ts       タグの語彙
  components/<Name>/ index.astro と index.module.css
  layouts/Layout/    index.astro と background.ts（背景の流体を起動する）
  pages/             index（トップ）、works/index（一覧）、works/[slug]/index（記事）、works/[slug]/play（作品の全画面）
  styles/            global.css（トークンと、板・ボタンの共通の見た目）、custom-media.css
  utils/             works.ts（作品の取得、静的パス）、meta.ts（<head> の値）、tag-filter.js
workers/             Worker の入口（app.ts）と、Basic 認証・404 の処理（handler.ts）
scripts/build-downloads.mjs
```

## ファイルの分け方

**`.astro` には HTML だけを書く。CSS とスクリプトは別のファイルに置く**（after_works の `index.tsx` と `index.module.css` の分け方に揃えている）。

| 中身 | 置き場所 | 読み込み方 |
|---|---|---|
| HTML | `index.astro`（ページは `src/pages/` の各ファイル） | — |
| CSS | 同じ場所の CSS Modules。コンポーネントは `index.module.css`、ページは `_<ページ名>.module.css` | 先頭の `---` の中で `import styles from './index.module.css'`、`class={styles.name}` |
| ブラウザで動く TS | 同じ場所の `.ts`。ページは `_<名前>.ts` | `<script>import './_filter.ts'</script>` |
| ビルド時に動く TS | `src/utils/` の関数 | 先頭の `---` の中で import して呼ぶ。`---` の中に残すのは、import・props の受け取り・関数の呼び出しだけ |

- **`.astro` に `<style>` を書かない。** `<script>` の中身は import の 1 行だけにする。
- **`src/pages/` に置くページ以外のファイルは、名前を `_` で始める**（`_index.module.css`、`_filter.ts`）。Astro は `src/pages/` の `.ts` をエンドポイントとして公開するので、`_` が無いと URL になる。
- CSS Modules のクラス名は camelCase（`styles.techniqueName` と書けるように）。`global.css` の共通のクラスは kebab-case のまま。stylelint がそれぞれ検査する。
- 共通のクラスと併用するときは `class:list={[styles.card, 'lift']}`。
- CSS Modules の中で共通のクラスを指すときは `:global(.button)`。要素は `.card img` のように、モジュールのクラスの子孫として書く（要素だけのセレクターはサイト全体に効いてしまう）。
- スクリプトから要素を探すときは、クラス名ではなく `data-` 属性を使う（クラス名はビルドで変わる）。

## テスト

Vitest（yorozu・after_works と同じ）。`tests/` に元のファイルの場所を写して `<ファイル名>.test.ts` を置く（`src/utils/tag-filter.js` → `tests/utils/tag-filter.test.ts`、`src/utils/meta.ts` → `tests/utils/meta.test.ts`、`workers/handler.ts` → `tests/workers/handler.test.ts`）。`describe` / `it` / `expect` は `vitest` から import する。

`vitest.config.ts` は Astro の `getViteConfig` を通すので、テストからサイトと同じもの（`astro:` のモジュール、`.astro`）を import できる。環境は `node`。DOM が要るテストを足すときは、そのファイルの先頭に `// @vitest-environment jsdom` を書き、`jsdom` を入れる。

## Storybook は入れていない

一度入れて外した。Astro はコンポーネントをサーバー用にしかコンパイルしないので、Storybook が作るブラウザ用のビルドでは `.astro` の中身が空（`undefined`）になり、実物のコンポーネントを載せられない。載せられるのは `global.css` のクラスを付けた手書きの HTML だけだった。

試して動かなかったもの（Astro 7.4、Vite 8、Storybook 10 / 11）:

- コミュニティ製の `storybook-astro`（0.2.1）。Astro 6・Vite 7 までしか対応しておらず、プレビューが空になる。
- Astro の Vite プラグイン（`getViteConfig`）を `@storybook/html-vite` に混ぜ、`astro/container` で描画する。全部混ぜるとプレビューが空になり、コンパイル用だけに絞るとコンポーネントが `undefined` になる。
- `@astrojs/vite-plugin-astro` と `@astrojs/runtime` の `createRenderer`。同じく `undefined` になる。

公式の Astro 用の連携が出たら入れ直す。それまでに一覧が要るなら、sugidama の `/dev/ui` のように、サイトの中に開発用のページを作る。

## 作品を足す

`src/works/<id>/` を作り、`index.md`・`main.js`・`thumb.jpg` を置く。一覧・記事・全画面ページ・zip は自動で増える。

- `main.js` は `export const mount = (canvas, options) => ({ dispose }) | null` を持つ。canvas は親要素の大きさに合わせて描く。WebGL2 が使えないときは `null` を返す。
- 作品はそのディレクトリだけで完結させる（サイトのコードを import しない）。zip にして配るため。
- 番号（No.001）は公開日の古い順に自動で振る。
- タグは `src/data/tags.ts` の語彙から選ぶ。語彙にない値はビルドが失敗する。新しいタグは先に語彙へ足す。
- ソースを配れない作品は `source: false` にする。zip も「ソースを見る」も出ない。
- 他人のコードを使ったら `THIRD_PARTY_NOTICES.md` に著作権表記を足す（zip に同梱される）。

## ページの役割

| ページ | 役割 |
|---|---|
| `/` | 流体のメインビジュアル、新しい作品 3 点、一覧へのボタン |
| `/works` | 全作品。タグで絞り込む |
| `/works/<id>` | 記事。静止画、概要、技法、操作、仕様、前後の作品 |
| `/works/<id>/play` | 作品そのもの。記事から新しいタブで開く。`noindex`、canonical は記事 |

- 記事ページは作品の WebGL を読み込まない。作品のコードと three.js は `/play` を開いたときだけ読まれる。
- 絞り込みはタグだけ。複数選べて、選んだタグを**すべて**持つ作品が残る。状態は URL に持つ（`/works?tag=glass&tag=particles`）。ロジックは `src/utils/tag-filter.js`（DOM に触らない。`tests/utils/tag-filter.test.ts`）。
- ページネーションはない。全件を出し、`PAGE_SIZE`（24）を超えた分は「さらに表示」で足す。

## 背景の流体

`src/fluid/fluid.js` の `createFluid(canvas)`。`layouts/Layout/index.astro` の `<canvas id="fluid" transition:persist>` に描く。起動するのは `layouts/Layout/background.ts`。

- **ページ遷移をまたいで残す。** `<ClientRouter />` が中身だけを差し替え、`transition:persist` の canvas はそのまま引き継がれる。WebGL の状態もアニメーションも途切れない。
- 見た目は 2 つあり、その間を補間する。`hero`（トップ。造形が横長の画面では右、縦長では上に寄る）と `ambient`（それ以外。拡大して中央に置き、淡くする）。ページは `<main data-fluid>` で選ぶ（`Layout` の `fluid` プロパティ）。トップではスクロール量でも `ambient` へ寄る。
- three.js は、ページの表示が終わってから動的 import で読む。
- **ルーターはモジュールスクリプトを再実行しない。** ページ固有の初期化は `astro:page-load` に掛ける（`pages/works/_filter.ts` の絞り込みが例）。流体の見た目の切り替えは `astro:after-swap`。
- `prefers-reduced-motion` では時間を進めず、大きさか見た目が変わったときだけ描く。`ambient` では解像度を落とし、1 フレームおきに描く。フレームが間に合わないときは解像度を段階的に下げる。

## デザイン

- **デザインの正は claude.ai のアーティファクト「garasu — デザイン案の比較」の C 案（白い硝子）。** PC 幅とスマホ幅のそれぞれに、トップ・作品一覧・記事・全画面の 4 枚がある。
- **リセットは ress 6**（npm の `ress`。sugidama・after_works と同じ版）。`global.css` の先頭で `reset` レイヤーに入れて読み込む。作品の全画面ページ（`/play`）も `global.css` を読むので同じリセットが効き、zip の単体 HTML には `scripts/build-downloads.mjs` が同じ ress を `reset` レイヤーで埋め込む。サイト自身のスタイルはレイヤーの外なので、詳細度や順序によらず ress に勝つ。ress が消すフォーカスの輪郭は `:focus-visible` で戻し、`[hidden]` は `display` を持つ要素でも隠れるよう `!important` で指定している。リンクの色と下線は ress が触らないので、`global.css` で外している。
- 白ベース。書体は題名に明朝（Shippori Mincho）、番号と技法に等幅（IBM Plex Mono）、本文にゴシック（Zen Kaku Gothic New）。`@fontsource` から自前で配信する。
- **読むものと押せるものを、形と影で分ける（色では分けない）。**

  | 種類 | 見た目 | クラス |
  |---|---|---|
  | 読むもの | 四角いすりガラスの板。落ち影なし | `.plate`（本文は `.plate--text`） |
  | 押せるもの | 落ち影があり浮いている。ホバーで上がり、押すと沈む | `.lift`（`.button`、`.chip`、カード） |
  | 主要なボタン | より白く、影が大きい | `.button--primary` |
  | 選択中のタグ | 影が消えて沈んでいる | `.chip[aria-pressed='true']` |

- 押せるものの高さは 44px 以上。

## アイコンと OGP

`public/` に置く。`layouts/Layout/index.astro` と `/play` のページが読む。

| ファイル | 用途 |
|---|---|
| `favicon.ico` | タブ用。16・24・32・48・64px。角をわずかに丸め、白いタブでも輪郭が残るよう薄い縁の線を 1 本入れてある |
| `apple-icon.png` | 180px。四角いっぱいで不透明（iOS が角を丸める） |
| `android-icon-192.png`、`android-icon-512.png` | `manifest.webmanifest` の `any`。角を丸めてある |
| `android-icon-maskable-512.png` | 同じく `maskable`。四角いっぱいで不透明 |
| `manifest.webmanifest` | 名前、色、上の 3 つのアイコン |
| `assets/img/img-ogp.jpg` | 1200×630。サイト全体の OGP 画像 |

- **アイコンは、サイトの背景の流体を実際に描画した画像。** 四角の全体をガラスの表面に見立て、中に形を置かない。描いた図（つやのある玉、斜めの反射の板など）はサイトの淡い透明感と結びつかず、採らなかった。
- 元の画像は `design/icon-source.png`（1024px）。`src/fluid/fluid.js` を、正方形の canvas・視点のずらしなし・造形の拡大 3 倍・時刻 12・カメラの位置 (0.6, 0.2) で描いたもの。すべてのアイコンはこれを縮めて作る（縮小は sharp の lanczos3）。
- 実写の画像なので `favicon.svg` はない（yorozu にはある）。
- 淡い画像なので、16px では「淡い色の四角」に見える。ガラスの質感が分かるのは 32px 以上。
- OGP 画像は、同じ流体を描画した画像に、サイトと同じ書体で文字を重ねたもの。
- **ページごとの OGP**: 記事ページは作品の静止画（`thumb`）、それ以外は `img-ogp.jpg`。`twitter:card` は常に `summary_large_image`。
- OGP 画像を差し替えるときは、ファイル名を変える。SNS は画像の URL で覚えているので、同じ名前のままだと古い画像が出続ける。

## CSS と対応ブラウザ

- **PostCSS を使う**（`postcss.config.mjs`）。`postcss-mixins` で共通の mixin を持ち、`postcss-custom-media` で名前付きのメディア条件を持ち、`postcss-nested` が mixin を展開する（ネストも書ける）。mixin の名前と計算は after_works の `postcss.config.mjs` と同じ。CSS Modules にも `global.css` にも効く。`@import` の取り込みは Vite、圧縮は Vite の Lightning CSS が行う。

  | mixin | 用途 |
  |---|---|
  | `@mixin getClampPx padding-block, 24, 40;` | 画面の幅に合わせて伸びる大きさ（px）。幅 360px で小さい方、1200px で大きい方になる |
  | `@mixin getClampRem font-size, 32, 56;` | 同じものを rem で。文字の大きさに使う |
  | `@mixin getFontSize 14;` | 固定の文字の大きさ（rem） |
  | `@mixin getLineClamp 3;` | 行数で切る |
  | `@mixin getContainerQuerySm { … }` / `getContainerQueryReverseSm` | コンテナの幅が sm 以上 / 未満 |
  | `@mixin getMediaQuerySm { … }` / `Reverse` / `Between` | 同じものを画面の幅で |

  ブレークポイントは xs 360、sm 576、md 768、lg 992、xl 1200、xxl 1400。

- **幅ではないメディア条件は、名前で書く**（`@media (--media-hover) { … }`）。定義は `src/styles/custom-media.css` にあり、`@csstools/postcss-global-data` がすべてのスタイルに読み込ませるので、各ファイルでの `@import` は要らない。

  | 名前 | 条件 |
  |---|---|
  | `--media-hover` | `(any-hover: hover)` |
  | `--media-print` | `print` |
  | `--media-not-scripting` | `(scripting: none)` |
  | `--media-no-hover` | `(any-hover: none)`。タッチだけの端末 |
  | `--media-reduced-motion` | `(prefers-reduced-motion: reduce)` |
  | `--media-tall` | `(max-aspect-ratio: 115 / 100)`。背景の流体が上に寄るのと同じ縦横比（`src/fluid/fluid.js`）なので、変えるときは両方変える |

  上の 3 つは after_works と同じ定義。

- **幅で変わる大きさは `clamp()` を手で書かず、`getClampPx` / `getClampRem` を使う。** 値が 2 つある指定は分けて書く（`padding-block-start` と `padding-block-end`）。
- **ページの中のレイアウトを幅で切り替えるときは、メディアクエリではなくコンテナクエリを使う**（yorozu と同じ）。`<main>` が `container-type: inline-size` を持つ。メディアクエリを使うのは、上の名前付きの条件（幅ではない特性と、トップのメインビジュアルの縦横比）だけ。
- **stylelint**（`.stylelintrc.json`）が `src` の `.css` を見る。設定は sugidama のものが元で、`stylelint-config-standard` に、プロパティのアルファベット順（`stylelint-order`）を足している。garasu で足したのは、`@mixin` と `@custom-media` を知らない at-rule として扱わないこと、CSS Modules の `:global()` を許すこと、クラス名の形（`global.css` は kebab-case で `--modifier` 付きも可、`*.module.css` は camelCase）。`-webkit-backdrop-filter` を書くので `property-no-vendor-prefix` は切ってある。
- 同じセレクターを 2 回書けない（`no-duplicate-selectors`）ので、コンテナクエリの mixin は、そのセレクターの最初のブロックの中に書く。
- mixin が作る宣言には、mixin の `source` を付けている。無いと Vite がビルドのたびに警告を出す。
- **対応ブラウザは `package.json` の `browserslist`。** Chrome・Edge・Firefox・Android の Chrome は最新 1 版（after_works と同じ）、Safari と iOS は 17 以上。Safari だけ広いのは、すりガラスの `backdrop-filter` が Safari 17 では `-webkit-` 付きでしか効かないため。
- `astro.config.mjs` がその一覧から各ブラウザの最も古い版を取り出し、Vite の `build.cssTarget` に渡す。これが無いと、圧縮のときに `-webkit-backdrop-filter` が落ちる（実際に落ちていた）。`css.lightningcss.targets` は圧縮には使われないので、そちらでは効かない。
- `last 3 Safari versions` のような書き方は使わない。27.2、27.1、27.0 のように小さい版を数えるので、古い版まで届かない。Safari の下限を上げるときは `Safari >= 17` と `iOS >= 17` の数字を変える。

## ブランチと公開

- `develop` が既定のブランチ。作業ブランチから `develop` へプルリクエストを出す（squash）。`main` は公開用で、`develop` からのプルリクエストで更新する（merge）。
- `wrangler.jsonc` には `development`（`dev-garasu`）と `production`（`garasu`）の環境があり、トップレベルは `garasu-local`（`--env` なしの deploy が本番に当たらないようにするため）。
- ステージングは `NO_INDEX=true` でビルドし、全ページに `noindex, nofollow` を付ける（`src/utils/meta.ts`）。

### Worker（Basic 認証と 404）

`workers/app.ts` が入口で、中身は `workers/handler.ts`。`@inumberx/cloudflare-workers-basic-auth` の `createWorkerFetch` を使い、yorozu・sugidama・after_works と同じ順で処理する。

1. **Basic 認証。** シークレット `BASIC_AUTH_USER` と `BASIC_AUTH_PASS` の両方があるときだけ有効。片方だけだと 503 で閉じる。設定するのはステージングだけ（`wrangler secret put BASIC_AUTH_USER --env=development`）。
2. **静的ファイル。** GET / HEAD は `ASSETS` へ回す。
3. **404。** `ASSETS` に無いものを受ける。ページの遷移（Accept に `text/html`）にはサイトの 404 ページを 404 で返し、それ以外（画像、スクリプト、古い zip のリンク）にはプレーンな 404 を返す。`/404` を直接開いても 404 にする。

- `assets.run_worker_first` はステージングだけ `true`。静的ファイルも認証の内側に入る。本番は一致するファイルを Worker を通さずに配信するので、**本番にシークレットを設定してもページしか守られない**。本番も守るなら `run_worker_first` を本番にも付ける。
- 環境の `assets` はトップレベルを丸ごと置き換えるので、ステージングは `directory` などを繰り返して書く。
- `not_found_handling` は `"none"`。`"404-page"` にすると `ASSETS` が 404 ページを返し、Worker の 3. を通らない。
- `WorkerEnv`（`workers/handler.ts`）は手で保つ。バインディングやシークレットを足したら、ここにも足す。
- 手元で認証を試すときは `.dev.vars.example` を `.dev.vars` に写して値を入れ、`npm run build` のあと `npx wrangler dev --env=development`。

ワークフローは sugidama・yorozu・after_works と同じ並び。

| ワークフロー | きっかけ | 内容 |
|---|---|---|
| `push.yml` | すべてのブランチへの push | `setup` -> (`lint` / `test`) -> `build`。`lint` は format、stylelint、lint、typecheck の順。`build` はビルドのあと、両環境で `wrangler deploy --dry-run` |
| `deploy.yml` | `develop` / `main` への push | `lint` / `test` -> `npm run deploy-development` / `deploy-production` |
| `automation-release-pr.yml` | `develop` への push | `develop` -> `main` のリリース PR を作り、未リリースの PR を本文に並べる |
| `automation-release-note.yml` | `main` への push | `v{YYYY.MM.DD}-{n}` のタグを切り、リリース PR の本文をリリースノートにする |

`deploy.yml` は、リポジトリのシークレット `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID`、GitHub の Environment `development` と `production` を使う。`.github/dependabot.yml` は、GitHub Actions のメジャー更新を週に 1 本のプルリクエストにまとめる。npm の依存は対象外。

## 規約

- ファイル名・ディレクトリ名は英語 / ローマ字の kebab-case（Astro のコンポーネントとレイアウトは PascalCase）。UI の文言とドキュメントは日本語。
- セミコロンなし、シングルクォート（yorozu・sugidama と同じ）。
