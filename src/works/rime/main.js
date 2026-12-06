import {
  WebGLRenderer,
  WebGLRenderTarget,
  Scene,
  OrthographicCamera,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  FloatType,
  HalfFloatType,
  LinearFilter,
  NearestFilter,
  ClampToEdgeWrapping,
} from 'three'

import * as S from './shaders.js'

const SEED_COUNT = 14
// Simulation steps per second, when the frame rate keeps up (see MAX_STEPS_PER_FRAME and `rate`).
const STEPS_PER_SECOND = 480
const MAX_STEPS_PER_FRAME = 10
// The most cells along the longer side of the pane.
const MAX_CELLS = 1408
// Cells per CSS pixel. More than one, so a branch a few cells wide stays fine on screen.
const CELLS_PER_PIXEL = 1.4
// Unless the visitor prefers reduced motion, the pane thaws and starts again once the crystals
// have had time to cover it (this many steps for each cell along the longer side) and nobody
// has touched it for HOLD seconds. The thaw takes THAW seconds. With reduced motion the pane
// stays frozen, and the piece stops computing once it has settled.
const GROW_STEPS_PER_CELL = 20
const HOLD = 12
const THAW = 7

/**
 * Starts the piece on a canvas. The canvas is sized to its parent element.
 * Returns `{ reset, dispose }`, or `null` when WebGL2 or rendering to a float texture is not
 * available.
 */
