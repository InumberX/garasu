# garasu

ブラウザの中でその場で描かれる 3DCG とシェーダー作品の展示サイト。名前は「硝子」。

- 公開 URL（予定）: `garasu.afterworks.jp`（afterworks のサブドメイン）
- 姉妹プロジェクト: yorozu、sugidama
- リポジトリは公開、ライセンスは MIT。作品のソースも配布する。

## コマンド

```sh
npm run dev      # astro dev
npm run build    # astro build のあと、レイヤーの順序とページのメタ情報を検査し、作品ごとの zip を dist/downloads/ に作る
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
npm run deploy-development  # development の値でビルドして dev-garasu へ
npm run deploy-production   # production の値でビルドして garasu へ
```

Node は `.node-version`（26.13.0）、`package.json` は `>=26.0.0`。yorozu・sugidama・after_works と同じ。

`.npmrc` は `min-release-age=1`（yorozu・sugidama・after_works と同じ）。公開から 1 日経っていない版は、npm が入れない。

oxfmt と oxlint の設定は sugidama のものが元（セミコロンなし、シングルクォート、`printWidth` 100、import の並び）。`.astro` は oxfmt の対象外で、`astro check` が見る。`.astro` には HTML しか書かないので、整形と lint が要るコードはすべて対象に入る。

## 構成

- **Astro の静的出力**を Cloudflare Workers の静的アセットで配信する。Worker（`workers/`）は Basic 認証と 404 だけを受け持つ。サーバー処理も CMS もない。
- **作品はフレームワークを使わない JavaScript**。サイトの枠（一覧、記事）は Astro が HTML にする。
- 言語は日本語（既定、URL に接頭辞なし）と英語（`/en/…`）。「言語」の節を参照。

```
src/
  works/<id>/        1 作品 = 1 ディレクトリ。ディレクトリ名が URL になる
    index.md         作品の情報（src/content.config.ts のスキーマ）と概要の本文
    index.en.md      英語版。訳す項目と概要の本文だけ（無ければ /en には出ない）
    main.js          作品の入口。mount(canvas) を export する
    thumb.jpg        一覧と記事の静止画
  fluid/             サイトの背景（白地のガラスの造形）
  data/tags.ts       タグの語彙
  components/        下の「コンポーネント」を参照
  layouts/           LayoutDefault（サイトのページ）、LayoutPlay（作品の全画面）
  pages/             robots.txt.ts、sitemap.xml.ts と、[...lang]/ の下のルート: index（トップ）、works/index（一覧）、works/[slug]/index（記事）、works/[slug]/play（作品の全画面）、404
  styles/            global.css（トークンと要素の既定）、mixins.css（ガラスの面）、custom-media.css
  utils/             works.ts（作品の取得、静的パス、URL）、work-list.ts（言語ごとの作品の並び）、i18n.ts（言語）、meta.ts（<head> の値）、json-ld.ts（作品の構造化データ）、date.ts（日付の表記）、crawler-files.ts（robots.txt と sitemap.xml の中身）、tag-filter.js
workers/             Worker の入口（app.ts）と、Basic 認証・404 の処理（handler.ts）
scripts/             build-downloads.mjs（zip）、check-layers.mjs（ビルド結果のレイヤーの検査）、check-meta.mjs（ビルド結果のメタ情報の検査）、subset-font.mjs（作品のフォントを使う文字だけに絞る）、outline-glyphs.mjs（作品の文字の輪郭を数値にする）
```

## コンポーネント

after_works・yorozu と同じ 3 層に分ける。どれも `<Name>/index.astro` と `index.module.css`（スタイルが要るときだけ）。

| 層 | 置くもの | 今あるもの |
|---|---|---|
| `components/common/` | サイトに 1 つだけある枠の部品 | `AppHead`（`<head>` の中身）、`GoogleAnalytics`（計測タグ。`AppHead` が置く）、`LayoutHeader`、`LayoutFooter`、`LayoutBackground`（背景の流体の canvas と起動のスクリプト） |
| `components/ui/<種類>/` | 使い回す部品。種類は複数形 | `buttons/`（`BaseButton`、`CircleButton`）、`tags/BaseTag`、`panels/BasePanel`、`cards/WorkCard`、`lists/WorkCardList`、`icons/`（`SvgIcon`、`CircleArrow`）、`typographies/`（`PageTitle`、`SectionTitle`、`SectionLead`、`MonoText`）、`errors/`（`ErrorMessage`、`NotFoundMessage`）、`layouts/`（`LayoutWrapper`、`LayoutMain`、`LayoutPageWrapper`、`LayoutSection`、`LayoutInner`、`LayoutStack`） |
| `components/pages/<画面 ID>/` | その画面だけの部品。ディレクトリ名は画面 ID（下の「画面 ID」） | `GR10_100/`、`GR20_100/`、`GR20_101/`、`GR20_102/` |

