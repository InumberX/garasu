// The per-environment values the site is built with: SITE_URL, SITE_NAME, NO_INDEX
// and GOOGLE_ANALYTICS_ID.
//
// They live in wrangler.jsonc, under each environment's `vars`, as sugidama's do, so a deploy
// from a laptop and one from CI build the same site and nothing is configured in GitHub.
// The site is static, so they are read here, at build time (astro.config.mjs), rather than
// by the Worker. `DEPLOY_ENV` names the environment (`npm run deploy-*` sets it); without it
// the build is a local one and uses LOCAL. These values replace whatever the shell exports
// under the same names, so `NO_INDEX=true npm run build` has no effect: change them here or in
// wrangler.jsonc.
import { fileURLToPath } from 'node:url'
import { experimental_readRawConfig } from 'wrangler'

export const SITE_ENV_KEYS = ['SITE_URL', 'SITE_NAME', 'NO_INDEX', 'GOOGLE_ANALYTICS_ID']

const LOCAL = {
  SITE_URL: 'http://localhost:4321',
  SITE_NAME: 'garasu(development)',
  NO_INDEX: 'true',
  // None: a local build is not measured.
  GOOGLE_ANALYTICS_ID: '',
}

const CONFIG_PATH = fileURLToPath(new URL('./wrangler.jsonc', import.meta.url))

export const readSiteEnv = (name = process.env.DEPLOY_ENV) => {
  if (!name) return { ...LOCAL }
  const { rawConfig } = experimental_readRawConfig({ config: CONFIG_PATH })
  const vars = rawConfig.env?.[name]?.vars
  if (!vars) throw new Error(`wrangler.jsonc has no vars for the environment "${name}"`)
  const values = {}
  for (const key of SITE_ENV_KEYS) {
    if (typeof vars[key] !== 'string')
      throw new Error(`wrangler.jsonc: env.${name}.vars.${key} is not set`)
    values[key] = vars[key]
  }
  return values
}
