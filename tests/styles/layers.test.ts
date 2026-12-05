import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { LAYERS } from '../../postcss.config.mjs'

const src = fileURLToPath(new URL('../../src', import.meta.url))

const modules = readdirSync(src, { recursive: true })
  .map((name) => String(name))
  .filter((name) => name.endsWith('.module.css'))
  .map((name) => relative(src, join(src, name)).replaceAll('\\', '/'))

// The layer a CSS module belongs in, from where it is (CLAUDE.md, "カスケードレイヤー").
const layerFor = (path: string) => {
  if (path.startsWith('components/common/')) return 'component-common'
  if (path.startsWith('components/pages/')) return 'component-page'
  if (path.startsWith('components/ui/lists/') || path.startsWith('components/ui/errors/')) {
    return 'component-ui-middle'
  }
  if (path.startsWith('components/ui/')) return 'component-ui-low'
  if (path.startsWith('layouts/')) return 'base'
  return undefined
}

describe('cascade layers', () => {
  it('finds the CSS modules', () => {
    expect(modules.length).toBeGreaterThan(0)
  })

  it.each(modules)('%s is wrapped in the layer its directory names', (path) => {
    const layer = layerFor(path)
    expect(
      layer,
      'a CSS module outside the known directories needs a layer rule here'
    ).toBeDefined()
    expect(LAYERS).toContain(layer)

    const css = readFileSync(join(src, path), 'utf8')
    expect(css.startsWith(`@layer ${layer} {\n`)).toBe(true)
    // Nothing after the block: every rule is inside it.
    expect(css.trimEnd().endsWith('\n}')).toBe(true)
    expect(css.match(/^@layer /gm)).toHaveLength(1)
  })

  it('keeps the rules of global.css in the base layer', () => {
    const css = readFileSync(join(src, 'styles/global.css'), 'utf8')
    const withoutComments = css.replaceAll(/\/\*.*?\*\//gs, '')
    const outside = withoutComments
      .replace(/@import [^;]+;/g, '')
      .replace(/@layer base \{[\s\S]*\n\}\n?$/, '')
      .trim()
    expect(outside).toBe('')
  })
})
