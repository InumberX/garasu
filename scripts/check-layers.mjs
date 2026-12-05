// Fails the build if a built stylesheet does not name every cascade layer, in order.
//
// The build splits the CSS into files and inline <style> blocks, and a page loads them in an
// order of its own. A layer takes its place from where it is first named, so each stylesheet
// has to name them all before it uses one (postcss.config.mjs puts that statement at the top
// of every source file). This checks that the statement survived bundling and minifying.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { LAYERS } from '../postcss.config.mjs'

const dist = fileURLToPath(new URL('../dist', import.meta.url))

const files = readdirSync(dist, { recursive: true }).map((name) => join(dist, name))
const sheets = []
for (const file of files) {
  if (file.endsWith('.css')) sheets.push([file, readFileSync(file, 'utf8')])
  if (file.endsWith('.html')) {
    const styles = readFileSync(file, 'utf8').matchAll(/<style[^>]*>(.*?)<\/style>/gs)
    for (const [, css] of styles) sheets.push([`${file} <style>`, css])
  }
}

// The layers in the order a stylesheet first names them, in a statement or a block.
const layerOrder = (css) => {
  const seen = []
  for (const [, names] of css.matchAll(/@layer ([a-z\-, ]+?)\s*[;{]/g)) {
    for (const name of names.split(',').map((part) => part.trim())) {
      if (name && !seen.includes(name)) seen.push(name)
    }
  }
  return seen
}

const layered = sheets.filter(([, css]) => css.includes('@layer'))
const wrong = layered.filter(([, css]) => layerOrder(css).join() !== LAYERS.join())
for (const [name, css] of wrong) {
  console.error(`layers out of order in ${name}:\n  ${layerOrder(css).join(', ')}`)
}
if (wrong.length > 0) process.exit(1)
console.log(
  `cascade layers: ${layered.length} stylesheets, each names all ${LAYERS.length} in order`
)
