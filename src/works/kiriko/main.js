import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  ShaderMaterial,
  Matrix3,
  Vector2,
  Vector3,
  Color,
} from 'three'

import * as S from './shaders.js'

// The cuts, each with the colour cased over the clear glass. The colour is what one layer lets
// through, red, green and blue, from 0 to 1.
const CUTS = [
  { tint: '#0a3bd9' }, // 0: 菊繋ぎ (kiku-tsunagi), 瑠璃
  { tint: '#e0101f' }, // 1: 麻の葉 (asanoha), 紅
  { tint: '#7a12c8' }, // 2: 七宝 (shippō), 紫
]
const FOV = 30
// Where the camera looks, and how far it stands at the widest
const TARGET = new Vector3(0, 0.4, 0)
const DISTANCE = 3.5
const ELEVATION = 0.5
const ELEVATION_RANGE = [0.18, 1.05]
// Radians per second while nobody is turning it
const IDLE_SPIN = 0.14
// Seconds the wheel takes to cut a new pattern round the cup
const CUT_TIME = 2.4
// The most pixels drawn per frame: every one of them is traced through the glass
const MAX_PIXELS = 1_800_000

/**
 * Starts the piece on a canvas. The canvas is sized to its parent element.
 * Returns `{ setCut, dispose }`, or `null` when WebGL2 is not available.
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
  renderer.setPixelRatio(1)

  const triangle = new BufferGeometry()
  triangle.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  )
  const tints = CUTS.map(({ tint }) => new Color(tint))
  const material = new ShaderMaterial({
    uniforms: {
      uRes: { value: new Vector2(1, 1) },
      uCamPos: { value: new Vector3() },
      uCamRot: { value: new Matrix3() },
      uFocal: { value: 1 / (2 * Math.tan((FOV * Math.PI) / 360)) },
      uOffset: { value: new Vector2() },
      uSpin: { value: 0 },
      uCut: { value: 0 },
      uPrev: { value: 0 },
      uMix: { value: 1 },
      uTint: { value: tints[0].clone() },
      uFade: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: S.FULLSCREEN_VERT,
    fragmentShader: S.KIRIKO_FRAG,
    depthTest: false,
    depthWrite: false,
  })
  const uniforms = material.uniforms
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const mesh = new Mesh(triangle, material)
  mesh.frustumCulled = false
  scene.add(mesh)

  // ── layout
  let scale = 1
  let distance = DISTANCE
  let dirty = true
  const resize = () => {
    const cssW = Math.max(host.clientWidth, 1)
    const cssH = Math.max(host.clientHeight, 1)
    let dpr = Math.min(devicePixelRatio || 1, 1.25) * scale
    dpr = Math.min(dpr, Math.sqrt(MAX_PIXELS / (cssW * cssH)))
    const width = Math.max(Math.round(cssW * dpr), 2)
    const height = Math.max(Math.round(cssH * dpr), 2)
    renderer.setSize(width, height, false)
    uniforms.uRes.value.set(width, height)
    const aspect = cssW / cssH
    // On a narrow screen, step back until the cup and its shadow fit across.
    distance = DISTANCE * Math.max(1, 1.05 / aspect)
    // On a tall one, the cup sits a little above the centre.
    uniforms.uOffset.value.set(0, aspect < 1 ? 0.04 : 0)
    dirty = true
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // ── the cuts
  let cut = 0
  let cutAt = -CUT_TIME
  const target = tints[0].clone()
  // While the wheel is still going round, a new cut is refused: the half-cut pattern would
  // otherwise vanish at once. Returns whether the cut was started.
  const cutting = () => !reduced && elapsed - cutAt < CUT_TIME
  const setCut = (index) => {
    if (cutting()) return false
    uniforms.uPrev.value = uniforms.uCut.value
    cut = ((index % CUTS.length) + CUTS.length) % CUTS.length
    uniforms.uCut.value = cut
    cutAt = elapsed
    target.copy(tints[cut])
    dirty = true
    return true
  }

  // ── interaction: drag to turn the cup (and tilt the view), tap to cut another pattern.
  // Only a press on the canvas itself counts: the page's own buttons and links share its parent,
  // and capturing their pointer would swallow their clicks. One pointer at a time: a second
  // finger would otherwise take over the drag from where the first one is. Only the main button:
  // a right click opens the menu.
  let spin = 0.4
  let spinVelocity = 0
  let elevation = ELEVATION
  let pointerId = null
  let lastX = 0
  let lastY = 0
  let lastT = 0
  let downX = 0
  let downY = 0
  let downAt = 0
  let lastMoveAt = -10
  const onPointerDown = (event) => {
    if (event.target !== canvas || pointerId !== null || event.button !== 0) return
    pointerId = event.pointerId
    lastX = downX = event.clientX
    lastY = downY = event.clientY
    lastT = downAt = event.timeStamp
    spinVelocity = 0
    canvas.setPointerCapture?.(event.pointerId)
  }
  const onPointerMove = (event) => {
    if (event.pointerId !== pointerId) return
    const size = Math.min(host.clientWidth, host.clientHeight) || 1
    const dx = (event.clientX - lastX) / size
    const dy = (event.clientY - lastY) / size
    const dt = Math.max((event.timeStamp - lastT) / 1000, 1 / 240)
    lastX = event.clientX
    lastY = event.clientY
    lastT = event.timeStamp
    spin -= dx * 3.2
    // the turn's speed, smoothed over the last few moves, carries on when the drag ends
    spinVelocity += ((-dx * 3.2) / dt - spinVelocity) * 0.5
    elevation = Math.min(Math.max(elevation + dy * 1.4, ELEVATION_RANGE[0]), ELEVATION_RANGE[1])
    lastMoveAt = elapsed
    dirty = true
  }
  const onPointerUp = (event) => {
    if (event.pointerId !== pointerId) return
    pointerId = null
    const moved = Math.hypot(event.clientX - downX, event.clientY - downY)
    if (moved < 8 && event.timeStamp - downAt < 400 && setCut(cut + 1)) spinVelocity = 0
    lastMoveAt = elapsed
  }
  // A drag that ends without a release (the browser took the gesture over, or the capture was
  // lost while the pointer was elsewhere) is let go of, and never counts as a tap. After an
  // ordinary release this finds the pointer already let go of.
  const onPointerLost = (event) => {
    if (event.pointerId !== pointerId) return
    pointerId = null
    lastMoveAt = elapsed
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerLost)
  canvas.addEventListener('lostpointercapture', onPointerLost)

  // ── loop
  const right = new Vector3()
  const up = new Vector3()
  const back = new Vector3()
  const worldUp = new Vector3(0, 1, 0)
  let elapsed = 0
  let last = 0
  let raf = 0
  let running = false
  let visible = true
  let frameAvg = 16
  let slowSince = 0

  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1)
    last = now
    elapsed += dt

    // adaptive resolution: step down while the frame budget is missed
    if (dirty) frameAvg += (dt * 1000 - frameAvg) * 0.05
    if (!fixedQuality && elapsed > 2 && frameAvg > 26 && scale > 0.45) {
      if (elapsed - slowSince > 1) {
        scale = Math.max(0.45, scale * 0.85)
        slowSince = elapsed
        frameAvg = 16
        resize()
      }
    } else if (frameAvg <= 26) slowSince = elapsed

    // the turn: the drag's momentum, easing back into the idle spin
    if (pointerId === null) {
      const idle = reduced ? 0 : IDLE_SPIN
      const pull = elapsed - lastMoveAt > 2 ? idle : 0
      spinVelocity += (pull - spinVelocity) * (1 - Math.exp(-dt * 1.4))
      if (Math.abs(spinVelocity) > 1e-4) {
        spin += spinVelocity * dt
        dirty = true
      }
    }

    const mix = reduced ? 1 : Math.min((elapsed - cutAt) / CUT_TIME, 1)
    if (uniforms.uMix.value !== mix) dirty = true
    uniforms.uMix.value = mix
    const tint = uniforms.uTint.value
    if (!tint.equals(target)) {
      tint.lerp(target, reduced ? 1 : 1 - Math.exp(-dt * 2.5))
      dirty = true
    }

    const fade = reduced ? 1 : Math.min(elapsed / 1.2, 1)
    if (uniforms.uFade.value !== fade) dirty = true
    uniforms.uFade.value = fade

    if (!dirty) return
    dirty = false

    const cp = uniforms.uCamPos.value
    cp.set(0, Math.sin(elevation), Math.cos(elevation)).multiplyScalar(distance).add(TARGET)
    back.copy(cp).sub(TARGET).normalize()
    right.crossVectors(worldUp, back).normalize()
    up.crossVectors(back, right)
    uniforms.uCamRot.value.set(right.x, up.x, back.x, right.y, up.y, back.y, right.z, up.z, back.z)
    uniforms.uSpin.value = spin
    uniforms.uTime.value = elapsed

    renderer.setRenderTarget(null)
    renderer.render(scene, camera)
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
    setCut,
    dispose: () => {
      running = false
      cancelAnimationFrame(raf)
      intersection.disconnect()
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', update)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerLost)
      canvas.removeEventListener('lostpointercapture', onPointerLost)
      triangle.dispose()
      material.dispose()
      renderer.dispose()
    },
  }
}
