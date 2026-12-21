import {
  WebGLRenderer,
  WebGLRenderTarget,
  Scene,
  OrthographicCamera,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  ShaderMaterial,
  CanvasTexture,
  Vector2,
  Vector3,
  LinearFilter,
  NearestFilter,
} from 'three'

import { FONT } from './font.js'
import { GLYPH_SCALE, measureInk, rankGlyphs } from './glyphs.js'
import { MAX_GLYPHS, SCENES } from './sets.js'
import * as S from './shaders.js'

const FAMILY = 'mojie-mincho'
// Used when the embedded font cannot be loaded, so the picture is still redrawn in characters.
const FALLBACK = 'serif'

// A cell is about this fraction of the shorter side of the canvas, kept between the two sizes
// (CSS px) so the characters stay legible on a phone and many on a large screen.
const CELL_FRACTION = 1 / 46
const CELL_MIN = 12
const CELL_MAX = 22
// How far the picture shows around the pointer, as a fraction of the shorter side.
const RADIUS = 0.15
// How long (s) a point of the trail takes to fade, and how long a change of scene takes.
const TRAIL_LIFE = 1.4
const CHANGE = 1.8
// A press that moves less than this (CSS px) is a click, not a drag.
const CLICK_SLOP = 6
const MAX_PIXELS = 3_000_000

/**
 * Starts the piece on a canvas. The canvas is sized to its parent element.
 * Returns `{ dispose }`, or `null` when WebGL2 is not available.
 */
