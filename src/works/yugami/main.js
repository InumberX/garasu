import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  ShaderMaterial,
  CanvasTexture,
  Vector2,
  Vector4,
  LinearFilter,
} from 'three'

import { FONT } from './font.js'
import { layoutPoem } from './layout.js'
import * as S from './shaders.js'
import { POEMS } from './texts.js'

const FAMILY = 'yugami-mincho'
// Drawn in when the embedded font cannot be loaded, so the poem still shows.
const FALLBACK = 'serif'

// The panes, bottom first. They start over the first poem, placed by fractions of the box it
// fills, and are sized by the shorter side of the canvas: half sizes, and a lens's radius.
const PANES = [
  { kind: 'frosted', x: 0.12, y: 0.8, w: 0.15, h: 0.11, turn: 0.08 },
  { kind: 'diamond', x: 0.06, y: 0.16, w: 0.1, h: 0.13, turn: -0.06 },
  { kind: 'reeded', x: 0.5, y: 0.52, w: 0.26, h: 0.07, turn: -0.04 },
  { kind: 'lens', x: 0.88, y: 0.24, w: 0.11, h: 0.11, turn: 0 },
]
// How high a pane floats over the paper, in character sizes: resting, and lifted while held.
// The higher it is, the more its glass bends the paper and the wider its shadow.
const REST = 0.12
const LIFTED = 0.3
// A press that moves less than this (CSS px) is a click, not a drag.
const CLICK_SLOP = 6
const MAX_PIXELS = 3_000_000

/**
 * Starts the piece on a canvas. The canvas is sized to its parent element.
 * Returns `{ dispose }`, or `null` when WebGL2 is not available.
 */
