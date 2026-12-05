import { build } from 'esbuild'
import { strToU8, zipSync } from 'fflate'
// Writes dist/downloads/<work>.zip for every work whose source is distributed.
//
// Each zip holds the work's own files, a standalone index.html (the piece and three.js in one
// file, which opens from disk without a server), and the licences. Runs after `astro build`.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const worksDir = join(root, 'src/works')
const outDir = join(root, 'dist/downloads')

// The same reset the site uses, inlined so the standalone page needs no other file. It goes in
// a cascade layer, as on the site, so the page's own rules win over it.
const ress = readFileSync(join(root, 'node_modules/ress/dist/ress.min.css'), 'utf8').trim()

const frontmatter = (markdown) => markdown.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
const field = (yaml, name) => yaml.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'))?.[1].trim()

const standalone = async (dir, title) => {
  const result = await build({
    stdin: {
      contents: `import { mount } from './main.js'\nmount(document.getElementById('work'))\n`,
      resolveDir: dir,
    },
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false,
    legalComments: 'none',
  })
  const script = result.outputFiles[0].text.replaceAll('</script', '<\\/script')
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>@layer reset{${ress}}</style>
<style>html,body{height:100%;background:#06080b}main{position:relative;height:100%;overflow:hidden;touch-action:none}canvas{position:absolute;inset:0;width:100%;height:100%;display:block}</style>
</head>
<body>
<main><canvas id="work"></canvas></main>
<script>${script}</script>
</body>
</html>
`
}

// The zip is the same for both languages of the site, so it carries the note in both:
// README.md in Japanese and README.en.md in English, as a work's index.md and index.en.md are.
const SITE = 'https://garasu.afterworks.jp'

const readme = (id, title) => `# ${title}

English: README.en.md

garasu (${SITE}/works/${id}) の作品「${title}」のソース一式です。

- index.html … 開くだけで動く単体版（作品、three.js、リセット用の ress.css を 1 ファイルにまとめたもの）
- src/ … 作品のソース。main.js の mount(canvas) が入口で、canvas は親要素の大きさに合わせて描画されます
- LICENSE … このソースのライセンス（MIT）
- THIRD_PARTY_NOTICES.md、LICENSE.three.txt、LICENSE.ress.md … 利用しているコードのライセンス

src/ のファイルを自分のプロジェクトで使うときは、three.js (npm の three) を入れてください。
`

// `hasPage` is whether the work has an English article to point at; without one the note
// points at the Japanese article.
const readmeEn = (id, title, hasPage) => `# ${title}

日本語: README.md

The complete source of "${title}", a work on garasu (${SITE}${hasPage ? '/en' : ''}/works/${id}).

- index.html … a standalone version that runs when you open it (the work, three.js and the ress.css reset in one file)
- src/ … the source of the work. mount(canvas) in main.js is the entry point, and the canvas is drawn to the size of its parent element
- LICENSE … the licence of this source (MIT)
- THIRD_PARTY_NOTICES.md, LICENSE.three.txt, LICENSE.ress.md … the licences of the code it uses

To use the files in src/ in your own project, install three.js (three on npm).
`

mkdirSync(outDir, { recursive: true })

for (const id of readdirSync(worksDir)) {
  const dir = join(worksDir, id)
  if (!statSync(dir).isDirectory()) continue
  const yaml = frontmatter(readFileSync(join(dir, 'index.md'), 'utf8'))
  if (field(yaml, 'source') === 'false' || field(yaml, 'draft') === 'true') continue
  const title = field(yaml, 'title') ?? id
  // The English version of the work, if it has one: its title, and its article on the site.
  const enPath = join(dir, 'index.en.md')
  const hasEn = existsSync(enPath)
  const titleEn = (hasEn && field(frontmatter(readFileSync(enPath, 'utf8')), 'title')) || title

  const files = {
    'index.html': strToU8(await standalone(dir, title)),
    'README.md': strToU8(readme(id, title)),
    'README.en.md': strToU8(readmeEn(id, titleEn, hasEn)),
    LICENSE: readFileSync(join(root, 'LICENSE')),
    'THIRD_PARTY_NOTICES.md': readFileSync(join(root, 'THIRD_PARTY_NOTICES.md')),
    'LICENSE.three.txt': readFileSync(join(root, 'node_modules/three/LICENSE')),
    'LICENSE.ress.md': readFileSync(join(root, 'node_modules/ress/LICENSE.md')),
  }
  // The work's code, not the site's page about it: scripts and shaders only.
  for (const name of readdirSync(dir)) {
    if (/\.(js|mjs|glsl|json)$/.test(name)) files[`src/${name}`] = readFileSync(join(dir, name))
  }

  const zip = zipSync(
    Object.fromEntries(Object.entries(files).map(([name, data]) => [`${id}/${name}`, data]))
  )
  writeFileSync(join(outDir, `${id}.zip`), zip)
  console.log(
    `downloads/${id}.zip ${(zip.length / 1024).toFixed(0)} KB (${Object.keys(files).length} files)`
  )
}
