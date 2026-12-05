import {
  WebGLRenderer,
  WebGLRenderTarget,
  Scene,
  PerspectiveCamera,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  IcosahedronGeometry,
  ShaderMaterial,
  Color,
  Vector2,
  Vector3,
  Plane,
  Raycaster,
  LinearFilter,
} from 'three'

import * as S from './shaders.js'

const FOV = 32
const COLORS = ['#5CFFB1', '#3D7CFF', '#FFB454']

/**
 * The site's background: a clear glass form on white, drawn on a canvas that stays in place
 * across page navigations.
 *
 * It has two looks and moves between them:
 * - `hero`: the form sits to one side (right on wide screens, top on tall ones) at full strength.
 * - `ambient`: the form is enlarged, centred and washed out, as a ground for reading.
 *
 * `setMode(mode, { immediate })` picks the look; `setScroll(amount)` (0–1) pushes `hero` toward
 * `ambient` as the page scrolls. Returns `null` when WebGL2 is not available.
 */
export const createFluid = (canvas) => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  let renderer
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'low-power',
    })
  } catch {
    return null
  }
  renderer.setPixelRatio(1)

  const [colA, colB, colC] = COLORS.map((hex) => new Color(hex))
  const shared = {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uAmbient: { value: 0 },
    uColA: { value: colA },
    uColB: { value: colB },
    uColC: { value: colC },
  }

  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 80)

  const triangle = new BufferGeometry()
  triangle.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  )
  const backdropMat = new ShaderMaterial({
    uniforms: {
      ...shared,
      uCenter: { value: new Vector2(0.5, 0.5) },
      uScale: { value: 1 },
      uScreen: { value: 0 },
    },
    vertexShader: S.BACKDROP_VERT,
    fragmentShader: S.BACKDROP_FRAG,
    depthTest: false,
    depthWrite: false,
  })
  const backdrop = new Mesh(triangle, backdropMat)
  backdrop.frustumCulled = false
  backdrop.renderOrder = -10
  scene.add(backdrop)

  const glassMat = new ShaderMaterial({
    uniforms: {
      ...shared,
      tBack: { value: null },
      uRes: { value: new Vector2(1, 1) },
      uRefr: { value: 0.95 },
      uPointer: { value: new Vector3(0, 0, 50) },
      uPointerAmt: { value: 0 },
    },
    vertexShader: S.GLASS_VERT,
    fragmentShader: S.GLASS_FRAG,
  })
  const glass = new Mesh(new IcosahedronGeometry(1, 40), glassMat)
  glass.frustumCulled = false
  scene.add(glass)

  // What the glass refracts: the backdrop alone, at half resolution.
  const rtBack = new WebGLRenderTarget(1, 1, {
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  })

  // ── state
  let width = 1
  let height = 1
  let aspect = 1
  let quality = 1
  let cameraDistance = 8
  let mode = 'ambient'
  let scroll = 0
  let mix = 1 // 0 = hero, 1 = ambient
  let dirty = true

  const resize = () => {
    const cssW = Math.max(canvas.clientWidth, 1)
    const cssH = Math.max(canvas.clientHeight, 1)
    // The ambient look is soft by design, so it is drawn with fewer pixels.
    const dpr = Math.max(Math.min(devicePixelRatio || 1, 2) * quality * (mix > 0.6 ? 0.6 : 1), 0.45)
    width = Math.max(Math.round(cssW * dpr), 2)
    height = Math.max(Math.round(cssH * dpr), 2)
    renderer.setSize(width, height, false)
    rtBack.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
    aspect = cssW / cssH
    camera.aspect = aspect
    cameraDistance = 8 * Math.max(1, 0.82 / aspect)
    shared.uAspect.value = aspect
    glassMat.uniforms.uRes.value.set(width, height)
    dirty = true
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)

  const pointerNdc = new Vector2(0, 0)
  const pointerSmooth = new Vector2(0, 0)
  let pointerActive = 0
  let lastPointerAt = -10
  const onPointerMove = (event) => {
    pointerNdc.set((event.clientX / innerWidth) * 2 - 1, -((event.clientY / innerHeight) * 2 - 1))
    lastPointerAt = elapsed
  }
  addEventListener('pointermove', onPointerMove, { passive: true })

  const raycaster = new Raycaster()
  const plane = new Plane()
  const hit = new Vector3()
  const origin = new Vector3()
  const projected = new Vector3()

  let elapsed = 0
  let time = 0
  let last = 0
  let raf = 0
  let running = false
  let frameAvg = 16
  let slowSince = 0
  let frameIndex = 0
  let lowRes = false

  const render = () => {
    const hero = 1 - mix
    // Shift the optical centre in the hero look: right on wide screens, up on tall ones.
    const wide = aspect > 1.15
    camera.setViewOffset(
      width,
      height,
      wide ? -width * 0.17 * hero : 0,
      wide ? 0 : height * 0.24 * hero,
      width,
      height
    )
    camera.updateProjectionMatrix()
    camera.position.set(
      pointerSmooth.x * 0.6 * hero + Math.sin(time * 0.11) * 0.3,
      0.35 + pointerSmooth.y * 0.35 * hero + Math.cos(time * 0.09) * 0.12,
      cameraDistance
    )
    camera.position.setLength(cameraDistance)
    camera.lookAt(origin)
    camera.updateMatrixWorld()

    raycaster.setFromCamera(pointerSmooth, camera)
    plane.normal.copy(camera.position).normalize()
    plane.constant = 0
    if (raycaster.ray.intersectPlane(plane, hit)) glassMat.uniforms.uPointer.value.copy(hit)
    glassMat.uniforms.uPointerAmt.value = pointerActive * hero * (reduced ? 0 : 1)

    const scale = 1 + mix * (wide ? 1.15 : 0.75)
    glass.scale.setScalar(scale)
    // The backdrop is laid out in screen units, so it follows the form's size on screen.
    backdropMat.uniforms.uScale.value = (scale * 8) / cameraDistance
    shared.uAmbient.value = mix
    shared.uTime.value = time

    projected.copy(origin).project(camera)
    backdropMat.uniforms.uCenter.value.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5)

    glass.visible = false
    backdropMat.uniforms.uScreen.value = 0
    renderer.setRenderTarget(rtBack)
    renderer.render(scene, camera)

    glass.visible = true
    backdropMat.uniforms.uScreen.value = 1
    glassMat.uniforms.tBack.value = rtBack.texture
    renderer.setRenderTarget(null)
    renderer.render(scene, camera)
  }

  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1)
    last = now
    elapsed += dt
    frameIndex++

    const target = mode === 'hero' ? Math.min(Math.max(scroll, 0), 1) : 1
    const before = mix
    mix = reduced ? target : mix + (target - mix) * (1 - Math.exp(-dt * 3.2))
    if (Math.abs(target - mix) < 0.001) mix = target
    if (mix !== before) dirty = true
    if (mix > 0.6 !== lowRes) {
      lowRes = mix > 0.6
      resize()
    }

    if (reduced) {
      // No motion: draw only when the size or the look changed.
      if (dirty) render()
      dirty = false
      return
    }

    // Step the resolution down while the frame budget is missed.
    frameAvg += (dt * 1000 - frameAvg) * 0.05
    if (elapsed > 2.5 && frameAvg > 24 && quality > 0.5) {
      if (elapsed - slowSince > 1.2) {
        quality = Math.max(0.5, quality * 0.85)
        slowSince = elapsed
        frameAvg = 16
        resize()
      }
    } else if (frameAvg <= 24) slowSince = elapsed

    // Settled in the ambient look: every other frame is enough.
    if (mix === 1 && frameIndex % 2 === 1) return

    time += dt * (mix === 1 ? 2 : 1)
    pointerSmooth.lerp(pointerNdc, 1 - Math.exp(-dt * 2.2))
    const idle = elapsed - lastPointerAt > 4 ? 0 : 1
    pointerActive += (idle - pointerActive) * (1 - Math.exp(-dt * 2))
    render()
    dirty = false
  }

  const update = () => {
    const should = !document.hidden
    if (should && !running) {
      running = true
      last = performance.now()
      raf = requestAnimationFrame(frame)
    } else if (!should && running) {
      running = false
      cancelAnimationFrame(raf)
    }
  }
  document.addEventListener('visibilitychange', update)

  resize()
  update()

  return {
    setMode: (next, { immediate = false } = {}) => {
      mode = next === 'hero' ? 'hero' : 'ambient'
      if (immediate) mix = mode === 'hero' ? Math.min(Math.max(scroll, 0), 1) : 1
      dirty = true
    },
    setScroll: (amount) => {
      scroll = amount
    },
    dispose: () => {
      running = false
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', update)
      removeEventListener('pointermove', onPointerMove)
      rtBack.dispose()
      scene.traverse((object) => {
        object.geometry?.dispose()
        object.material?.dispose()
      })
      renderer.dispose()
    },
  }
}