export const mount = (canvas, options = {}) => {
  const host = canvas.parentElement
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  // CSS pixels at the bottom that the page covers with its own controls
  const bottomInset = options.bottomInset ?? 0

  let renderer
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
    })
  } catch {
    return null
  }
  if (!renderer.capabilities.isWebGL2) {
    renderer.dispose()
    return null
  }
  renderer.setPixelRatio(1)

  // ── the poem, drawn white on black into a texture the shader reads as ink. Two of them, so
  // one poem can fade into the next.
  const inks = [0, 1].map(() => {
    const surface = document.createElement('canvas')
    surface.width = 2
    surface.height = 2
    const texture = new CanvasTexture(surface)
    texture.minFilter = LinearFilter
    texture.magFilter = LinearFilter
    texture.generateMipmaps = false
    return { surface, texture }
  })
  let poemIndex = 0
  // whether the text can be drawn yet, and in which family
  let fontReady = false
  let family = FAMILY

  // ── layout, in CSS pixels
  let cssW = 1
  let cssH = 1
  let dpr = 1
  // The poem's character size, which the glass is measured in; while one poem fades into the
  // next, the glass changes from one size to the other with it.
  let unit = 40
  let nextUnit = unit
  let dirty = true
  const panes = PANES.map((pane) => ({ ...pane, cx: 0, cy: 0, hw: 0, hh: 0, lift: REST }))
  let placed = false

  const drawPoem = (ink, poem) => {
    const { surface, texture } = ink
    const width = Math.max(Math.round(cssW * dpr), 2)
    const height = Math.max(Math.round(cssH * dpr), 2)
    if (surface.width !== width || surface.height !== height) {
      surface.width = width
      surface.height = height
      // the texture's storage on the GPU has a fixed size: a new size needs a new one
      texture.dispose()
    }
    const ctx = surface.getContext('2d')
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, surface.width, surface.height)
    if (fontReady) {
      const { glyphs } = layoutPoem(poem, cssW, cssH, bottomInset)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (const { ch, x, y, size, corner, turn } of glyphs) {
        ctx.font = `${size * dpr}px ${family}`
        ctx.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr)
        // vertical setting: the comma and the full stop move to the top right of the cell, and
        // brackets turn a quarter
        if (corner) ctx.translate(size * 0.6, -size * 0.6)
        if (turn) ctx.rotate(Math.PI / 2)
        ctx.scale(1 / dpr, 1 / dpr)
        ctx.fillText(ch, 0, 0)
      }
    }
    texture.needsUpdate = true
  }

  const placePanes = () => {
    const open = cssH - Math.min(bottomInset, cssH * 0.5)
    const short = Math.min(cssW, open)
    const bounds = placed ? null : layoutPoem(POEMS[0], cssW, cssH, bottomInset).bounds
    for (const pane of panes) {
      pane.hw = pane.w * short
      pane.hh = (pane.kind === 'lens' ? pane.w : pane.h) * short
      if (bounds) {
        pane.cx = bounds.left + pane.x * (bounds.right - bounds.left)
        pane.cy = bounds.top + pane.y * (bounds.bottom - bounds.top)
      }
      clampPane(pane)
    }
    placed = true
  }
  // A pane keeps its centre on the canvas, out of the covered part at the bottom.
  const clampPane = (pane) => {
    const open = cssH - Math.min(bottomInset, cssH * 0.5)
    pane.cx = Math.min(Math.max(pane.cx, 0), cssW)
    pane.cy = Math.min(Math.max(pane.cy, 0), open)
  }

  const resize = () => {
    const nextW = Math.max(host.clientWidth, 1)
    const nextH = Math.max(host.clientHeight, 1)
    if (placed) {
      // keep the panes where they were, relative to the canvas
      for (const pane of panes) {
        pane.cx *= nextW / cssW
        pane.cy *= nextH / cssH
      }
    }
    cssW = nextW
    cssH = nextH
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (cssW * cssH)))
    renderer.setSize(Math.round(cssW * dpr), Math.round(cssH * dpr), false)
    unit = layoutPoem(POEMS[poemIndex], cssW, cssH, bottomInset).size
    nextUnit = fading
      ? layoutPoem(POEMS[(poemIndex + 1) % POEMS.length], cssW, cssH, bottomInset).size
      : unit
    placePanes()
    drawPoem(inks[0], POEMS[poemIndex])
    if (fading) drawPoem(inks[1], POEMS[(poemIndex + 1) % POEMS.length])
    dirty = true
  }

  // ── the picture
  const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const triangle = new BufferGeometry()
  triangle.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  )
  const paneUniform = Array.from({ length: S.MAX_PANES }, () => new Vector4())
  const paneRUniform = Array.from({ length: S.MAX_PANES }, () => new Vector4())
  const material = new ShaderMaterial({
    uniforms: {
      uRes: { value: new Vector2() },
      uDpr: { value: 1 },
      uSize: { value: new Vector2() },
      uUnit: { value: unit },
      tInk: { value: inks[0].texture },
      tInkNext: { value: inks[1].texture },
      uMix: { value: 0 },
      uFade: { value: 0 },
      uPane: { value: paneUniform },
      uPaneR: { value: paneRUniform },
      uCount: { value: panes.length },
    },
    vertexShader: S.FULLSCREEN_VERT,
    fragmentShader: S.FRAG,
    depthTest: false,
    depthWrite: false,
  })
  const scene = new Scene()
  const mesh = new Mesh(triangle, material)
  mesh.frustumCulled = false
  scene.add(mesh)

  let fading = false
  let fade = 0
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // ── the font: the subset embedded in font.js. Until it loads the paper stays blank; if it
  // cannot be loaded, the poem is set in the browser's own serif instead.
  let disposed = false
  let fontAdded = false
  const face = new FontFace(FAMILY, `url(${FONT})`)
  face
    .load()
    .then(() => {
      if (disposed) return
      document.fonts.add(face)
      fontAdded = true
    })
    .catch(() => {
      family = FALLBACK
    })
    .then(() => {
      if (disposed) return
      fontReady = true
      drawPoem(inks[0], POEMS[poemIndex])
      dirty = true
    })

  // ── interaction: drag a pane to slide it over the poem; it lifts while held. A click on a
  // pane turns it; a click on the paper sets the next poem. The events are taken on the
  // canvas, not its parent: the page's own buttons share the parent. One pointer at a time.
  let held = null
  const hit = (x, y) => {
    // topmost first
    for (let i = panes.length - 1; i >= 0; i--) {
      const pane = panes[i]
      const c = Math.cos(pane.turn)
      const s = Math.sin(pane.turn)
      const dx = x - pane.cx
      const dy = y - pane.cy
      const lx = c * dx + s * dy
      const ly = -s * dx + c * dy
      const inside =
        pane.kind === 'lens'
          ? Math.hypot(lx, ly) <= pane.hw
          : Math.abs(lx) <= pane.hw && Math.abs(ly) <= pane.hh
      if (inside) return i
    }
    return -1
  }
  const at = (event) => {
    const rect = canvas.getBoundingClientRect()
    return [event.clientX - rect.left, event.clientY - rect.top]
  }
  const onPointerDown = (event) => {
    if (held || event.button !== 0) return
    const [x, y] = at(event)
    const index = hit(x, y)
    let pane = null
    if (index >= 0) {
      // the pane picked up comes to the top
      pane = panes.splice(index, 1)[0]
      panes.push(pane)
    }
    held = {
      id: event.pointerId,
      pane,
      x,
      y,
      dx: pane ? pane.cx - x : 0,
      dy: pane ? pane.cy - y : 0,
      moved: false,
    }
    canvas.setPointerCapture?.(event.pointerId)
    dirty = true
  }
  const onPointerMove = (event) => {
    if (!held || event.pointerId !== held.id) return
    const [x, y] = at(event)
    if (Math.hypot(x - held.x, y - held.y) > CLICK_SLOP) held.moved = true
    if (held.pane && held.moved) {
      held.pane.cx = x + held.dx
      held.pane.cy = y + held.dy
      clampPane(held.pane)
      dirty = true
    }
  }
  const release = (event) => {
    if (!held || event.pointerId !== held.id) return
    const { pane, moved } = held
    held = null
    if (moved || event.type !== 'pointerup') return
    if (pane) pane.goalTurn = (pane.goalTurn ?? pane.turn) + Math.PI / 6
    else nextPoem()
    dirty = true
  }
  const nextPoem = () => {
    if (fading) return
    const next = POEMS[(poemIndex + 1) % POEMS.length]
    drawPoem(inks[1], next)
    nextUnit = layoutPoem(next, cssW, cssH, bottomInset).size
    fading = true
    fade = reduced ? 1 : 0
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener('lostpointercapture', release)
  const restored = () => {
    inks.forEach(({ texture }) => {
      texture.needsUpdate = true
    })
    dirty = true
  }
  canvas.addEventListener('webglcontextrestored', restored)

  // ── loop: it draws only when something changed, and stops when everything has settled
  let elapsed = 0
  let last = 0
  let raf = 0
  let running = false
  let visible = true
  let intro = reduced ? 1 : 0

  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1)
    last = now
    elapsed += dt

    if (fontReady && intro < 1) {
      intro = Math.min(intro + dt / 1.2, 1)
      dirty = true
    }
    if (fading) {
      fade = Math.min(fade + dt / 0.8, 1)
      dirty = true
      if (fade >= 1) {
        // the next poem becomes the current one
        poemIndex = (poemIndex + 1) % POEMS.length
        ;[inks[0], inks[1]] = [inks[1], inks[0]]
        unit = nextUnit
        fading = false
        fade = 0
      }
    }
    const ease = reduced ? 1 : 1 - Math.exp(-dt * 10)
    for (const pane of panes) {
      const goal = held?.pane === pane && held.moved ? LIFTED : REST
      const lift = pane.lift + (goal - pane.lift) * ease
      if (Math.abs(lift - pane.lift) > 1e-5) dirty = true
      pane.lift = Math.abs(goal - lift) < 1e-4 ? goal : lift
      if (pane.goalTurn !== undefined) {
        const turn = pane.turn + (pane.goalTurn - pane.turn) * ease
        if (Math.abs(pane.goalTurn - turn) < 1e-4) {
          pane.turn = pane.goalTurn
          delete pane.goalTurn
        } else pane.turn = turn
        dirty = true
      }
    }

    if (!dirty) return
    dirty = false
    const u = material.uniforms
    u.uRes.value.set(Math.round(cssW * dpr), Math.round(cssH * dpr))
    u.uDpr.value = Math.round(cssW * dpr) / cssW
    u.uSize.value.set(cssW, cssH)
    const mix = fading ? fade * fade * (3 - 2 * fade) : 0
    const shownUnit = unit + (nextUnit - unit) * mix
    u.uUnit.value = shownUnit
    u.tInk.value = inks[0].texture
    u.tInkNext.value = inks[1].texture
    u.uMix.value = mix
    u.uFade.value = intro
    // the shader takes them topmost first
    const count = Math.min(panes.length, S.MAX_PANES)
    for (let i = 0; i < count; i++) {
      const pane = panes[panes.length - 1 - i]
      paneUniform[i].set(pane.cx, pane.cy, pane.hw, pane.hh)
      paneRUniform[i].set(
        Math.cos(pane.turn),
        Math.sin(pane.turn),
        S.GLASS[pane.kind],
        pane.lift * shownUnit
      )
    }
    u.uCount.value = count
    renderer.render(scene, ortho)
  }

  const update = () => {
    const should = visible && !document.hidden
    if (should && !running) {
      running = true
      last = performance.now()
      dirty = true
      raf = requestAnimationFrame(frame)
    } else if (!should && running) {
      running = false
      cancelAnimationFrame(raf)
    }
  }
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    update()
  })
  intersection.observe(host)
  document.addEventListener('visibilitychange', update)
  update()

  return {
    dispose: () => {
      disposed = true
      running = false
      cancelAnimationFrame(raf)
      intersection.disconnect()
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', update)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', release)
      canvas.removeEventListener('pointercancel', release)
      canvas.removeEventListener('lostpointercapture', release)
      canvas.removeEventListener('webglcontextrestored', restored)
      if (fontAdded) document.fonts.delete(face)
      inks.forEach(({ texture }) => texture.dispose())
      material.dispose()
      triangle.dispose()
      renderer.dispose()
    },
  }
}
