import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const src = fileURLToPath(new URL('../../src', import.meta.url))

const stylesheets = readdirSync(src, { recursive: true })
  .map((name) => String(name))
  .filter((name) => name.endsWith('.css'))
  .map((name) => relative(src, join(src, name)).replaceAll('\\', '/'))

// The odd numbers a stylesheet writes as px, or passes to the size mixins
// (CLAUDE.md, "CSS と対応ブラウザ").
// `calc(infinity * 1px)` is how a fully rounded corner is written, so its `1px` is not a size.
const findOddPx = (css: string) => {
  const code = css.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll('calc(infinity * 1px)', '')
  const px = [...code.matchAll(/(?<![\d.])(\d+)px/g)].map(([value, n]) => ({ value, n }))
  const mixins = [...code.matchAll(/@mixin (getClampPx|getClampRem|getFontSize)\b([^;]*);/g)]
    .flatMap(([, , args]) => [...args.matchAll(/(?<![\w.-])(\d+)(?![\w.])/g)])
    .map(([value, n]) => ({ value, n }))
  return [...px, ...mixins].filter(({ n }) => Number(n) % 2 === 1).map(({ value }) => value)
}

describe('px values', () => {
  it('finds the stylesheets', () => {
    expect(stylesheets.length).toBeGreaterThan(0)
  })

  it('catches odd values and leaves the exceptions alone', () => {
    expect(findOddPx('a { padding: 13px 2px; border-radius: calc(infinity * 1px); }')).toEqual([
      '13px',
    ])
    expect(findOddPx('a { @mixin getClampRem font-size, 15, 16; }')).toEqual(['15'])
    expect(findOddPx('/* 1px */ a { @mixin getFontSize 14; inset: 0.5px; }')).toEqual([])
  })

  it.each(stylesheets)('%s writes px values as even numbers', (path) => {
    expect(findOddPx(readFileSync(join(src, path), 'utf8'))).toEqual([])
  })
})
