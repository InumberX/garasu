// Fails the build if a built page lacks the metadata nobody would miss on screen: the og:type,
// and the structured data of a work's article. The unit tests cover the functions that make the
// values; this checks that every page really carries them.
import { readFileSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist', import.meta.url))

const ARTICLE = /^(en\/)?works\/[^/]+\.html$/
const PLAY = /^(en\/)?works\/[^/]+\/play\.html$/

const getAttribute = (html, pattern) => html.match(pattern)?.[1]

const getProblems = (page, html) => {
  const problems = []
  const isArticle = ARTICLE.test(page)

  const ogType = getAttribute(html, /<meta property="og:type" content="([^"]*)"/)
  const expected = isArticle || PLAY.test(page) ? 'article' : 'website'
  if (ogType !== expected) problems.push(`og:type is ${ogType}, not ${expected}`)

  const scripts = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
  if (scripts.length !== (isArticle ? 1 : 0)) {
    problems.push(`${scripts.length} JSON-LD scripts, not ${isArticle ? 1 : 0}`)
  } else if (isArticle) {
    const { url, image } = JSON.parse(scripts[0][1])
    const canonical = getAttribute(html, /<link rel="canonical" href="([^"]*)"/)
    const ogImage = getAttribute(html, /<meta property="og:image" content="([^"]*)"/)
    if (url !== canonical) problems.push(`the JSON-LD url is ${url}, not ${canonical}`)
    if (image !== ogImage) problems.push(`the JSON-LD image is ${image}, not ${ogImage}`)
  }
  return problems
}

const pages = readdirSync(dist, { recursive: true })
  .filter((name) => name.endsWith('.html'))
  .map((name) => name.split(sep).join('/'))
const problems = pages.flatMap((page) =>
  getProblems(page, readFileSync(join(dist, page), 'utf8')).map((problem) => `${page}: ${problem}`)
)
// No article at all would mean that the paths above no longer match what the build writes.
if (!pages.some((page) => ARTICLE.test(page))) problems.push('no article page found')

for (const problem of problems) console.error(problem)
if (problems.length > 0) process.exit(1)
console.log(`metadata in place on ${pages.length} pages`)