- **ルート（`src/pages/*.astro`）は、データの取得とページの組み立てだけを持つ。** レイアウトを選び、枠の部品（`ui/layouts/`）と `components/pages/` の部品を並べる。ルートに HTML の要素やスタイルを直接書かない。
- **見た目を持つものは必ず部品にする。** `global.css` に共通のクラスは置かない（置くのはトークンと、`a`・`img`・`button` などの要素の既定だけ）。
- 部品の見た目の違いは props で選ぶ（`BaseButton` の `variant`・`size`、`PageTitle` の `size`、`MonoText` の `tracking` など）。置き場所や並べ方（余白、位置、幅）は、使う側が外側の要素か、`class` で渡したクラスで決める。`class` で渡すスタイルがどちらに勝つかは、レイヤーで決まる（下の「カスケードレイヤー」）。同じレイヤーの部品どうしでは、**渡してよいのは部品自身が持たないプロパティだけ**。
- **画面の枠は、役割ごとの部品を外から順に重ねて作る**（名前と役割は after_works・yorozu と同じ。`LayoutStack` だけ garasu で足した）。

  | 部品 | 受け持つもの | 置く場所 |
  |---|---|---|
  | `LayoutWrapper` | ページ全体を、画面の高さ以上の 1 列にする（ヘッダー・main・フッター） | `LayoutDefault` |
  | `LayoutMain` | `<main>`。コンテナクエリの基準と、背景の流体の見た目（`data-fluid`） | `LayoutDefault` |
  | `LayoutPageWrapper` | 画面の中身の全体。ヘッダーの下とフッターの上の余白。ヘッダーまで届く画面は `isTopNoSpace` | 各ルート |
  | `LayoutSection` | 画面の 1 つの帯の、上下の余白。`topSpace` と `bottomSpace` を `none`・`small`（40〜72px）・`medium`（64〜96px）・`large`（64〜128px）から選ぶ。タグは `as`（既定は `section`） | ルートか、画面の部品 |
  | `LayoutInner` | 幅と左右の余白。`size` を `small`・`medium`・`large` から選ぶ | 帯の中 |
  | `LayoutStack` | 縦に並ぶブロックの間隔。`gap` を `medium`・`large` から選ぶ。1 列の grid | 幅の中 |

  ```astro
  <LayoutDefault>
    <LayoutPageWrapper>
      <LayoutSection>
        <LayoutInner>
          <LayoutStack>…</LayoutStack>
        </LayoutInner>
      </LayoutSection>
    </LayoutPageWrapper>
  </LayoutDefault>
  ```

  帯の上下の余白や幅を、部品の中で自前に書かない。例外はトップのメインビジュアル（`GR10_100/TopHero`）だけで、背景の流体の位置に合わせて高さと余白を決めている。
- **幅を決めて中央に寄せるのは `ui/layouts/LayoutInner`**（`size` は `large` = ページの幅、`medium` = 記事の幅、`small` = 文章の幅。名前は after_works と同じ）。ヘッダー、フッター、各画面の枠が使う。部品の中で `max-width` と `margin-inline: auto` を自前で書かない。
- `BaseButton` は `href` があればリンク、無ければボタン。すでにリンクの中にある見た目だけのボタンは `as="span"`。`BaseTag` は `href` があればリンク、無ければ `aria-pressed` を持つ切り替えボタン。
- レイアウト（`src/layouts/`）は `<html>` から始まるページ全体の枠。`LayoutDefault` はヘッダー・フッター・背景の流体・クライアントルーターを持つ。`LayoutPlay` はどれも持たず、暗い背景だけ。`<head>` はどちらも `AppHead` に任せる。

## 画面 ID

yorozu（`YZ`）・sugidama（`SG`）と同じ書式。接頭辞は **`GR`**、形式は `GR<カテゴリ 2 桁>_<画面 3 桁>`。十の位がカテゴリ（`10` = 共通 / トップ、`20` = 作品）、下 3 桁がカテゴリの中の画面で、`100` から始めて関連する画面を `101`、`102` と増やす。

| 画面 ID | ルート | 画面 | ルートのファイル |
|---|---|---|---|
| `GR10_100` | `/` | トップ | `src/pages/[...lang]/index.astro` |
| `GR20_100` | `/works` | 作品一覧 | `src/pages/[...lang]/works/index.astro` |
| `GR20_101` | `/works/<id>` | 作品の記事 | `src/pages/[...lang]/works/[slug]/index.astro` |
| `GR20_102` | `/works/<id>/play` | 作品の全画面表示 | `src/pages/[...lang]/works/[slug]/play.astro` |

- 画面だけの部品は `src/components/pages/<画面 ID>/` に置く。
- **ルートのファイル名は画面 ID にしない。** Astro はファイルの場所を URL にするので、yorozu のように `routes/<画面 ID>/` には置けない。対応は上の表で引く。
- 404 には画面 ID を振らない（yorozu・sugidama と同じ）。`src/pages/[...lang]/404.astro` が `ui/errors/NotFoundMessage`（文言とボタン。枠は `ErrorMessage`）を使う。
- ルートは英語では `/en` が前に付く（`/en/works/<id>`）。
- 画面を足すときは、この表に行を足してから部品のディレクトリを作る。

