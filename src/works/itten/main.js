import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Euler,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  OneFactor,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'

import { buildInSteps } from './glass.js'
import * as S from './shaders.js'
import { EYE } from './shards.js'
import { alignment, angleBetween, lagBehind, swing, swingView, turnBetween } from './view.js'
import { seedOf, WORDS } from './words.js'

// What the view holds at the distance of the character: at least this far up and down, and this
// far to each side. The eye may not step back on a narrow screen (the shards only meet at its
// distance), so the angle of view opens instead.
const HALF_HEIGHT = 1.85
const HALF_WIDTH = 1.5
// How far the camera may go down and up (radians), and turn per CSS px of a drag.
const PITCH_MIN = -0.08
const PITCH_MAX = 0.95
const TURN_PER_PX = 0.0052
// Let go this close to the place (radians), the camera settles into it.
const CATCH = 0.14
// The fastest the camera carries on turning after a flick (radians per second).
const FLICK_MAX = 3
// Seconds without a touch before the camera starts to swing by itself again.
const IDLE = 9
// How long (s) one character takes to give way to the next.
const CHANGE = 1.7
// A press that moves less than this (CSS px) is a click, not a drag.
const CLICK_SLOP = 6
// About how long (ms) a frame spends on the glass of the character to come: the step under way
// when the time is up is still finished.
const PREPARE = 3
const MAX_PIXELS = 3_000_000
const SHADOW_SIZE = 1024

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

/**
 * Starts the piece on a canvas. The canvas is sized to its parent element.
 * Returns `{ dispose }`, or `null` when WebGL2 or drawing to half floating point targets
 * is not available.
 */
