import { defineConfig } from 'astro/config'
import browserslist from 'browserslist'

import { readSiteEnv } from './site-env.mjs'

// The values of the environment being built (wrangler.jsonc's `vars`, or the local ones). They
// go into process.env, where src/utils/meta.ts reads the ones a page shows.
const siteEnv = readSiteEnv()
Object.assign(process.env, siteEnv)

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
  site: siteEnv.SITE_URL,
  trailingSlash: 'never',
  build: { format: 'file' },
  vite: {
    build: { cssTarget: cssTarget() },
  },
})