## ファイルの分け方

**`.astro` には HTML だけを書く。CSS とスクリプトは別のファイルに置く**（after_works の `index.tsx` と `index.module.css` の分け方に揃えている）。

| 中身 | 置き場所 | 読み込み方 |
|---|---|---|
| HTML | `index.astro` | — |
| CSS | 同じ場所の `index.module.css`（CSS Modules）。全体を `@layer` で囲む | 先頭の `---` の中で `import styles from './index.module.css'`、`class={styles.BaseButton}` |
| ブラウザで動く TS | 同じ場所の `.ts`（`TagFilter/filter.ts`、`PlayStage/play.ts`、`LayoutBackground/background.ts`） | `<script>import './filter.ts'</script>` |
| ビルド時に動く TS | `src/utils/` の関数 | 先頭の `---` の中で import して呼ぶ。`---` の中に残すのは、import・props の受け取り・関数の呼び出しだけ |

- **`.astro` に `<style>` を書かない。** `<script>` の中身は import の 1 行だけにする。
- **`src/pages/` にはルートだけを置く**（`.astro` のページと、`robots.txt.ts`・`sitemap.xml.ts` のエンドポイント）。Astro は `src/pages/` の `.ts` をエンドポイントとして公開するので、スクリプトやスタイルを置くと URL になる（どうしても置くなら、名前を `_` で始める）。
- CSS Modules のクラス名は after_works と同じ BEM ベースの形にする。ブロックはコンポーネント名そのまま（`.BaseButton`）、要素は `Block__camelCase`（`.WorkCard__title`）、修飾は `Block--camelCase`（`.BaseButton--primary`）。修飾はブロックと重ねたセレクター（`.BaseButton.BaseButton--primary`）で書き、テンプレートでは `styles.BaseButton`、`styles.WorkCard__title`、`styles['BaseButton--primary']`、props からは ``styles[`PageTitle--${size}`]`` と読む。要素の要素（`Block__a__b`）は作らず、`Block__item--link` のように要素に修飾を付けるか、別のブロックに分ける。stylelint が形を検査する。
- CSS のプロパティは論理プロパティで書く（`width` → `inline-size`、`height` → `block-size`、`top` → `inset-block-start`、`padding-left` → `padding-inline-start`、`padding: 0 24px` → `padding-block: 0` と `padding-inline: 24px`、`text-align: left` → `start`、`100vh` → `100vb`）。四辺とも同じ値の `padding: 24px` や `inset: 0` はそのままでよい。`transform`・`translate`・`object-position`・`background-position` と、クエリの `width` は物理のまま。物理プロパティと `vw` / `vh` 系の単位は stylelint が止める（`property-disallowed-list` ほか）。
- **`z-index` は、ほかのコンポーネントとの重なりを決めるものだけ変数にする。** `global.css` の `:root` に `--z-index-*` で定義し（今は `--z-index-background` = -1 と `--z-index-header` = 10000。ヘッダーの値は after_works・yorozu・sugidama と同じで、足すときも after_works の `z-index.css` の値に合わせる: フッター 5000、ヘッダーの中の部品は 10100 から 100 刻み、モーダルの背景 20000、モーダル 21000）、`z-index: var(--z-index-header)` と書く。重なりの順序が 1 か所で読めるようにするため。1 や 2 のように、そのコンポーネントの中の部品の順序だけを決めるものは、数値を直接書いてよい。
- 複数のクラスを付けるときは `class:list={[styles.BaseButton, styles['BaseButton--primary']]}`。
- 要素は `.WorkCard img` のように、モジュールのクラスの子孫として書く（要素だけのセレクターはサイト全体に効いてしまう）。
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

`src/works/<id>/` を作り、`index.md`・`main.js`・`thumb.jpg` を置く。英語でも出すなら `index.en.md` を足す（`title`・`summary`・`techniques`・`controls`・`thumbAlt` と概要の本文。日付・タグ・仕様・画像は `index.md` のものを使う）。一覧・記事・全画面ページ・zip は自動で増える。

