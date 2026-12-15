// Each work is its own chunk; only the one this page names is loaded.
type MountOptions = { bottomInset?: number }
const modules = import.meta.glob<{
  mount: (canvas: HTMLCanvasElement, options?: MountOptions) => unknown
}>('../../../../works/*/main.js')

const stage = document.querySelector<HTMLElement>('[data-stage]')
const canvas = document.querySelector<HTMLCanvasElement>('[data-work-canvas]')
const fallback = document.querySelector<HTMLElement>('[data-fallback]')
const load = modules[`../../../../works/${stage?.dataset.slug}/main.js`]

const fail = () => {
  if (fallback) fallback.hidden = false
}

if (canvas && load) {
  load()
    .then(({ mount }) => {
      // the back and fullscreen buttons cover this much of the bottom of the stage
      if (!mount(canvas, { bottomInset: 88 })) fail()
    })
    .catch(fail)
} else fail()

const button = document.querySelector<HTMLButtonElement>('[data-fullscreen]')
if (!document.fullscreenEnabled) button?.remove()
button?.addEventListener('click', () => {
  const done = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()
  done.catch(() => {})
})