export const mount = (canvas) => {
  const host = canvas.parentElement
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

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

  // ── the characters. Each set is ranked by ink once the font is ready; its glyphs are drawn
  // into an atlas, one row of cells, at the cell size of the moment. Two atlases: the set shown,
  // and the one a change of scene brings in.
  let family = FAMILY
  let ranked = null
  const atlases = [0, 1].map(() => {
    const surface = document.createElement('canvas')
    surface.width = 2
    surface.height = 2
    const texture = new CanvasTexture(surface)
    texture.minFilter = NearestFilter
    texture.magFilter = NearestFilter
    texture.generateMipmaps = false
    // the rows of the canvas from the top, as the shader counts them
    texture.flipY = false
    return { surface, texture }
  })
  const levels = [new Array(MAX_GLYPHS).fill(0), new Array(MAX_GLYPHS).fill(0)]

  const rankSets = () => {
    ranked = SCENES.map(({ characters }) => {
      const list = [...characters].slice(0, MAX_GLYPHS)
      const ranking = rankGlyphs(measureInk(list.join(''), family))
      return { glyphs: ranking.order.map((index) => list[index]), levels: ranking.levels }
    })
  }

  const drawAtlas = (slot, sceneIndex) => {
    if (!ranked) return
    const { glyphs, levels: inks } = ranked[sceneIndex]
    const { surface, texture } = atlases[slot]
    const width = cellDevice * glyphs.length
    if (surface.width !== width || surface.height !== cellDevice) {
      surface.width = width
      surface.height = cellDevice
      // the texture's storage on the GPU has a fixed size: a new size needs a new one
      texture.dispose()
    }
    const ctx = surface.getContext('2d')
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, surface.width, surface.height)
    ctx.fillStyle = '#fff'
    ctx.font = `${cellDevice * GLYPH_SCALE}px ${family}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    glyphs.forEach((ch, i) => ctx.fillText(ch, (i + 0.5) * cellDevice, cellDevice / 2))
    texture.needsUpdate = true
    levels[slot].fill(1)
    inks.forEach((level, i) => {
      levels[slot][i] = level
    })
    dirty = true
  }

  // ── layout
  let cssW = 1
  let cssH = 1
  let dpr = 1
  let cellDevice = 16
  let dirty = true
  const source = new WebGLRenderTarget(2, 2, {
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
  })

  const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const triangle = new BufferGeometry()
  triangle.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  )
  const sourceMaterial = new ShaderMaterial({
    uniforms: {
      uRes: { value: new Vector2() },
      uTime: { value: 0 },
      uScene: { value: 0 },
      uNext: { value: 0 },
      uProgress: { value: 0 },
      uOrigin: { value: new Vector2() },
      uCell: { value: 8 },
    },
    vertexShader: S.FULLSCREEN_VERT,
    fragmentShader: S.SOURCE_FRAG,
    depthTest: false,
    depthWrite: false,
  })
  const trailUniform = Array.from({ length: S.MAX_TRAIL }, () => new Vector3())
  const material = new ShaderMaterial({
    uniforms: {
      uRes: { value: new Vector2() },
      uCell: { value: 16 },
      tSource: { value: source.texture },
      tAtlas: { value: atlases[0].texture },
      tAtlasNext: { value: atlases[1].texture },
      uLevels: { value: levels[0] },
      uLevelsNext: { value: levels[1] },
      uCount: { value: 0 },
      uCountNext: { value: 0 },
      uProgress: { value: 0 },
      uOrigin: { value: new Vector2() },
      uTrail: { value: trailUniform },
      uRadius: { value: 100 },
      uFade: { value: 0 },
    },
    vertexShader: S.FULLSCREEN_VERT,
    fragmentShader: S.FRAG,
    depthTest: false,
    depthWrite: false,
  })
  const makeScene = (mat) => {
    const scene = new Scene()
    const mesh = new Mesh(triangle, mat)
    mesh.frustumCulled = false
    scene.add(mesh)
    return scene
  }
  const sourceScene = makeScene(sourceMaterial)
  const scene = makeScene(material)

  // ── scenes: a click starts a change, which spreads out from where it was clicked
  let sceneIndex = 0
  let change = null

  const resize = () => {
    cssW = Math.max(host.clientWidth, 1)
    cssH = Math.max(host.clientHeight, 1)
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (cssW * cssH)))
    const width = Math.round(cssW * dpr)
    const height = Math.round(cssH * dpr)
    renderer.setSize(width, height, false)
    source.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
    const cell = Math.min(
      Math.max(Math.round(Math.min(cssW, cssH) * CELL_FRACTION), CELL_MIN),
      CELL_MAX
    )
    cellDevice = Math.max(Math.round(cell * dpr), 8)
    drawAtlas(0, sceneIndex)
    if (change) drawAtlas(1, change.next)
    dirty = true
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // ── the font: the subset embedded in font.js. Until it loads the paper stays blank; if it
  // cannot be loaded, the characters are set in the browser's own serif instead.
  let disposed = false
  let fontAdded = false
  let fontReady = false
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
      rankSets()
      fontReady = true
      drawAtlas(0, sceneIndex)
      if (change) drawAtlas(1, change.next)
    })

  const nextScene = (x, y) => {
    if (change) return
    const next = (sceneIndex + 1) % SCENES.length
    change = { next, progress: reduced ? 1 : 0, x: x * dpr, y: y * dpr }
    drawAtlas(1, next)
  }
  const endChange = () => {
    sceneIndex = change.next
    change = null
    // the atlas brought in becomes the one shown
    atlases.reverse()
    levels.reverse()
    dirty = true
  }

  // ── interaction: the pointer leaves a trail where the characters melt into the picture. A
  // click (a tap) changes the scene. The events are taken on the canvas, not its parent: the
  // page's own buttons share the parent.
  const trail = []
  let pointer = null
  let press = null
  const at = (event) => {
    const rect = canvas.getBoundingClientRect()
    return [event.clientX - rect.left, event.clientY - rect.top]
  }
  const onPointerMove = (event) => {
    const [x, y] = at(event)
    // a mouse shows the picture as it hovers; a finger or a pen only while it touches
    if (event.pointerType === 'mouse' || event.buttons) pointer = { x, y }
    if (press && event.pointerId === press.id && Math.hypot(x - press.x, y - press.y) > CLICK_SLOP)
      press.moved = true
    dirty = true
  }
  const onPointerDown = (event) => {
    if (event.button !== 0) return
    const [x, y] = at(event)
    press = { id: event.pointerId, x, y, moved: false }
    pointer = { x, y }
    canvas.setPointerCapture?.(event.pointerId)
    dirty = true
  }
  const onPointerUp = (event) => {
    if (press && event.pointerId === press.id && !press.moved && event.type === 'pointerup')
      nextScene(press.x, press.y)
    if (press && event.pointerId === press.id) press = null
    if (event.pointerType !== 'mouse') pointer = null
  }
  const onPointerLeave = (event) => {
    if (event.pointerType === 'mouse') pointer = null
  }
  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('pointerleave', onPointerLeave)
  const restored = () => {
    atlases.forEach(({ texture }) => {
      texture.needsUpdate = true
    })
    dirty = true
  }
  canvas.addEventListener('webglcontextrestored', restored)

  // The trail: the pointer refreshes its newest point while it stays near it, and drops a new
  // one when it has moved on; every point fades on its own. The points are spaced about a third of
  // the radius apart, close enough that the trail stays unbroken and far enough that the
  // MAX_TRAIL points last through a fast stroke.
  const updateTrail = (dt) => {
    const radius = RADIUS * Math.min(cssW, cssH)
    for (const point of trail) point.s -= dt / TRAIL_LIFE
    while (trail.length && trail[trail.length - 1].s <= 0) trail.pop()
    if (pointer) {
      const head = trail[0]
      if (head && Math.hypot(head.x - pointer.x, head.y - pointer.y) < radius * 0.35) head.s = 1
      else trail.unshift({ x: pointer.x, y: pointer.y, s: 1 })
      if (trail.length > S.MAX_TRAIL) trail.length = S.MAX_TRAIL
    }
    return trail.length > 0
  }

  // ── loop. The picture moves, so it draws every frame; with reduced motion it stands still
  // and draws only when the trail or the scene changes.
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
    if (!reduced) {
      elapsed += dt
      dirty = true
    }
    if (fontReady && intro < 1) {
      intro = Math.min(intro + dt / 1.2, 1)
      dirty = true
    }
    if (updateTrail(dt)) dirty = true
    if (change) {
      change.progress = Math.min(change.progress + dt / CHANGE, 1)
      dirty = true
      if (change.progress >= 1) endChange()
    }
    if (!dirty) return
    dirty = false

    const width = Math.round(cssW * dpr)
    const height = Math.round(cssH * dpr)
    const progress = change ? change.progress : 0
    const s = sourceMaterial.uniforms
    s.uRes.value.set(source.width, source.height)
    s.uTime.value = elapsed + 40
    s.uScene.value = SCENES[sceneIndex].source
    s.uNext.value = change ? SCENES[change.next].source : 0
    s.uProgress.value = progress
    s.uOrigin.value.set((change?.x ?? 0) / 2, (change?.y ?? 0) / 2)
    s.uCell.value = cellDevice / 2
    renderer.setRenderTarget(source)
    renderer.render(sourceScene, ortho)
    renderer.setRenderTarget(null)

    const u = material.uniforms
    u.uRes.value.set(width, height)
    u.uCell.value = cellDevice
    u.tAtlas.value = atlases[0].texture
    u.tAtlasNext.value = atlases[1].texture
    u.uLevels.value = levels[0]
    u.uLevelsNext.value = levels[1]
    u.uCount.value = ranked ? ranked[sceneIndex].glyphs.length : 0
    u.uCountNext.value = ranked && change ? ranked[change.next].glyphs.length : 0
    u.uProgress.value = progress
    u.uOrigin.value.set(change?.x ?? 0, change?.y ?? 0)
    u.uRadius.value = RADIUS * Math.min(cssW, cssH) * dpr
    for (let i = 0; i < S.MAX_TRAIL; i++) {
      const point = trail[i]
      if (point) trailUniform[i].set(point.x * dpr, point.y * dpr, Math.max(point.s, 0))
      else trailUniform[i].set(0, 0, 0)
    }
    u.uFade.value = intro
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
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('webglcontextrestored', restored)
      if (fontAdded) document.fonts.delete(face)
      atlases.forEach(({ texture }) => texture.dispose())
      source.dispose()
      sourceMaterial.dispose()
      material.dispose()
      triangle.dispose()
      renderer.dispose()
    },
  }
}
