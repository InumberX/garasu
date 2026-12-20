import {
  WebGLRenderer,
  WebGLRenderTarget,
  Scene,
  OrthographicCamera,
  PerspectiveCamera,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  InstancedBufferGeometry,
  InstancedBufferAttribute,
  DynamicDrawUsage,
  ShaderMaterial,
  Matrix3,
  Matrix4,
  Vector3,
  LinearFilter,
} from 'three'

import { STEP, createMarbles, random, slope, step } from './physics.js'
import * as S from './shaders.js'

// The marbles. A tint is the colour the glass lets through across one diameter, red, green and
// blue from 0 to 1; a vane is the colour of the petals inside a cat's eye.
const GLASS = {
  ramune: [0.8, 0.95, 0.93],
  clear: [0.93, 0.96, 0.95],
  green: [0.76, 0.92, 0.8],
  blue: [0.76, 0.87, 0.97],
  amber: [0.96, 0.82, 0.6],
}
const VANE = {
  red: [0.86, 0.1, 0.09],
  cobalt: [0.08, 0.22, 0.82],
  yellow: [0.96, 0.76, 0.08],
  green: [0.06, 0.58, 0.32],
  orange: [0.96, 0.42, 0.06],
  white: [0.93, 0.93, 0.9],
  pink: [0.95, 0.42, 0.58],
}
const SMALL = 0.085
const LARGE = 0.125
const MARBLES = [
  // two large ones
  { r: LARGE, tint: 'ramune' },
  { r: LARGE, tint: 'clear', vane: 'red' },
  // plain ramune marbles, the kind that stops a bottle
  ...['ramune', 'ramune', 'ramune', 'ramune', 'ramune', 'ramune', 'clear', 'clear', 'clear'].map(
    (tint) => ({ r: SMALL, tint })
  ),
  ...['green', 'green', 'blue', 'blue', 'blue', 'amber'].map((tint) => ({ r: SMALL, tint })),
  // cat's eyes
  ...['red', 'cobalt', 'yellow', 'green', 'orange', 'white', 'pink', 'red', 'cobalt', 'yellow']
    .concat(['green', 'orange', 'cobalt', 'pink', 'white'])
    .map((vane) => ({ r: SMALL, tint: 'clear', vane })),
]
// The steepest the dish tips, while the visitor holds it, and how far it sways by itself.
const MAX_TILT = (6 * Math.PI) / 180
const IDLE_TILT = (0.8 * Math.PI) / 180
// Seconds for one slow sway round, and how long after the visitor lets go it starts again
const IDLE_PERIOD = 15
const IDLE_AFTER = 3
// The camera's vertical field of view, and the share of the shorter side the dish's outer
// edge fills
const FOV = 30
const FILL = 0.45
// The rim's outer radius, in the floor's radii (RIM_OUT in the shaders)
const RIM_OUT = 1.16
// The sun, towards it, in the world: high, to the upper left
const SUN = new Vector3(-0.42, 0.5, 0.76).normalize()
const MAX_PIXELS = 2_400_000
const MAX_STEPS_PER_FRAME = 16

/**
 * Starts the piece on a canvas. The canvas is sized to its parent element.
 * Returns `{ dispose }`, or `null` when WebGL2 is not available.
 */