- `main.js` は `export const mount = (canvas, options) => ({ dispose }) | null` を持つ。canvas は親要素の大きさに合わせて描く。WebGL2 が使えないときは `null` を返す。
- 全画面ページは `options.bottomInset` に、下端でボタンに覆われる高さ（CSS px）を渡す。ポインターで触る物を置く作品は、その帯を避ける（SPECTRUM が例）。zip の単体版は options を渡さない。
- ポインターのイベントは canvas で受ける（親要素では受けない）。全画面ページでは、親要素に記事へ戻るリンクと全画面ボタンも入っているので、親で受けるとそれらを押したときに作品も反応する。`setPointerCapture` を親に掛けると、それらのクリックが届かなくなる。
- 作品はそのディレクトリだけで完結させる（サイトのコードを import しない）。zip にして配るため。
- 番号（No.001）は公開日の古い順に自動で振る。
- タグは `src/data/tags.ts` の語彙から選ぶ。語彙にない値はビルドが失敗する。新しいタグは先に語彙へ足す。
- ソースを配れない作品は `source: false` にする。zip も「ソースを見る」も出ない。
- 他人のコードを使ったら `THIRD_PARTY_NOTICES.md` に著作権表記を足す（zip に同梱される）。
- フォントを使う作品は、使う文字だけに絞ったフォントを、data URL の文字列として `font.js` に入れる（zip は作品のスクリプトしか写さず、単体版も 1 ファイルで動かすため）。作品のディレクトリの `font.config.json` に元のフォントの URL と、`allCharacters()` を export するモジュールを書き、`node scripts/subset-font.mjs <id>` で作る。文章を変えたら作り直す（`font.js` の `CHARACTERS` と文章が食い違うと、作品のテストが落ちる）。フォントのライセンスは `THIRD_PARTY_NOTICES.md` に全文を入れる。YUGAMI が例。
- 文字の形だけが要る作品（立体にするなど）は、フォントの代わりに輪郭を `outlines.js` に入れる。`font.config.json` は上と同じ書き方で、`node scripts/outline-glyphs.mjs <id>` で作る。ITTEN が例。

## ページの役割

| ページ | 役割 |
|---|---|
| `/` | 流体のメインビジュアル、新しい作品 6 点、一覧へのボタン（作品の上と下） |
| `/works` | 全作品。タグで絞り込む |
| `/works/<id>` | 記事。静止画、概要、技法、操作、仕様、前後の作品 |
| `/works/<id>/play` | 作品そのもの。記事から新しいタブで開く。`noindex`、canonical は記事 |

- 記事ページは作品の WebGL を読み込まない。作品のコードと three.js は `/play` を開いたときだけ読まれる。
- 絞り込みはタグだけ。複数選べて、選んだタグを**すべて**持つ作品が残る。状態は URL に持つ（`/works?tag=glass&tag=particles`）。ロジックは `src/utils/tag-filter.js`（DOM に触らない。`tests/utils/tag-filter.test.ts`）。
- ページネーションはない。全件を出し、`PAGE_SIZE`（24）を超えた分は「さらに表示」で足す。

## 言語

日本語が既定で URL に接頭辞が無く、英語は `/en/…`。yorozu・sugidama と同じ形。

- **ルート**: ページは `src/pages/[...lang]/` の下に 1 つずつあり、`getStaticPaths` が日本語（`lang` なし）と英語（`en`）の両方を作る（`getLangPaths()`、作品のページは `getArticlePaths()` / `getPlayPaths()`）。ページを言語ごとに複製しない。
- **言語の判定**: ルートは `fromLangParam(Astro.params.lang)`、部品は `getLangFromPathname(Astro.url.pathname)` で求める。props で `lang` を配らない。`<html lang>` もレイアウトがこれで付ける。
- **文言**: i18next などは使わない。sugidama と同じく、部品の隣の `messages.ts` に `defineMessages({ ja: {…}, en: {…} })` で書き、`MESSAGES[lang]` で読む。日本語が形を決め、英語のキーが欠けても余っても型エラーになる。差し込みのある文言は関数にする（`(title: string) => …`）。ページのタイトルと説明は、その画面の部品の `messages.ts` に置く（一覧は `WorksHead`、記事の見出しは `WorkSection`）。サイト共通のタイトルと説明は `src/utils/meta.ts` の `SITE_INFO`。
- **リンク**: サイト内のリンクは `toLangPath(lang, '/works')` か `articleUrl(lang, id)` / `playUrl(lang, id)` で作る。日本語では何も付かず、英語では `/en` が付く。パスを文字列で直接書かない。
- **言語の切り替え**: ヘッダーの `JA` / `EN`。同じページのもう一方の言語へ行く（`switchLangPath()`）。作品一覧では、選んでいるタグも引き継ぐ（`TagFilter/filter.ts` がリンクに付ける）。リンクに `aria-label` は付けない（見えている文字と名前が食い違うため。読み方は `lang` 属性に任せる）。英語版の無い作品の記事では、英語の作品一覧へ行く（`LayoutDefault` の `otherLangPath`）。
- **作品**: 英語の一覧・記事・全画面ページに出るのは `index.en.md` のある作品だけ。作品の番号（No.001）は言語によらず同じ。zip とソースへのリンクは共通で、zip には説明を `README.md`（日本語）と `README.en.md`（英語）の両方で入れる（`scripts/build-downloads.mjs`）。
- **404**: `404.html` と `en/404.html` ができ、Worker が URL の言語のものを返す（`/en` の下なら英語）。
- **hreflang**: 両方の言語にあるページは、`<link rel="alternate" hreflang>` で `ja`・`en`・`x-default`（日本語）を名乗る（`getPageMeta()` の `alternates`）。もう一方の言語に無いページ（英語版の無い作品の記事、404）と、noindex の全画面ページには出さない。
- 404 の言語の切り替えは、もう一方の言語のトップへ行く。
- **`robots.txt` と `sitemap.xml`**: ビルドが作る（`src/pages/robots.txt.ts`・`sitemap.xml.ts`、中身は `src/utils/crawler-files.ts`）。`robots.txt` は `NO_INDEX` が `true` の環境（ステージング、ローカル）では全体を `Disallow` にする。サイトマップには、トップと作品一覧を両方の言語で、記事をその言語の版がある分だけ載せる（`lastmod` は `updatedAt`、無ければ公開日。公開後に作品を直したら、`index.md` に `updatedAt` を書く）。全画面ページは noindex なので載せない。
- トップの題字「硝子」は英語でもそのまま（`lang="ja"` を付ける）。

