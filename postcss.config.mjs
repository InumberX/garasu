// The shared CSS helpers, with the names and behaviour of after_works' postcss.config.mjs:
//
//   @mixin getClampPx padding-block, 24, 40;   a size that grows with the viewport, in px
//   @mixin getClampRem font-size, 32, 56;      the same in rem, for type
//   @mixin getFontSize 14;                     a fixed font size in rem
//   @mixin getLineClamp 3;                     cut text off after N lines
//   @mixin getContainerQuerySm { ... }         width >= sm, of the nearest container (<main>)
//   @mixin getContainerQueryReverseSm { ... }  width <  sm
//   @mixin getMediaQuerySm { ... }             the same against the viewport; also Reverse / Between
//   @mixin getSurfacePlate; / getSurfaceLift;  the two kinds of glass (src/styles/mixins.css)
//   @media (--media-hover) { ... }             a named condition from src/styles/custom-media.css
//
// postcss-nested then unwraps the `&` rules the mixins produce (and allows nesting in general).
// `@import` needs no plugin: Vite inlines it.
import postcssGlobalData from '@csstools/postcss-global-data'
import postcss from 'postcss'
import postcssCustomMedia from 'postcss-custom-media'
import postcssMixins from 'postcss-mixins'
import postcssNested from 'postcss-nested'

const BREAKPOINTS = {
  xs: 360,
  sm: 576,
  md: 768,
  lg: 992,
  xl: 1200,
  xxl: 1400,
}

// getClampPx / getClampRem go from their smaller size at this viewport width to their larger at this one.
const MIN_VIEWPORT = BREAKPOINTS.xs
const MAX_VIEWPORT = BREAKPOINTS.xl

const capitalize = (name) => name[0].toUpperCase() + name.slice(1)
const names = Object.keys(BREAKPOINTS)
// A mixin that wraps its content in an at-rule, which keeps the mixin's source.
const block = (name, params) => (mixin) => {
  const atRule = postcss.atRule({ name, params, source: mixin.source })
  atRule.append(mixin.nodes)
  mixin.replaceWith(atRule)
}

const queryMixins = {}
names.forEach((name, index) => {
  const size = BREAKPOINTS[name]
  const next = BREAKPOINTS[names[index + 1]]
  const Name = capitalize(name)
  queryMixins[`getMediaQuery${Name}`] = block('media', `screen and (width >= ${size}px), print`)
  queryMixins[`getMediaQueryReverse${Name}`] = block(
    'media',
    `screen and (width < ${size}px), print`
  )
  if (next) {
    queryMixins[`getMediaQueryBetween${Name}`] = block(
      'media',
      `screen and (width >= ${size}px) and (width < ${next}px), print`
    )
  }
  queryMixins[`getContainerQuery${Name}`] = block('container', `(width >= ${size}px)`)
  queryMixins[`getContainerQueryReverse${Name}`] = block('container', `(width < ${size}px)`)
})

const declare = (mixin, declarations) => {
  // Every node takes the mixin's source. Vite reads each declaration's file name (to resolve
  // url() in it) and warns about one that has none.
  const { source } = mixin
  const rule = postcss.rule({ selector: '&', source })
  for (const [prop, value] of declarations) rule.append(postcss.decl({ prop, value, source }))
  mixin.replaceWith(rule)
}

// The slope and intercept of the line through (MIN_VIEWPORT, minSize) and (MAX_VIEWPORT, maxSize).
const fluid = (minSize, maxSize) => {
  const slope = (maxSize - minSize) / (MAX_VIEWPORT - MIN_VIEWPORT)
  return { changing: slope * 100, fixed: minSize - slope * MIN_VIEWPORT }
}

// The cascade layers, weakest first: the names and order after_works uses. A component's CSS
// module is wrapped in the layer its directory names (tests/styles/layers.test.ts checks it).
export const LAYERS = [
  'reset',
  'lib',
  'base',
  'component-ui-primitive',
  'component-ui-low',
  'component-ui-middle',
  'component-ui-high',
  'component-common',
  'component-page',
  'util',
]

// Puts the layer order at the top of every stylesheet. The build splits the CSS into files, and
// a layer takes its place from where it is first named, so each file has to name them all in
// order before it uses one. Repeating the same order is harmless.
const layerOrder = () => ({
  postcssPlugin: 'garasu-layer-order',
  Once(root) {
    root.prepend(postcss.atRule({ name: 'layer', params: LAYERS.join(', '), source: root.source }))
  },
})
layerOrder.postcss = true

const config = {
  plugins: [
    layerOrder(),
    postcssMixins({
      // The mixins written in CSS (the glass surfaces); the ones below are computed.
      mixinsFiles: ['./src/styles/mixins.css'],
      mixins: {
        ...queryMixins,
        getFontSize: (mixin, fontSize) => {
          declare(mixin, [['font-size', `${fontSize / 16}rem`]])
        },
        getClampPx: (mixin, property, minSize, maxSize) => {
          const { changing, fixed } = fluid(Number(minSize), Number(maxSize))
          declare(mixin, [
            [
              property,
              `clamp(${minSize}px, ${fixed.toFixed(2)}px + ${changing.toFixed(2)}vi, ${maxSize}px)`,
            ],
          ])
        },
        getClampRem: (mixin, property, minSize, maxSize) => {
          const { changing, fixed } = fluid(Number(minSize), Number(maxSize))
          const rem = (px) => `${(px / 16).toFixed(2)}rem`
          declare(mixin, [
            [
              property,
              `clamp(${rem(minSize)}, ${rem(fixed)} + ${changing.toFixed(2)}vi, ${rem(maxSize)})`,
            ],
          ])
        },
        getLineClamp: (mixin, maxLine) => {
          declare(mixin, [
            ['display', '-webkit-box'],
            ['-webkit-box-orient', 'vertical'],
            ['overflow', 'hidden'],
            ['-webkit-line-clamp', maxLine],
          ])
        },
      },
    }),
    // Makes the @custom-media definitions known to every stylesheet, without an @import in each.
    postcssGlobalData({ files: ['./src/styles/custom-media.css'] }),
    postcssCustomMedia(),
    postcssNested(),
  ],
}

export default config
