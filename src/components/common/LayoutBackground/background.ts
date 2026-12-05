// The background is started once and survives navigations: the router keeps the canvas
// (transition:persist) and does not run this module again. Each page says which look it
// wants on <main data-fluid>; on the top page, scrolling moves the look toward `ambient`.
type Fluid = NonNullable<ReturnType<typeof import('../../../fluid/fluid.js').createFluid>>

let fluid: Fluid | undefined

const scrollAmount = () => Math.min(scrollY / (innerHeight * 0.6), 1)

const apply = (immediate: boolean) => {
  if (!fluid) return
  const mode = document.querySelector('main')?.dataset.fluid === 'hero' ? 'hero' : 'ambient'
  fluid.setScroll(scrollAmount())
  fluid.setMode(mode, { immediate })
}

const start = async () => {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-fluid-canvas]')
  if (!canvas) return
  // three.js is loaded only here, after the page has rendered.
  const { createFluid } = await import('../../../fluid/fluid.js')
  fluid = createFluid(canvas) ?? undefined
  if (!fluid) return
  apply(true)
  canvas.dataset.ready = 'true'
  addEventListener('scroll', () => fluid?.setScroll(scrollAmount()), { passive: true })
  document.addEventListener('astro:after-swap', () => apply(false))
}

if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 })
else setTimeout(start, 200)