## 背景の流体

`src/fluid/fluid.js` の `createFluid(canvas)`。`components/common/LayoutBackground` の canvas（`transition:persist`）に描く。起動するのは同じ場所の `background.ts`。

- **ページ遷移をまたいで残す。** `<ClientRouter />` が中身だけを差し替え、`transition:persist` の canvas はそのまま引き継がれる。WebGL の状態もアニメーションも途切れない。
- 見た目は 2 つあり、その間を補間する。`hero`（トップ。造形が横長の画面では右、縦長では上に寄る）と `ambient`（それ以外。拡大して中央に置き、淡くする）。ページは `<main data-fluid>` で選ぶ（`LayoutDefault` の `fluid` プロパティ。`ui/layouts/LayoutMain` が属性を付ける）。トップではスクロール量でも `ambient` へ寄る。
- three.js は、ページの表示が終わってから動的 import で読む。
- **ルーターはモジュールスクリプトを再実行しない。** ページ固有の初期化は `astro:page-load` に掛ける（`components/pages/GR20_100/TagFilter/filter.ts` の絞り込みが例）。流体の見た目の切り替えは `astro:after-swap`。
- `prefers-reduced-motion` では時間を進めず、大きさか見た目が変わったときだけ描く。`ambient` では解像度を落とし、1 フレームおきに描く。フレームが間に合わないときは解像度を段階的に下げる。

## デザイン

- **デザインの正は claude.ai のアーティファクト「garasu — デザイン案の比較」の C 案（白い硝子）。** PC 幅とスマホ幅のそれぞれに、トップ・作品一覧・記事・全画面の 4 枚がある。
- **リセットは ress 6**（npm の `ress`。sugidama・after_works と同じ版）。`global.css` の先頭で `reset` レイヤーに入れて読み込む。作品の全画面ページ（`/play`）も `global.css` を読むので同じリセットが効き、zip の単体 HTML には `scripts/build-downloads.mjs` が同じ ress を `reset` レイヤーで埋め込む。サイト自身のスタイルは後ろのレイヤーにあるので、詳細度や順序によらず ress に勝つ（「カスケードレイヤー」）。ress が消すフォーカスの輪郭は `:focus-visible` で戻し、`[hidden]` は `display` を持つ要素でも隠れるよう `!important` で指定している。リンクの色と下線は ress が触らないので、`global.css` で外している。
- 白ベース。書体は題名に明朝（Shippori Mincho）、番号と技法に等幅（IBM Plex Mono）、本文にゴシック（Zen Kaku Gothic New）。`@fontsource` から自前で配信する。
- **読むものと押せるものを、形と影で分ける（色では分けない）。** 2 つの面は `src/styles/mixins.css` の mixin で、部品が自分の CSS Modules に取り込む。

  | 種類 | 見た目 | mixin | 使っている部品 |
  |---|---|---|---|
  | 読むもの | 四角いすりガラスの板。落ち影なし | `getSurfacePlate` | `BasePanel`（本文用は `variant="text"`） |
  | 押せるもの | 落ち影があり浮いている。ホバーで上がり、押すと沈む | `getSurfaceLift` | `BaseButton`、`CircleButton`、`BaseTag`、`WorkCard`、記事の静止画の枠、前後の作品 |
  | 主要なボタン | より白く、影が大きい | — | `BaseButton` の `variant="primary"` |
  | 選択中のタグ | 影が消えて沈んでいる | — | `BaseTag` の `pressed` |