export const mount = (canvas, options = {}) => {
  const host = canvas.parentElement
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fixedQuality = options.fixedQuality ?? false

  let renderer
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    })
  } catch {
    return null
  }
  // The growth needs more precision than a half float holds: in a half-float state the frost
  // grows and then wears away. So a device that cannot render to a full float texture does
  // not run the piece.
  if (!renderer.getContext().getExtension('EXT_color_buffer_float')) {
    renderer.dispose()
    return null
  }
  renderer.setPixelRatio(1)
  renderer.autoClear = false

  const triangle = new BufferGeometry()
  triangle.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  )
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const mesh = new Mesh(triangle)
  mesh.frustumCulled = false
  scene.add(mesh)
  const material = (fragmentShader, uniforms, defines = {}) =>
    new ShaderMaterial({
      uniforms,
      defines,
      vertexShader: S.FULLSCREEN_VERT,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    })
  const pass = (mat, renderTarget) => {
    mesh.material = mat
    renderer.setRenderTarget(renderTarget)
    renderer.render(scene, camera)
  }

  // ── simulation
  const texel = new Vector2(1, 1)
  const cells = new Vector2(1, 1)
  const seeds = Array.from({ length: SEED_COUNT }, () => new Vector3())
  const simMat = material(
    S.SIM_FRAG,
    {
      tState: { value: null },
      tAxis: { value: null },
      uTexel: { value: texel },
      uCells: { value: cells },
      uStep: { value: 0 },
      uSeed: { value: Math.random() },
      uReset: { value: 0 },
      uSeeds: { value: seeds },
      uHeatSeg: { value: new Vector4() },
      uHeat: { value: 0 },
      uHeatRadius: { value: 20 },
      uThaw: { value: 0 },
    },
    { SEED_COUNT }
  )
  const reliefMat = material(S.RELIEF_FRAG, { tState: { value: null }, uTexel: { value: texel } })
  const wetMat = material(S.WET_FRAG, { tState: { value: null }, uTexel: { value: texel } })
  const displayMat = material(
    S.DISPLAY_FRAG,
    {
      tRelief: { value: null },
      tWet: { value: null },
      uRes: { value: new Vector2(1, 1) },
      uCells: { value: cells },
      uTime: { value: 0 },
      uFade: { value: 0 },
      uParallax: { value: new Vector2() },
      tAxis: { value: null },
      uSeeds: simMat.uniforms.uSeeds,
      tHalo: { value: null },
      uAge: { value: 0 },
    },
    { SEED_COUNT }
  )

  const stateOptions = {
    type: FloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
  }
  const smoothOptions = {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  }
  let state = [new WebGLRenderTarget(1, 1, stateOptions), new WebGLRenderTarget(1, 1, stateOptions)]
  const relief = new WebGLRenderTarget(1, 1, smoothOptions)
  const wet = new WebGLRenderTarget(1, 1, smoothOptions)
  displayMat.uniforms.tRelief.value = relief.texture
  displayMat.uniforms.tWet.value = wet.texture
  const axisMat = material(S.AXIS_FRAG, { uAspect: { value: 1 }, uSeed: simMat.uniforms.uSeed })
  const axis = new WebGLRenderTarget(1, 1, smoothOptions)
  simMat.uniforms.tAxis.value = axis.texture
  displayMat.uniforms.tAxis.value = axis.texture
  const haloMat = material(S.HALO_FRAG, { tMap: { value: null }, uStep: { value: new Vector2() } })
  const halo = [
    new WebGLRenderTarget(1, 1, smoothOptions),
    new WebGLRenderTarget(1, 1, smoothOptions),
  ]
  displayMat.uniforms.tHalo.value = halo[1].texture

  let stepCount = 0
  const step = () => {
    simMat.uniforms.tState.value = state[0].texture
    simMat.uniforms.uStep.value = stepCount++ % 4096
    pass(simMat, state[1])
    state = [state[1], state[0]]
  }

  // A bare pane with a few specks for the ice to start from: most along the edges, where a
  // real window is coldest, and a few out on the glass.
  let age = 0
  let thawAt = -1
  // with reduced motion: the step count after which the pane counts as settled
  let settledAfter = 0
  const reset = () => {
    const { x: w, y: h } = cells
    seeds.forEach((seed, i) => {
      const along = Math.random()
      const inset = 2 + Math.random() * 10
      const edge = i % 5
      if (edge === 0) seed.set(along * w, inset, 0)
      else if (edge === 1) seed.set(along * w, h - inset, 0)
      else if (edge === 2) seed.set(inset, along * h, 0)
      else if (edge === 3) seed.set(w - inset, along * h, 0)
      else seed.set((0.15 + 0.7 * Math.random()) * w, (0.15 + 0.7 * Math.random()) * h, 0)
      seed.z = 3 + Math.random()
    })
    simMat.uniforms.uSeed.value = Math.random()
    axisMat.uniforms.uAspect.value = w / h
    pass(axisMat, axis)
    simMat.uniforms.uThaw.value = 0
    simMat.uniforms.uHeat.value = 0
    simMat.uniforms.uReset.value = 1
    step()
    simMat.uniforms.uReset.value = 0
    age = 0
    thawAt = -1
    settledAfter = growSteps
  }

  // ── layout
  let width = 1
  let height = 1
  let scale = 1
  let elapsed = 0
  let heatRadius = 14
  let growSteps = 0
  // the canvas may have been cleared (a new size, a return to view) and needs drawing again
  let dirty = true
  const resize = () => {
    const cssW = Math.max(host.clientWidth, 1)
    const cssH = Math.max(host.clientHeight, 1)
    const dpr = Math.min(devicePixelRatio || 1, 2) * scale
    width = Math.max(Math.round(cssW * dpr), 2)
    height = Math.max(Math.round(cssH * dpr), 2)
    renderer.setSize(width, height, false)
    displayMat.uniforms.uRes.value.set(width, height)
    dirty = true

    // CELLS_PER_PIXEL cells per CSS pixel, up to MAX_CELLS along the longer side. The grid is
    // rounded to steps of 16 cells, so a change of a few pixels keeps the frost that is there.
    // A larger one (a rotated phone, a resized window) starts the pane again.
    const k = Math.min(CELLS_PER_PIXEL, MAX_CELLS / Math.max(cssW, cssH))
    const gridW = Math.max(Math.round((cssW * k) / 16) * 16, 32)
    const gridH = Math.max(Math.round((cssH * k) / 16) * 16, 32)
    if (gridW === cells.x && gridH === cells.y) return
    cells.set(gridW, gridH)
    texel.set(1 / gridW, 1 / gridH)
    state.forEach((rt) => rt.setSize(gridW, gridH))
    relief.setSize(gridW, gridH)
    wet.setSize(gridW, gridH)
    axis.setSize(Math.ceil(gridW / 4), Math.ceil(gridH / 4))
    halo.forEach((rt) => rt.setSize(Math.ceil(gridW / 8), Math.ceil(gridH / 8)))
    heatRadius = Math.max(Math.min(gridW, gridH) * 0.05, 14)
    growSteps = Math.max(gridW, gridH) * GROW_STEPS_PER_CELL
    reset()
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // ── interaction: the pointer is warm. Moving it melts a trail; holding it down melts more.
  const pointer = new Vector2(-1, -1)
  const previous = new Vector2(-1, -1)
  const parallax = new Vector2()
  const parallaxTarget = new Vector2()
  let pointerAt = -10
  let touchedAt = -100
  let pressed = false
  let fresh = true
  const onPointerMove = (event) => {
    const rect = host.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = 1 - (event.clientY - rect.top) / rect.height
    pointer.set(x * cells.x, y * cells.y)
    parallaxTarget.set(x * 2 - 1, y * 2 - 1)
    if (fresh) previous.copy(pointer)
    fresh = false
    pointerAt = elapsed
  }
  const onPointerDown = (event) => {
    // a touch starts a new stroke where it lands, not where the last one ended
    fresh = true
    onPointerMove(event)
    pressed = true
  }
  const onPointerUp = (event) => {
    pressed = false
    if (event.pointerType !== 'mouse') pointerAt = -10
  }
  const onPointerLeave = () => {
    pressed = false
    fresh = true
    pointerAt = -10
  }
  // On the canvas, not its parent: the page's own buttons and links sit in the parent too, and
  // pressing one must not count as a touch on the piece.
  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true })
  canvas.addEventListener('pointerup', onPointerUp, { passive: true })
  canvas.addEventListener('pointercancel', onPointerLeave, { passive: true })
  canvas.addEventListener('pointerleave', onPointerLeave, { passive: true })

  // ── loop
  let last = 0
  let raf = 0
  let running = false
  let visible = true
  let frameAvg = 16
  let slowSince = 0
  let owed = 0
  let rate = 1

  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1)
    last = now
    elapsed += dt

    // when the frame budget is missed: first slow the growth, then lower the resolution
    frameAvg += (dt * 1000 - frameAvg) * 0.05
    if (!fixedQuality && elapsed > 2.5 && frameAvg > 24 && (rate > 0.4 || scale > 0.5)) {
      if (elapsed - slowSince > 1.2) {
        if (rate > 0.4) rate = Math.max(0.4, rate * 0.7)
        else {
          scale = Math.max(0.5, scale * 0.85)
          resize()
        }
        slowSince = elapsed
        frameAvg = 16
      }
    } else if (frameAvg <= 24) slowSince = elapsed

    // the pane thaws on its own once it has been frozen and untouched for a while
    const touched = pressed || elapsed - pointerAt < 0.25
    if (touched) {
      touchedAt = elapsed
      // long enough for the melted trail to dry and freeze over again
      settledAfter = Math.max(settledAfter, age + growSteps)
    }
    // With reduced motion nothing thaws, so a pane that has frozen over no longer changes:
    // leave the last frame on the canvas and compute nothing until it is touched or resized.
    if (reduced && !dirty && age > settledAfter) return
    if (!reduced && thawAt < 0 && age > growSteps && elapsed - touchedAt > HOLD) thawAt = elapsed
    let thaw = 0
    if (thawAt >= 0) {
      thaw = (elapsed - thawAt) / THAW
      if (thaw >= 1.25) reset()
    }
    simMat.uniforms.uThaw.value = thawAt >= 0 ? Math.min(thaw, 1) + 1e-4 : 0

    owed += dt * STEPS_PER_SECOND * rate * (reduced ? 0.35 : 1)
    const steps = Math.min(Math.floor(owed), MAX_STEPS_PER_FRAME)
    owed = Math.min(owed - steps, MAX_STEPS_PER_FRAME)
    const heat = touched ? 1 : 0
    simMat.uniforms.uHeatRadius.value = heatRadius * (pressed ? 1.8 : 1)
    for (let i = 0; i < steps; i++) {
      // the stroke since the last frame, a part of it in each step
      const a = i / steps
      const b = (i + 1) / steps
      simMat.uniforms.uHeatSeg.value.set(
        previous.x + (pointer.x - previous.x) * a,
        previous.y + (pointer.y - previous.y) * a,
        previous.x + (pointer.x - previous.x) * b,
        previous.y + (pointer.y - previous.y) * b
      )
      simMat.uniforms.uHeat.value = heat
      step()
    }
    age += steps
    if (steps > 0) previous.copy(pointer)

    reliefMat.uniforms.tState.value = state[0].texture
    pass(reliefMat, relief)
    wetMat.uniforms.tState.value = state[0].texture
    pass(wetMat, wet)
    // first pass: taps four cells apart; second: one and a half texels of the small target
    haloMat.uniforms.tMap.value = relief.texture
    haloMat.uniforms.uStep.value.set(texel.x * 4, texel.y * 4)
    pass(haloMat, halo[0])
    haloMat.uniforms.tMap.value = halo[0].texture
    haloMat.uniforms.uStep.value.set(1.5 / halo[0].width, 1.5 / halo[0].height)
    pass(haloMat, halo[1])
    const aged = Math.min(age / growSteps, 1)
    displayMat.uniforms.uAge.value = aged * aged * (3 - 2 * aged)

    parallax.lerp(parallaxTarget, reduced ? 0 : 1 - Math.exp(-dt * 2.5))
    displayMat.uniforms.uParallax.value.copy(parallax)
    displayMat.uniforms.uTime.value = reduced ? 0 : elapsed % 3600
    displayMat.uniforms.uFade.value = Math.min(elapsed / 1.2, 1)
    pass(displayMat, null)
    dirty = false
  }

  const update = () => {
    const should = visible && !document.hidden
    if (should && !running) {
      running = true
      // a browser may drop a canvas's picture while it is out of sight
      dirty = true
      last = performance.now()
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
    reset,
    dispose: () => {
      running = false
      cancelAnimationFrame(raf)
      intersection.disconnect()
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', update)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerLeave)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      ;[...state, relief, wet, axis, ...halo].forEach((rt) => rt.dispose())
      ;[simMat, reliefMat, wetMat, axisMat, haloMat, displayMat].forEach((mat) => mat.dispose())
      triangle.dispose()
      renderer.dispose()
    },
  }
}
