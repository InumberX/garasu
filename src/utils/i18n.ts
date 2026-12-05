// The site's languages. Japanese is the default and has no URL prefix; English is under /en,
// as on the sibling sites. This module imports nothing, so pages, components and browser
// scripts can all use it.
export const LANGS = ['ja', 'en'] as const
export type Lang = (typeof LANGS)[number]
export const DEFAULT_LANG: Lang = 'ja'

export const getOtherLang = (lang: Lang): Lang => (lang === 'ja' ? 'en' : 'ja')

/**
 * A component's text in every language, declared beside the component (`messages.ts`) and read
 * as `MESSAGES[lang]`. The languages must have the same keys: one that is missing, misspelled
 * or of another type is a type error.
 */
export const defineMessages = <T extends Record<string, unknown>>(
  // Japanese defines the shape; the others are checked against it, not used to infer it.
  messages: { ja: T } & Record<Exclude<Lang, 'ja'>, NoInfer<T>>
): Record<Lang, T> => messages

// The build reports a page's path as the file it writes (`/en.html`, `/en/works.html`).
const toSegments = (pathname: string) =>
  pathname
    .replace(/(^|\/)index\.html$/, '$1')
    .replace(/\.html$/, '')
    .split('/')
    .filter(Boolean)

/** The language of a page, from its path: `/en` and what is under it is English. */
export const getLangFromPathname = (pathname: string): Lang =>
  toSegments(pathname)[0] === 'en' ? 'en' : DEFAULT_LANG

/** A path of the site in the given language: `/works` stays as it is in Japanese and becomes `/en/works`. */
export const toLangPath = (lang: Lang, path: string) => {
  if (lang === DEFAULT_LANG) return path
  return path === '/' ? `/${lang}` : `/${lang}${path}`
}

/** The same page in another language. */
export const switchLangPath = (pathname: string, to: Lang) => {
  const segments = toSegments(pathname)
  if (segments[0] === 'en') segments.shift()
  return toLangPath(to, `/${segments.join('/')}`)
}

/** The `lang` param of a `[...lang]` route: none for Japanese. */
export const toLangParam = (lang: Lang) => (lang === DEFAULT_LANG ? undefined : lang)

export const fromLangParam = (param: string | undefined): Lang =>
  param === 'en' ? 'en' : DEFAULT_LANG

/** getStaticPaths for a `[...lang]` route with no other param. */
export const getLangPaths = () => LANGS.map((lang) => ({ params: { lang: toLangParam(lang) } }))