- 行の高さは `global.css` の `body` の `1.6` を継承する（`html` は `1`。sugidama・after_works と同じ）。部品で `line-height` を書くのは、見出し（`PageTitle`・`SectionTitle` の `1.2`）と、何行も続く本文の部品（`SectionLead`、フッターの説明文（`LayoutFooter`）、記事の要約（`WorkHead`）・概要（`WorkSection`）・技法の説明（`WorkTechniques`）。`var(--line-height-text)`、1.8）だけ。本文の行間を変えるときは `--line-height-text` を直す。
- 文字の大きさは `font-size` を直接書かず、`@mixin getFontSize 14;` か `getClampRem` で書く。文字の太さは `var(--font-weight-regular)` などの変数で書く（after_works と同じ）。
- ボタンとタグの高さは、上下の padding と、継承した行の高さで決める（yorozu・sugidama・after_works と同じ）。`min-block-size` は最低の高さ（40px）の下限としてだけ使う。
- **ヘッダーは画面の上に追従する**（`LayoutHeader` の `position: sticky`）。リンクは `Home` と `Works`、その右に言語の切り替え。
  - ページが下を通るので、ヘッダーの面だけ、ほかのガラスより濃くしている。
  - ページ内リンクの行き先がヘッダーに隠れないよう、`global.css` の `html` に `scroll-padding-block-start: 96px` を入れている。ヘッダーの最大の高さ（上の余白 24px + 本体 56px）に 16px を足した値なので、ヘッダーの高さを変えたら一緒に直す。
  - 320px の画面でも 1 行に収まるよう、余白の小さい側の値（`getClampPx` の 1 つ目）を詰めてある。広げると 320px ではみ出して、ページに横スクロールが出る。

## アイコンと OGP

`public/` に置く。`components/common/AppHead` が読み、両方のレイアウトが使う。

| ファイル | 用途 |
|---|---|
| `favicon.ico` | タブ用。16・24・32・48・64px。角をわずかに丸め、白いタブでも輪郭が残るよう薄い縁の線を 1 本入れてある |
| `apple-icon.png` | 180px。四角いっぱいで不透明（iOS が角を丸める） |
| `android-icon-192.png`、`android-icon-512.png` | `manifest.webmanifest` の `any`。角を丸めてある |
| `android-icon-maskable-512.png` | 同じく `maskable`。四角いっぱいで不透明 |
| `manifest.webmanifest` | 名前、色、上の 3 つのアイコン |
| `assets/img/img-ogp.jpg`、`img-ogp-en.jpg` | 1200×630。サイト全体の OGP 画像（日本語、英語） |

- **アイコンは、サイトの背景の流体を実際に描画した画像。** 四角の全体をガラスの表面に見立て、中に形を置かない。描いた図（つやのある玉、斜めの反射の板など）はサイトの淡い透明感と結びつかず、採らなかった。
- 元の画像は `design/icon-source.png`（1024px）。`src/fluid/fluid.js` を、正方形の canvas・視点のずらしなし・造形の拡大 3 倍・時刻 12・カメラの位置 (0.6, 0.2) で描いたもの。すべてのアイコンはこれを縮めて作る（縮小は sharp の lanczos3）。
- 実写の画像なので `favicon.svg` はない（yorozu にはある）。
- 淡い画像なので、16px では「淡い色の四角」に見える。ガラスの質感が分かるのは 32px 以上。
- OGP 画像は、同じ流体を描画した画像に、サイトと同じ書体で文字を重ねたもの。英語版は説明の 2 行だけが英語で、題字の「硝子」はそのまま。
- **ページごとの OGP**: 記事ページは作品の静止画（`thumb`）、それ以外はページの言語の OGP 画像（`src/utils/meta.ts` の `SITE_INFO`）。`twitter:card` は常に `summary_large_image`。`og:type` は既定が `website` で、作品の記事だけ `article` にする（ルートが `ogType` を渡す）。全画面ページは `og:url` が記事を指すので、同じく `article`。
- **構造化データ**: 作品の記事に `CreativeWork` の JSON-LD を出す（`components/pages/GR20_101/WorkJsonLd`、中身は `src/utils/json-ld.ts`）。作品の情報から作るので、作品を足せば自動で出る。
- `scripts/check-meta.mjs`（`npm run build` の途中で走る）が、ビルド結果の全ページの `og:type` と構造化データを検査する。画面に出ない情報なので、抜けても見た目では気づけないため。
- OGP 画像を差し替えるときは、ファイル名を変える。SNS は画像の URL で覚えているので、同じ名前のままだと古い画像が出続ける。

## カスケードレイヤー

after_works と同じ名前と順序。弱い方から順に:

```
reset, lib, base, component-ui-primitive, component-ui-low, component-ui-middle, component-ui-high, component-common, component-page, util
```

**CSS Modules は、必ず全体を `@layer` で囲む。** どのレイヤーかは置き場所で決まる。

| 置き場所 | レイヤー |
|---|---|
| ress | `reset` |
| `src/styles/global.css` の規則、`src/layouts/` | `base` |
| `components/ui/` の単純な部品（buttons、tags、panels、icons、typographies、layouts、cards） | `component-ui-low` |
| `components/ui/` の、ほかの部品を並べる部品（`lists/`、`errors/`） | `component-ui-middle` |
| `components/common/` | `component-common` |
| `components/pages/` | `component-page` |

`lib`（外部のスタイル）、`component-ui-primitive`、`component-ui-high`、`util` は、今は使っていない。

