import { describe, expect, it } from 'vitest'

import {
  defineMessages,
  fromLangParam,
  getLangFromPathname,
  getLangPaths,
  switchLangPath,
  toLangPath,
} from '../../src/utils/i18n'

describe('getLangFromPathname', () => {
  it.each([
    ['/', 'ja'],
    ['/works', 'ja'],
    ['/works/myriad.html', 'ja'],
    ['/english', 'ja'],
    ['/en', 'en'],
    ['/en.html', 'en'],
    ['/en/', 'en'],
    ['/en/works/myriad', 'en'],
    ['/en/works.html', 'en'],
  ])('%s is %s', (pathname, lang) => {
    expect(getLangFromPathname(pathname)).toBe(lang)
  })
})

describe('toLangPath', () => {
  it('leaves a Japanese path as it is', () => {
    expect(toLangPath('ja', '/')).toBe('/')
    expect(toLangPath('ja', '/works?tag=glass')).toBe('/works?tag=glass')
  })

  it('puts an English path under /en, with no trailing slash for the top', () => {
    expect(toLangPath('en', '/')).toBe('/en')
    expect(toLangPath('en', '/works?tag=glass')).toBe('/en/works?tag=glass')
  })
})

describe('switchLangPath', () => {
  it.each([
    ['/', 'en', '/en'],
    ['/index.html', 'en', '/en'],
    ['/works/myriad.html', 'en', '/en/works/myriad'],
    ['/en.html', 'ja', '/'],
    ['/en/works.html', 'ja', '/works'],
    ['/en/works/myriad', 'en', '/en/works/myriad'],
    ['/works', 'ja', '/works'],
  ] as const)('%s in %s is %s', (pathname, to, expected) => {
    expect(switchLangPath(pathname, to)).toBe(expected)
  })
})

describe('the [...lang] route param', () => {
  it('is absent for Japanese and "en" for English', () => {
    expect(getLangPaths()).toEqual([{ params: { lang: undefined } }, { params: { lang: 'en' } }])
    expect(fromLangParam(undefined)).toBe('ja')
    expect(fromLangParam('en')).toBe('en')
  })
})

describe('defineMessages', () => {
  it('returns the messages by language', () => {
    const messages = defineMessages({ ja: { hello: 'こんにちは' }, en: { hello: 'Hello' } })
    expect(messages.en.hello).toBe('Hello')
  })

  it('rejects a language whose keys differ', () => {
    // @ts-expect-error `en` is missing `hello`
    defineMessages({ ja: { hello: 'こんにちは' }, en: {} })
    // @ts-expect-error `en` has a key `ja` does not
    defineMessages({ ja: { hello: 'こんにちは' }, en: { hello: 'Hello', bye: 'Bye' } })
  })
})