export const mount = (canvas, options = {}) => {
  const host = canvas.parentElement
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fixedQuality = options.fixedQuality ?? false
  // CSS pixels at the bottom that the page covers with its own controls
  const bottomInset = options.bottomInset ?? 0

  let renderer
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
    })
  } catch {
    return null
  }
  renderer.setPixelRatio(1)
  renderer.autoClear = false
  renderer.setClearColor(0xf7f7f7, 1)

  // ── the marbles
  const count = Math.min(MARBLES.length, S.MAX_MARBLES)
  const marbles = createMarbles(
    MARBLES.slice(0, count).map(({ r }) => r),
    1,
    random(Math.floor(Math.random() * 2 ** 31))
  )
  // a gentle start: each one already drifting a little, unless the visitor prefers stillness
  for (let i = 0; i < count && !reduced; i++) {
    marbles.vx[i] = (Math.random() - 0.5) * 0.6
    marbles.vy[i] = (Math.random() - 0.5) * 0.6
  }
  const tints = new Float32Array(S.MAX_MARBLES * 3)
  const vanes = new Float32Array(S.MAX_MARBLES * 4)
  MARBLES.slice(0, count).forEach(({ tint, vane }, i) => {
    tints.set(GLASS[tint], i * 3)
    if (vane) vanes.set([...VANE[vane], 1], i * 4)
  })
  const placed = new Float32Array(S.MAX_MARBLES * 4)

  // ── the dish's tilt, and the frames it turns between
  const toWorld = new Matrix3()
  const toDish = new Matrix3()
  const light = new Vector3()
  const win = SUN.clone()
  const winU = new Vector3().crossVectors(win, new Vector3(0, 0, 1)).normalize()
  const winV = new Vector3().crossVectors(winU, win)
  // The tilt as a vector along the floor: its direction is downhill, its length the angle.
  let tiltX = 0
  let tiltY = 0
  const setFrames = () => {
    const angle = Math.hypot(tiltX, tiltY)
    const dx = angle > 0 ? tiltX / angle : 1
    const dy = angle > 0 ? tiltY / angle : 0
    // turned about the line across the slope, so the downhill edge goes down
    const kx = -dy
    const ky = dx
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const t = 1 - c
    toWorld.set(
      c + t * kx * kx,
      t * kx * ky,
      s * ky,
      t * kx * ky,
      c + t * ky * ky,
      -s * kx,
      -s * ky,
      s * kx,
      c
    )
    toDish.copy(toWorld).transpose()
    light.copy(SUN).applyMatrix3(toDish)
  }
  setFrames()

  // ── the camera, straight above the dish
  const camera = new PerspectiveCamera(FOV, 1, 1, 10)
  const projView = new Matrix4()
  const invProjView = new Matrix4()
  const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  // ── pass 1: the floor
  const triangle = new BufferGeometry()
  triangle.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  )
  const floorTarget = new WebGLRenderTarget(2, 2, {
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  })
  const floorMat = new ShaderMaterial({
    uniforms: {
      uInvProjView: { value: invProjView },
      uCam: { value: camera.position },
      uToDish: { value: toDish },
      uLight: { value: light },
      uCount: { value: count },
      uMarble: { value: placed },
      uTint: { value: tints },
      uVane: { value: vanes },
      uWin: { value: win },
      uWinU: { value: winU },
      uWinV: { value: winV },
    },
    vertexShader: S.FULLSCREEN_VERT,
    fragmentShader: S.FLOOR_FRAG,
    depthTest: false,
    depthWrite: false,
  })
  const floorScene = new Scene()
  const floorMesh = new Mesh(triangle, floorMat)
  floorMesh.frustumCulled = false
  floorScene.add(floorMesh)

  // ── pass 2: the floor on screen, then the marbles
  const displayMat = new ShaderMaterial({
    uniforms: { tFloor: { value: floorTarget.texture }, uFade: { value: 0 } },
    vertexShader: S.FULLSCREEN_VERT,
    fragmentShader: S.DISPLAY_FRAG,
    depthTest: false,
    depthWrite: false,
  })
  const displayScene = new Scene()
  const displayMesh = new Mesh(triangle, displayMat)
  displayMesh.frustumCulled = false
  displayScene.add(displayMesh)

  const quad = new InstancedBufferGeometry()
  quad.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
  )
  quad.setIndex([0, 1, 2, 0, 2, 3])
  const aMarble = new InstancedBufferAttribute(new Float32Array(count * 3), 3)
  const aQuat = new InstancedBufferAttribute(new Float32Array(count * 4), 4)
  aMarble.setUsage(DynamicDrawUsage)
  aQuat.setUsage(DynamicDrawUsage)
  quad.setAttribute('aMarble', aMarble)
  quad.setAttribute('aQuat', aQuat)
  quad.setAttribute('aTint', new InstancedBufferAttribute(tints.slice(0, count * 3), 3))
  quad.setAttribute('aVane', new InstancedBufferAttribute(vanes.slice(0, count * 4), 4))
  quad.instanceCount = count
  const marbleMat = new ShaderMaterial({
    uniforms: {
      uCam: { value: camera.position },
      uToDish: { value: toDish },
      uToWorld: { value: toWorld },
      uProjView: { value: projView },
      uSun: { value: SUN },
      tFloor: { value: floorTarget.texture },
      uFade: { value: 0 },
      uWin: { value: win },
      uWinU: { value: winU },
      uWinV: { value: winV },
    },
    vertexShader: S.MARBLE_VERT,
    fragmentShader: S.MARBLE_FRAG,
    transparent: true,
    depthTest: true,
    depthWrite: true,
  })
  const marbleScene = new Scene()
  const marbleMesh = new Mesh(quad, marbleMat)
  marbleMesh.frustumCulled = false
  marbleScene.add(marbleMesh)

  // ── layout
  let scale = 1
  let dirty = true
  // the dish's centre on the canvas, and the floor's radius, in CSS pixels
  let centreX = 0
  let centreY = 0
  let floorPx = 1
  const resize = () => {
    const cssW = Math.max(host.clientWidth, 1)
    const cssH = Math.max(host.clientHeight, 1)
    let dpr = Math.min(devicePixelRatio || 1, 1.5) * scale
    dpr = Math.min(dpr, Math.sqrt(MAX_PIXELS / (cssW * cssH)))
    const width = Math.max(Math.round(cssW * dpr), 2)
    const height = Math.max(Math.round(cssH * dpr), 2)
    renderer.setSize(width, height, false)
    floorTarget.setSize(width, height)

    // The dish sits in the middle of the part of the canvas the page leaves uncovered: the
    // camera's view is taller by the covered part, and the canvas shows its lower part.
    const inset = Math.min(bottomInset, cssH * 0.5)
    const open = cssH - inset
    const rimPx = FILL * Math.min(cssW, open)
    floorPx = rimPx / RIM_OUT
    centreX = cssW / 2
    centreY = open / 2
    const unitsPerPx = RIM_OUT / rimPx
    const tan = Math.tan((FOV * Math.PI) / 360)
    const distance = (unitsPerPx * (cssH + inset)) / (2 * tan)
    camera.aspect = cssW / (cssH + inset)
    camera.near = distance * 0.6
    camera.far = distance * 1.4
    camera.setViewOffset(cssW, cssH + inset, 0, inset, cssW, cssH)
    camera.position.set(0, 0, distance)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    invProjView.copy(projView).invert()
    dirty = true
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // ── interaction: hold and drag to tip the dish towards the pointer; let go and it settles
  // level. The events are taken on the canvas, not its parent: the page's own buttons and links
  // share the parent, and capturing their pointer would swallow their clicks. One pointer at a
  // time, and only the main button: a right click opens the menu.
  let pointerId = null
  let targetX = 0
  let targetY = 0
  let releasedAt = -IDLE_AFTER
  const aim = (event) => {
    const rect = canvas.getBoundingClientRect()
    let x = (event.clientX - rect.left - centreX) / floorPx
    let y = -(event.clientY - rect.top - centreY) / floorPx
    const length = Math.hypot(x, y)
    if (length > 1) {
      x /= length
      y /= length
    }
    targetX = x * MAX_TILT
    targetY = y * MAX_TILT
  }
  const onPointerDown = (event) => {
    if (pointerId !== null || event.button !== 0) return
    pointerId = event.pointerId
    canvas.setPointerCapture?.(event.pointerId)
    aim(event)
  }
  const onPointerMove = (event) => {
    if (event.pointerId === pointerId) aim(event)
  }
  // A release, or a drag that ends without one (the browser took the gesture over, or the
  // capture was lost): the dish goes back to level.
  const release = (event) => {
    if (event.pointerId !== pointerId) return
    pointerId = null
    targetX = 0
    targetY = 0
    releasedAt = elapsed
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener('lostpointercapture', release)
  const restored = () => {
    dirty = true
  }
  canvas.addEventListener('webglcontextrestored', restored)

  // ── loop
  let elapsed = 0
  let last = 0
  let raf = 0
  let running = false
  let visible = true
  let frameAvg = 16
  let slowSince = 0
  let pending = 0
  let idleTime = 0

  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1)
    last = now
    elapsed += dt

    // adaptive resolution: step down while the frame budget is missed
    frameAvg += (dt * 1000 - frameAvg) * 0.05
    if (!fixedQuality && elapsed > 2.5 && frameAvg > 24 && scale > 0.5) {
      if (elapsed - slowSince > 1) {
        scale = Math.max(0.5, scale * 0.85)
        slowSince = elapsed
        frameAvg = 16
        resize()
      }
    } else if (frameAvg <= 24) slowSince = elapsed

    // the tilt: towards the pointer while held; otherwise a slow sway, which fades in
    let goalX = targetX
    let goalY = targetY
    if (pointerId === null && !reduced && elapsed - releasedAt > IDLE_AFTER) {
      idleTime += dt
      const a = (idleTime / IDLE_PERIOD) * Math.PI * 2
      const fade = Math.min((elapsed - releasedAt - IDLE_AFTER) / 3, 1)
      goalX = Math.cos(a) * IDLE_TILT * fade
      goalY = Math.sin(a) * IDLE_TILT * fade
    }
    const ease = 1 - Math.exp(-dt * (pointerId === null ? 3 : 9))
    const nextX = tiltX + (goalX - tiltX) * ease
    const nextY = tiltY + (goalY - tiltY) * ease
    if (Math.abs(nextX - tiltX) + Math.abs(nextY - tiltY) > 1e-7) dirty = true
    tiltX = nextX
    tiltY = nextY
    setFrames()

    // the marbles, in fixed steps
    const angle = Math.hypot(tiltX, tiltY)
    const [gx, gy] = angle > 0 ? slope(angle, tiltX / angle, tiltY / angle) : [0, 0]
    pending += dt
    let steps = 0
    while (pending >= STEP && steps < MAX_STEPS_PER_FRAME) {
      step(marbles, gx, gy, STEP)
      pending -= STEP
      steps++
    }
    if (steps === MAX_STEPS_PER_FRAME) pending = 0
    let moving = false
    for (let i = 0; i < count; i++) {
      if (marbles.vx[i] !== 0 || marbles.vy[i] !== 0) moving = true
      placed[i * 4] = marbles.x[i]
      placed[i * 4 + 1] = marbles.y[i]
      placed[i * 4 + 2] = marbles.r[i]
      aMarble.setXYZ(i, marbles.x[i], marbles.y[i], marbles.r[i])
      const o = i * 4
      aQuat.setXYZW(i, marbles.q[o], marbles.q[o + 1], marbles.q[o + 2], marbles.q[o + 3])
    }
    if (moving) dirty = true

    const fade = reduced ? 1 : Math.min(elapsed / 1.2, 1)
    if (displayMat.uniforms.uFade.value !== fade) dirty = true
    displayMat.uniforms.uFade.value = fade
    marbleMat.uniforms.uFade.value = fade

    if (!dirty) return
    dirty = false
    aMarble.needsUpdate = true
    aQuat.needsUpdate = true

    renderer.setRenderTarget(floorTarget)
    renderer.render(floorScene, ortho)
    renderer.setRenderTarget(null)
    renderer.clear(true, true, false)
    renderer.render(displayScene, ortho)
    renderer.render(marbleScene, camera)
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
      floorTarget.dispose()
      ;[floorMat, displayMat, marbleMat].forEach((mat) => mat.dispose())
      triangle.dispose()
      quad.dispose()
      renderer.dispose()
    },
  }
}