- 後ろのレイヤーほど強い。**画面の部品（`component-page`）が `class` で渡したスタイルは、`ui` の部品自身のスタイルに、詳細度や読み込み順によらず勝つ。** 同じレイヤーの部品どうし（`ui` の部品が `ui` の部品に渡す場合）は、これまでどおり、相手が持たないプロパティだけを渡す。
- **順序の宣言（`@layer reset, lib, …;`）は、どの CSS ファイルにも書かない。** `postcss.config.mjs` の `LAYERS` が元で、同じファイルのプラグインが、すべてのスタイルシートの先頭に宣言を足す。ビルドは CSS を複数のファイルと `<style>` に分け、ページによって読む順番が違う。レイヤーの順序は最初に名前が出た場所で決まるので、どのスタイルシートも、使う前に全部の名前を順に宣言しておく必要がある。
- 検査は 2 つ。`tests/styles/layers.test.ts` は、各 CSS Modules が置き場所に合うレイヤーで囲まれていることを見る。`scripts/check-layers.mjs`（`npm run build` の途中で走る）は、ビルド結果のすべてのスタイルシートが、全レイヤーを正しい順序で宣言していることを見る。
- `[hidden]` の `!important` は `base` にある。`!important` 付きの宣言は、通常の宣言にレイヤーによらず勝つ。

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
  | `@mixin getSurfacePlate;` / `@mixin getSurfaceLift;` | ガラスの 2 つの面（`src/styles/mixins.css` に CSS で定義。ほかは `postcss.config.mjs` で計算） |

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

- **CSS に書く px の数値は偶数にする**（`13px` ではなく `12px`、`1px` の線は `2px`）。`getClampPx` / `getClampRem` / `getFontSize` に渡す数値も同じ。角を丸ごと丸めるときは `999px` ではなく `calc(infinity * 1px)` と書く。`tests/styles/px-values.test.ts` が検査する。
- **幅で変わる大きさは `clamp()` を手で書かず、`getClampPx` / `getClampRem` を使う。** 値が 2 つある指定は分けて書く（`padding-block-start` と `padding-block-end`）。
- **ページの中のレイアウトを幅で切り替えるときは、メディアクエリではなくコンテナクエリを使う**（yorozu と同じ）。`ui/layouts/LayoutMain` の `<main>` が `container-type: inline-size` を持つ。メディアクエリを使うのは、上の名前付きの条件（幅ではない特性と、トップのメインビジュアルの縦横比）だけ。
- **stylelint**（`.stylelintrc.json`）が `src` の `.css` を見る。設定は sugidama のものが元で、`stylelint-config-standard` に、プロパティのアルファベット順（`stylelint-order`）を足している。garasu で足したのは、`@mixin`・`@define-mixin`・`@custom-media` を知らない at-rule として扱わないこと、CSS Modules の `:global()` を許すこと、クラス名の形（`*.module.css` は BEM ベース）、物理プロパティ・物理の値・`vw` / `vh` 系の単位の禁止。mixin を定義する `mixins.css` だけ、ネストの検査を 2 つ切ってある。`-webkit-backdrop-filter` を書くので `property-no-vendor-prefix` は切ってある。
- 同じセレクターを 2 回書けない（`no-duplicate-selectors`）ので、コンテナクエリの mixin は、そのセレクターの最初のブロックの中に書く。
- mixin が作る宣言には、mixin の `source` を付けている。無いと Vite がビルドのたびに警告を出す。
- **対応ブラウザは `package.json` の `browserslist`。** Chrome・Edge・Firefox・Android の Chrome は最新 1 版（after_works と同じ）、Safari と iOS は 17 以上。Safari だけ広いのは、すりガラスの `backdrop-filter` が Safari 17 では `-webkit-` 付きでしか効かないため。
- `astro.config.mjs` がその一覧から各ブラウザの最も古い版を取り出し、Vite の `build.cssTarget` に渡す。これが無いと、圧縮のときに `-webkit-backdrop-filter` が落ちる（実際に落ちていた）。`css.lightningcss.targets` は圧縮には使われないので、そちらでは効かない。
- `last 3 Safari versions` のような書き方は使わない。27.2、27.1、27.0 のように小さい版を数えるので、古い版まで届かない。Safari の下限を上げるときは `Safari >= 17` と `iOS >= 17` の数字を変える。

## ブランチと公開

