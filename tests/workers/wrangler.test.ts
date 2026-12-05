import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { experimental_readRawConfig } from 'wrangler'

import { SITE_ENV_KEYS, readSiteEnv } from '../../site-env.mjs'

// wrangler.jsonc holds what each deployed site is built with, and `vars` are not inherited by
// an environment. One that misses a value would fail the deploy's build, so this reads the
// file the way wrangler does and checks it before that.
type RawEnvironment = { name?: string; vars?: Record<string, unknown> }

const { rawConfig } = experimental_readRawConfig({
  config: fileURLToPath(new URL('../../wrangler.jsonc', import.meta.url)),
})
const environments = (rawConfig.env ?? {}) as Record<string, RawEnvironment>

// Credential-like words, whole or run together as people tend to write them (APIKEY, PASSWD).
const CREDENTIAL_NAME =
  /(^|_)(API_?KEYS?|KEYS?|TOKENS?|SECRETS?|PASS|PASSWD|PASSWORDS?|PWD|CREDENTIALS?|AUTH|PRIVATE)(_|$)/i

describe('wrangler.jsonc', () => {
  it('declares the two deploy environments', () => {
    expect(Object.keys(environments).sort()).toEqual(['development', 'production'])
  })

  it('gives the top level a name no deployed Worker uses, and no vars', () => {
    expect(Object.values(environments).map((env) => env.name)).not.toContain(rawConfig.name)
    expect(rawConfig.vars).toBeUndefined()
  })

  describe.each(Object.entries(environments))('env.%s', (name, env) => {
    const vars = env.vars ?? {}

    it('sets every value the build reads, and nothing else', () => {
      expect(Object.keys(vars).sort()).toEqual([...SITE_ENV_KEYS].sort())
      expect(readSiteEnv(name)).toEqual(vars)
    })

    it('holds no credential-looking key, since vars are public', () => {
      for (const key of Object.keys(vars)) expect(key).not.toMatch(CREDENTIAL_NAME)
    })

    it('uses an absolute https URL without a trailing slash', () => {
      expect(String(vars.SITE_URL)).toMatch(/^https:\/\/[^/]+$/)
    })
  })

  it('serves no Worker on workers.dev', () => {
    // Inherited by the environments unless one sets it again.
    expect(rawConfig.workers_dev).toBe(false)
    for (const env of Object.values(environments)) {
      expect((env as { workers_dev?: boolean }).workers_dev).toBeUndefined()
    }
  })

  it('keeps staging out of search engines and production indexable', () => {
    expect(environments.development?.vars?.NO_INDEX).toBe('true')
    expect(environments.production?.vars?.NO_INDEX).toBe('false')
  })

  it('measures each environment under its own Google Analytics property', () => {
    const ids = Object.values(environments).map((env) => String(env.vars?.GOOGLE_ANALYTICS_ID))
    for (const id of ids) expect(id).toMatch(/^G-[A-Z0-9]+$/)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('marks staging in the site name', () => {
    expect(environments.production?.vars?.SITE_NAME).toBe('garasu')
    expect(environments.development?.vars?.SITE_NAME).not.toBe('garasu')
  })
})

describe('readSiteEnv', () => {
  it('uses local values, kept out of search engines, when no environment is named', () => {
    expect(readSiteEnv('')).toEqual({
      SITE_URL: 'http://localhost:4321',
      SITE_NAME: 'garasu(development)',
      NO_INDEX: 'true',
      GOOGLE_ANALYTICS_ID: '',
    })
  })

  it('refuses an environment wrangler.jsonc does not have', () => {
    expect(() => readSiteEnv('staging')).toThrow(/staging/)
  })
})
