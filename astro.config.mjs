import { defineConfig } from 'astro/config'
import browserslist from 'browserslist'

// The browsers the CSS is built for come from the `browserslist` field of package.json, as the
// oldest version of each, in the form Vite's `build.cssTarget` takes (`safari17`, `ios17`, ...).
// Without it the minifier assumes Vite's default baseline and drops what only older browsers
// need: it removed `-webkit-backdrop-filter`, which Safari 17 needs for the frosted glass.
const NAMES = {
  chrome: 'chrome',
  and_chr: 'chrome',
  edge: 'edge',
  firefox: 'firefox',
  safari: 'safari',
  ios_saf: 'ios',
}

const cssTarget = () => {
  const oldest = new Map()
  for (const entry of browserslist()) {
    const [browser, range] = entry.split(' ')
    const name = NAMES[browser]
    if (!name) throw new Error(`browserslist: no CSS target for "${browser}"; add it to NAMES`)
    const version = Number.parseFloat(range)
    if (!(version >= oldest.get(name))) oldest.set(name, version)
  }
  return [...oldest].map(([name, version]) => `${name}${version}`)
}

export default defineConfig({
  site: 'https://garasu.afterworks.jp',
  trailingSlash: 'never',
  build: { format: 'file' },
  vite: {
    build: { cssTarget: cssTarget() },
  },
})