- `develop` が既定のブランチ。作業ブランチから `develop` へプルリクエストを出す（squash）。`main` は公開用で、`develop` からのプルリクエストで更新する（merge）。
- `wrangler.jsonc` には `development`（`dev-garasu`）と `production`（`garasu`）の環境があり、トップレベルは `garasu-local`（`--env` なしの deploy が本番に当たらないようにするため）。
- 環境ごとの値（`SITE_URL`・`SITE_NAME`・`NO_INDEX`・`GOOGLE_ANALYTICS_ID`）は、sugidama と同じく `wrangler.jsonc` の各環境の `vars` に書く。GitHub の Variables は使わない。サイトは静的なので、Worker ではなくビルドが読む: `npm run deploy-*` が `DEPLOY_ENV` で環境を指定し、`site-env.mjs` が `wrangler.jsonc` からその環境の値を取り出して、`astro.config.mjs` が `site` と `process.env` に入れる（`src/utils/meta.ts` が読む）。`DEPLOY_ENV` なしのビルド（`npm run build`、`npm run dev`、CI の build ジョブ）は `site-env.mjs` のローカルの値（`http://localhost:4321`、`garasu(development)`、noindex）になる。
- `vars` は公開される値だけにする（このリポジトリは公開で、Cloudflare の画面にも平文で出る）。隠す値は Worker のシークレット（`wrangler secret put`）にする。`vars` は環境に引き継がれないので、値を足すときは `site-env.mjs` の `SITE_ENV_KEYS` と両方の環境に足す。`tests/workers/wrangler.test.ts` が、両方の環境に全部の値があること、認証情報らしい名前のキーが無いこと、ステージングだけが noindex であることを確かめる。
- Google Analytics（GA4）は他のプロジェクトと同じく gtag.js で読む（`components/common/GoogleAnalytics`）。測定 ID はステージングと本番で別で、ローカルのビルドには無いのでタグ自体が出ない。クライアントルーターはページを読み直さないので、最初のページは `config` が、そのあとの遷移は `astro:page-load` のたびに `page_view` を送る。GA4 側の拡張計測「ブラウザの履歴イベントに基づくページの変更」は、遷移を二重に数えるので切っておく。
- ステージングは `NO_INDEX` が `true` で、全ページに `noindex, nofollow` が付き、タイトルのサイト名が `garasu(Staging)` になる。GitHub に設定が要るのは Secrets の `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` だけ。

### Worker（Basic 認証と 404）

`workers/app.ts` が入口で、中身は `workers/handler.ts`。`@inumberx/cloudflare-workers-basic-auth` の `createWorkerFetch` を使い、yorozu・sugidama・after_works と同じ順で処理する。

1. **Basic 認証。** シークレット `BASIC_AUTH_USER` と `BASIC_AUTH_PASS` の両方があるときだけ有効。片方だけだと 503 で閉じる。設定するのはステージングだけ（`wrangler secret put BASIC_AUTH_USER --env=development`）。
2. **静的ファイル。** GET / HEAD は `ASSETS` へ回す。
3. **404。** `ASSETS` に無いものを受ける。ページの遷移（Accept に `text/html`）にはサイトの 404 ページを 404 で返し、それ以外（画像、スクリプト、古い zip のリンク）にはプレーンな 404 を返す。`/404` を直接開いても 404 にする。

- `assets.run_worker_first` はステージングだけ `true`。静的ファイルも認証の内側に入る。本番は一致するファイルを Worker を通さずに配信するので、**本番にシークレットを設定してもページしか守られない**。本番も守るなら `run_worker_first` を本番にも付ける。
- 環境の `assets` はトップレベルを丸ごと置き換えるので、ステージングは `directory` などを繰り返して書く。
- `workers_dev` は `false`（yorozu・sugidama と同じ）。Worker には `*.workers.dev` から届かず、Cloudflare で割り当てたカスタムドメインだけが入口になる。
- `not_found_handling` は `"none"`。`"404-page"` にすると `ASSETS` が 404 ページを返し、Worker の 3. を通らない。
- `WorkerEnv`（`workers/handler.ts`）は手で保つ。バインディングやシークレットを足したら、ここにも足す。
- 手元で認証を試すときは `.dev.vars.example` を `.dev.vars` に写して値を入れ、`npm run build` のあと `npx wrangler dev --env=development`。

ワークフローは sugidama・yorozu・after_works と同じ並び。

| ワークフロー | きっかけ | 内容 |
|---|---|---|
| `push.yml` | すべてのブランチへの push | `setup` -> (`lint` / `test`) -> `build`。`lint` は format、stylelint、lint、typecheck の順。`build` はビルドのあと、両環境で `wrangler deploy --dry-run` |
| `deploy.yml` | `develop` / `main` への push | `lint` / `test` -> `npm run deploy-development` / `deploy-production` |
| `automation-release-pr.yml` | `develop` への push | `develop` -> `main` のリリース PR を作り、未リリースの PR を本文に並べる |
| `automation-release-note.yml` | `main` への push | `v{YYYY.MM.DD}-{n}` のタグを切り、リリース PR の本文に各 PR のタイトルを足してリリースノートにする |

`deploy.yml` は、リポジトリのシークレット `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID`、GitHub の Environment `development` と `production` を使う。`.github/dependabot.yml` は、GitHub Actions のメジャー更新を週に 1 本のプルリクエストにまとめる。npm の依存は対象外。

## 規約

- ファイル名・ディレクトリ名は英語 / ローマ字の kebab-case（Astro のコンポーネントとレイアウトは PascalCase）。UI の文言は日本語と英語（「言語」の節）、ドキュメントは日本語。
- セミコロンなし、シングルクォート（yorozu・sugidama と同じ）。
- **型は `interface` ではなく `type` で書く**（`.astro` の `Props` も `type Props = { … }`）。`.ts` は oxlint の `typescript/consistent-type-definitions` が検査する。`declare module` の中など、宣言のマージが要るところだけ `interface` を使う。