export const mount = (canvas) => {
  const host = canvas.parentElement
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  let renderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false })
  } catch {
    return null
  }
  // the thickness of the glass is added up in a half floating point target, which either
  // extension allows
  const { capabilities, extensions } = renderer
  const drawsHalfFloat =
    extensions.has('EXT_color_buffer_float') || extensions.has('EXT_color_buffer_half_float')
  if (!capabilities.isWebGL2 || !drawsHalfFloat) {
    renderer.dispose()
    return null
  }
  renderer.setPixelRatio(1)
  renderer.autoClear = false
  renderer.setClearColor(0x000000, 0)

  // ── targets
  const options = {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
  }
  const depthTarget = new WebGLRenderTarget(2, 2, { ...options, samples: 4 })
  const roomTarget = new WebGLRenderTarget(2, 2, options)
  const shadowTargets = [0, 1].map(() => new WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, options))

  // ── materials. Every pass reads the same uniforms, set once a frame or once a character.
  const uniforms = {
    uTurn: { value: new Matrix4() },
    uSight: { value: new Vector3(0, 0, EYE) },
    uTime: { value: 0 },
    uAppear: { value: 1 },
    uAlign: { value: 0 },
    uFade: { value: 1 },
    uRes: { value: new Vector2(1, 1) },
    uAspect: { value: 1 },
    uEye: { value: new Vector3() },
    uUnproject: { value: new Matrix4() },
    tDepth: { value: depthTarget.texture },
    tRoom: { value: roomTarget.texture },
    tShadow: { value: shadowTargets[0].texture },
  }
  const adding = {
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  }
  const material = (vertexShader, fragmentShader, settings, own = {}) =>
    new ShaderMaterial({
      uniforms: { ...uniforms, ...own },
      vertexShader,
      fragmentShader,
      side: DoubleSide,
      ...settings,
    })
  const flat = { depthTest: false, depthWrite: false }
  const blurUniforms = {
    tMap: { value: null },
    uStep: { value: new Vector2() },
    uFirst: { value: true },
  }
  const glassMaterials = {
    depth: material(S.GLASS_VERT, S.DEPTH_FRAG, adding),
    shadow: material(S.SHADOW_VERT, S.SHADOW_FRAG, adding),
    surface: material(S.GLASS_VERT, S.GLASS_FRAG, {}),
    glint: material(S.GLASS_VERT, S.GLINT_FRAG, adding),
  }
  const screenMaterials = {
    blur: material(S.FULLSCREEN_VERT, S.BLUR_FRAG, flat, blurUniforms),
    room: material(S.FULLSCREEN_VERT, S.ROOM_FRAG, flat),
    show: material(S.FULLSCREEN_VERT, S.SHOW_FRAG, flat),
  }

  const triangle = new BufferGeometry()
  triangle.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  )
  const sceneOf = (geometry) => {
    const scene = new Scene()
    const mesh = new Mesh(geometry, screenMaterials.room)
    mesh.frustumCulled = false
    scene.add(mesh)
    return { scene, mesh }
  }
  const screen = sceneOf(triangle)
  const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const camera = new PerspectiveCamera(30, 1, 0.1, 40)

  const drawScreen = (target, mat) => {
    screen.mesh.material = mat
    renderer.setRenderTarget(target)
    renderer.render(screen.scene, ortho)
  }

  // ── the characters. Breaking one takes long enough to be seen as a halt, so the next one is
  // prepared a little every frame, and only what is left of it is done when it comes up.
  const geometries = new Map()
  let coming = null
  const prepare = (index, until) => {
    if (geometries.has(index)) return
    if (coming?.index !== index)
      coming = { index, steps: buildInSteps(WORDS[index], seedOf(index)) }
    do {
      const { done, value } = coming.steps.next()
      if (done) {
        geometries.set(index, value)
        coming = null
        return
      }
    } while (performance.now() < until)
  }

  // Brings a character up, turned so that its one place is where `place` says.
  const bringUp = (index, yaw) => {
    prepare(index, Infinity)
    const place = { yaw, pitch: (WORDS[index].from * Math.PI) / 180 }
    return {
      index,
      place,
      ...sceneOf(geometries.get(index)),
      turn: new Matrix4().makeRotationFromEuler(new Euler(-place.pitch, place.yaw, 0, 'YXZ')),
      appear: reduced ? 1 : 0,
    }
  }

  // ── the view. `side` is the side of the place the swing starts from.
  let side = 1
  let swingTime = 0
  const start = swing(0, side)
  let word = bringUp(0, 0)
  let leaving = null
  // a click while one character gives way to the next is kept until that is done
  let waiting = false
  const view = { yaw: start.yaw, pitch: word.place.pitch + start.pitch }
  // how the camera moves: 'swing' by itself, 'free' in the hand of the viewer, 'settle' into
  // the place
  let mode = reduced ? 'free' : 'swing'
  let idle = 0
  // how far the camera was from the swing when it began to join it, and how long (s) ago
  let lag = { yaw: 0, pitch: 0 }
  let joining = 0
  const speed = { yaw: 0, pitch: 0 }
  let dirty = true

  const joinSwing = () => {
    lag = lagBehind(view, word.place, swingTime, side)
    joining = 0
  }

  const following = () => (word.index + 1) % WORDS.length
  const next = () => {
    waiting = leaving !== null
    if (waiting) return
    // the next place is off to one side of where the camera now stands
    side = -side
    const offset = swing(0, side)
    leaving = reduced ? null : word
    word = bringUp(following(), view.yaw - offset.yaw)
    if (mode === 'settle') mode = 'free'
    swingTime = 0
    // each place has its own height, so the camera eases over to the new swing
    joinSwing()
    idle = 0
    dirty = true
  }

  // ── layout
  let cssW = 1
  let cssH = 1
  const resize = () => {
    cssW = Math.max(host.clientWidth, 1)
    cssH = Math.max(host.clientHeight, 1)
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (cssW * cssH)))
    const width = Math.max(Math.round(cssW * dpr), 1)
    const height = Math.max(Math.round(cssH * dpr), 1)
    renderer.setSize(width, height, false)
    depthTarget.setSize(width, height)
    roomTarget.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
    uniforms.uRes.value.set(width, height)
    camera.aspect = width / height
    uniforms.uAspect.value = camera.aspect
    const half = Math.max(HALF_HEIGHT, HALF_WIDTH / camera.aspect)
    camera.fov = (Math.atan(half / EYE) * 360) / Math.PI
    camera.updateProjectionMatrix()
    dirty = true
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // ── interaction: a drag turns the camera, a click (a tap) brings the next character. The
  // events are taken on the canvas, not its parent: the page's own buttons share the parent.
  let press = null
  const onPointerDown = (event) => {
    if (event.button !== 0 || press) return
    press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      at: event.timeStamp,
    }
    // caught in the hand, the camera stops turning
    speed.yaw = speed.pitch = 0
    canvas.setPointerCapture?.(event.pointerId)
  }
  const onPointerMove = (event) => {
    if (!press || event.pointerId !== press.id) return
    if (
      !press.moved &&
      Math.hypot(event.clientX - press.startX, event.clientY - press.startY) <= CLICK_SLOP
    )
      return
    press.moved = true
    waiting = false
    mode = 'free'
    idle = 0
    const yaw = -(event.clientX - press.x) * TURN_PER_PX
    const pitch = (event.clientY - press.y) * TURN_PER_PX
    const dt = Math.max((event.timeStamp - press.at) / 1000, 0.004)
    speed.yaw = clamp(speed.yaw * 0.6 + (yaw / dt) * 0.4, -FLICK_MAX, FLICK_MAX)
    speed.pitch = clamp(speed.pitch * 0.6 + (pitch / dt) * 0.4, -FLICK_MAX, FLICK_MAX)
    view.yaw += yaw
    view.pitch = clamp(view.pitch + pitch, PITCH_MIN, PITCH_MAX)
    press.x = event.clientX
    press.y = event.clientY
    press.at = event.timeStamp
    dirty = true
  }
  const onPointerUp = (event) => {
    if (!press || event.pointerId !== press.id) return
    const { moved, at } = press
    press = null
    idle = 0
    // held still before letting go: nothing carries on
    if (reduced || event.timeStamp - at > 80) speed.yaw = speed.pitch = 0
    if (!moved && event.type === 'pointerup') next()
    dirty = true
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  const restored = () => {
    dirty = true
  }
  canvas.addEventListener('webglcontextrestored', restored)

  const moveCamera = (dt) => {
    if (press) return
    if (mode === 'swing') {
      swingTime += dt
      joining += dt
      Object.assign(view, swingView(word.place, swingTime, side, lag, joining))
      return
    }
    if (mode === 'free') {
      if (Math.hypot(speed.yaw, speed.pitch) > 0.02) {
        view.yaw += speed.yaw * dt
        view.pitch = clamp(view.pitch + speed.pitch * dt, PITCH_MIN, PITCH_MAX)
        const slow = Math.exp(-dt * 4)
        speed.yaw *= slow
        speed.pitch *= slow
        dirty = true
      }
      const slowEnough = Math.hypot(speed.yaw, speed.pitch) < 0.5
      if (slowEnough && angleBetween(view, word.place) < CATCH) {
        mode = 'settle'
        dirty = true
      }
    }
    if (mode === 'settle' && angleBetween(view, word.place) > 0.0002) {
      const share = reduced ? 1 : 1 - Math.exp(-dt * 5)
      view.yaw += turnBetween(word.place.yaw, view.yaw) * share
      view.pitch += (word.place.pitch - view.pitch) * share
      dirty = true
    }
    idle += dt
    if (!reduced && idle > IDLE) {
      // the swing takes over from its middle when the character is in place, else from the end
      // on the camera's side
      const turn = turnBetween(view.yaw, word.place.yaw)
      swingTime = 0
      while (mode === 'settle' && swing(swingTime, side).yaw * side > 0) swingTime += 0.02
      if (mode === 'free') side = turn < 0 ? -1 : 1
      mode = 'swing'
      joinSwing()
      speed.yaw = speed.pitch = 0
    }
  }

  // ── one frame
  const drawGlass = (target, mat, cam) => {
    renderer.setRenderTarget(target)
    for (const one of leaving ? [leaving, word] : [word]) {
      uniforms.uTurn.value.copy(one.turn)
      uniforms.uAppear.value = one.appear
      one.mesh.material = mat
      renderer.render(one.scene, cam)
    }
  }
  const draw = () => {
    const { yaw, pitch } = view
    camera.position.set(
      EYE * Math.sin(yaw) * Math.cos(pitch),
      EYE * Math.sin(pitch),
      EYE * Math.cos(yaw) * Math.cos(pitch)
    )
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    uniforms.uEye.value.copy(camera.position)
    uniforms.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)

    renderer.setRenderTarget(shadowTargets[0])
    renderer.clear()
    drawGlass(shadowTargets[0], glassMaterials.shadow, ortho)
    for (const [from, x, y] of [
      [0, 1.6 / SHADOW_SIZE, 0],
      [1, 0, 1.6 / SHADOW_SIZE],
    ]) {
      blurUniforms.tMap.value = shadowTargets[from].texture
      blurUniforms.uStep.value.set(x, y)
      blurUniforms.uFirst.value = from === 0
      drawScreen(shadowTargets[1 - from], screenMaterials.blur)
    }

    renderer.setRenderTarget(depthTarget)
    renderer.clear()
    drawGlass(depthTarget, glassMaterials.depth, camera)

    // a character that leaves takes its light with it as it goes
    const lightOf = (one) => alignment(view, one.place) * one.appear
    uniforms.uAlign.value = Math.max(lightOf(word), leaving ? lightOf(leaving) : 0)
    drawScreen(roomTarget, screenMaterials.room)

    renderer.setRenderTarget(null)
    renderer.clear()
    drawScreen(null, screenMaterials.show)
    drawGlass(null, glassMaterials.surface, camera)
    drawGlass(null, glassMaterials.glint, camera)
  }

  // ── loop. The shards drift, so it draws every frame; with reduced motion they stand still,
  // and it draws only when the view or the character changes.
  let elapsed = 0
  let last = 0
  let raf = 0
  let running = false
  let visible = true
  let fade = reduced ? 1 : 0

  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1)
    last = now
    if (!reduced) {
      elapsed += dt
      fade = Math.min(fade + dt / 1.2, 1)
      dirty = true
    }
    moveCamera(dt)
    word.appear = Math.min(word.appear + dt / CHANGE, 1)
    if (leaving) {
      leaving.appear -= dt / CHANGE
      if (leaving.appear <= 0) {
        leaving = null
        if (waiting) next()
      }
    }
    prepare(following(), performance.now() + PREPARE)
    if (!dirty) return
    dirty = false
    uniforms.uTime.value = elapsed
    uniforms.uFade.value = fade
    draw()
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
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('webglcontextrestored', restored)
      geometries.forEach((geometry) => geometry.dispose())
      triangle.dispose()
      Object.values(glassMaterials).forEach((mat) => mat.dispose())
      Object.values(screenMaterials).forEach((mat) => mat.dispose())
      depthTarget.dispose()
      roomTarget.dispose()
      shadowTargets.forEach((target) => target.dispose())
      renderer.dispose()
    },
  }
}
