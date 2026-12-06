import {
  WebGLRenderer,
  WebGLRenderTarget,
  Scene,
  PerspectiveCamera,
  OrthographicCamera,
  Mesh,
  Points,
  BufferGeometry,
  BufferAttribute,
  IcosahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  ShaderMaterial,
  Color,
  Vector2,
  Vector3,
  Plane,
  Raycaster,
  HalfFloatType,
  LinearFilter,
  CustomBlending,
  OneFactor,
  AddEquation,
} from 'three'

import * as S from './shaders.js'

const PALETTES = [
  ['#5CFFB1', '#3D7CFF', '#FFB454'], // aurora
  ['#FFB454', '#FF3D81', '#8A5CFF'], // ember
  ['#9FE8FF', '#5B4DFF', '#5CFFB1'], // abyss
]
const BLOOM_LEVELS = 6
const FOV = 32

/**
 * Starts the piece on a canvas. The canvas is sized to its parent element.
 * Returns `{ setPalette, dispose }`, or `null` when WebGL2 is not available.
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
  renderer.autoClear = true

  // ── shared uniforms
  const colA = new Color(PALETTES[0][0])
  const colB = new Color(PALETTES[0][1])
  const colC = new Color(PALETTES[0][2])
  const target = PALETTES[0].map((hex) => new Color(hex))
  const shared = {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uColA: { value: colA },
    uColB: { value: colB },
    uColC: { value: colC },
    uPointer: { value: new Vector3(0, 0, 50) },
    uPointerAmt: { value: 0 },
    uPulse: { value: 0 },
    uIntro: { value: 0 },
  }

  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 80)

  const triangle = new BufferGeometry()
  triangle.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  )

  // ── backdrop
  const backdropMat = new ShaderMaterial({
    uniforms: {
      ...shared,
      uCenter: { value: new Vector2(0.5, 0.5) },
      uParallax: { value: new Vector2() },
    },
    vertexShader: S.FULLSCREEN_VERT,
    fragmentShader: S.BACKDROP_FRAG,
    depthTest: false,
    depthWrite: false,
  })
  const backdrop = new Mesh(triangle, backdropMat)
  backdrop.frustumCulled = false
  backdrop.renderOrder = -10
  scene.add(backdrop)

  // ── glass
  const glassMat = new ShaderMaterial({
    uniforms: {
      ...shared,
      tBack: { value: null },
      uRes: { value: new Vector2(1, 1) },
      uRefr: { value: 0.5 },
    },
    vertexShader: S.GLASS_VERT,
    fragmentShader: S.GLASS_FRAG,
  })
  const glass = new Mesh(new IcosahedronGeometry(1, 44), glassMat)
  glass.frustumCulled = false
  scene.add(glass)

  // ── core
  const core = new Mesh(
    new SphereGeometry(0.36, 48, 32),
    new ShaderMaterial({ uniforms: shared, vertexShader: S.CORE_VERT, fragmentShader: S.CORE_FRAG })
  )
  scene.add(core)

  // ── rings
  const additive = {
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  }
  const rings = [
    { r: 1.95, rot: [1.25, 0.2, 0.3], speed: 0.07, phase: 0.1 },
    { r: 2.45, rot: [1.05, -0.5, -0.2], speed: -0.05, phase: 0.55 },
    { r: 3.1, rot: [1.4, 0.75, 0.1], speed: 0.035, phase: 0.8 },
  ].map(({ r, rot, speed, phase }) => {
    const mesh = new Mesh(
      new TorusGeometry(r, 0.003, 6, 360),
      new ShaderMaterial({
        uniforms: { ...shared, uSpeed: { value: speed }, uPhase: { value: phase } },
        vertexShader: S.RING_VERT,
        fragmentShader: S.RING_FRAG,
        ...additive,
      })
    )
    mesh.rotation.set(...rot)
    scene.add(mesh)
    return mesh
  })

  // ── particles
  const maxParticles = Math.min(innerWidth, innerHeight) < 600 ? 45000 : 90000
  const seeds = new Float32Array(maxParticles * 4)
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
  const particleGeo = new BufferGeometry()
  particleGeo.setAttribute('position', new BufferAttribute(new Float32Array(maxParticles * 3), 3))
  particleGeo.setAttribute('aSeed', new BufferAttribute(seeds, 4))
  const particleMat = new ShaderMaterial({
    uniforms: { ...shared, uProj: { value: 1 }, uFocus: { value: 8 } },
    vertexShader: S.PARTICLE_VERT,
    fragmentShader: S.PARTICLE_FRAG,
    ...additive,
  })
  const particles = new Points(particleGeo, particleMat)
  particles.frustumCulled = false
  particles.rotation.set(0.62, 0, 0.2)
  scene.add(particles)

  // ── render targets
  const rtOptions = {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  }
  const rtBack = new WebGLRenderTarget(1, 1, { ...rtOptions, depthBuffer: true })
  const rtMain = new WebGLRenderTarget(1, 1, { ...rtOptions, depthBuffer: true, samples: 4 })
  const down = Array.from({ length: BLOOM_LEVELS }, () => new WebGLRenderTarget(1, 1, rtOptions))
  const up = Array.from({ length: BLOOM_LEVELS - 1 }, () => new WebGLRenderTarget(1, 1, rtOptions))

  // ── post
  const postScene = new Scene()
  const postCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const postMesh = new Mesh(triangle)
  postMesh.frustumCulled = false
  postScene.add(postMesh)
  const postMaterial = (fragmentShader, uniforms) =>
    new ShaderMaterial({
      uniforms,
      vertexShader: S.FULLSCREEN_VERT,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    })
  const downMat = postMaterial(S.DOWN_FRAG, {
    tMap: { value: null },
    uTexel: { value: new Vector2() },
    uPrefilter: { value: 0 },
  })
  const upMat = postMaterial(S.UP_FRAG, {
    tBase: { value: null },
    tMap: { value: null },
    uTexel: { value: new Vector2() },
  })
  const compositeMat = postMaterial(S.COMPOSITE_FRAG, {
    tMain: { value: rtMain.texture },
    tBloom: { value: up[0].texture },
    uTime: shared.uTime,
    uAspect: shared.uAspect,
    uBloom: { value: 0.16 },
    uExposure: { value: 1.0 },
    uFade: { value: 0 },
  })
  const pass = (material, renderTarget) => {
    postMesh.material = material
    renderer.setRenderTarget(renderTarget)
    renderer.render(postScene, postCamera)
  }

  // ── layout
  let width = 1
  let height = 1
  let scale = 1
  let cameraDistance = 8
  const resize = () => {
    const cssW = Math.max(host.clientWidth, 1)
    const cssH = Math.max(host.clientHeight, 1)
    const dpr = Math.min(devicePixelRatio || 1, 2) * scale
    width = Math.max(Math.round(cssW * dpr), 2)
    height = Math.max(Math.round(cssH * dpr), 2)
    renderer.setSize(width, height, false)
    rtMain.setSize(width, height)
    rtBack.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
    let w = width
    let h = height
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      w = Math.max(Math.ceil(w / 2), 2)
      h = Math.max(Math.ceil(h / 2), 2)
      down[i].setSize(w, h)
      if (i < BLOOM_LEVELS - 1) up[i].setSize(w, h)
    }
    const aspect = cssW / cssH
    camera.aspect = aspect
    cameraDistance = 8 * Math.max(1, 0.82 / aspect)
    // Shift the optical centre so the form leaves room for the copy: right on wide screens, up on
    // tall ones.
    if (aspect > 1.15) camera.setViewOffset(width, height, -width * 0.17, 0, width, height)
    else camera.setViewOffset(width, height, 0, height * 0.13, width, height)
    camera.updateProjectionMatrix()
    shared.uAspect.value = aspect
    particleMat.uniforms.uFocus.value = cameraDistance
    particleGeo.setDrawRange(0, Math.round(maxParticles * Math.min(1, 0.45 + aspect * 0.45)))
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // ── interaction
  const pointerNdc = new Vector2(0, 0)
  const pointerSmooth = new Vector2(0, 0)
  let pointerActive = 0
  let lastPointerAt = -10
  const raycaster = new Raycaster()
  const plane = new Plane()
  const hit = new Vector3()
  const origin = new Vector3()
  const projected = new Vector3()

  let paletteIndex = 0
  let paletteAt = 0
  const setPalette = (index) => {
    paletteIndex = ((index % PALETTES.length) + PALETTES.length) % PALETTES.length
    PALETTES[paletteIndex].forEach((hex, i) => target[i].set(hex))
    paletteAt = elapsed
  }
  let pulse = 0
  const onPointerMove = (event) => {
    const rect = host.getBoundingClientRect()
    pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -(((event.clientY - rect.top) / rect.height) * 2 - 1)
    )
    lastPointerAt = elapsed
  }
  const onPointerDown = (event) => {
    onPointerMove(event)
    pulse = 1
    setPalette(paletteIndex + 1)
  }
  // On the canvas, not its parent: the page's own buttons and links sit in the parent too, and
  // pressing one must not count as a touch on the piece.
  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true })

  // ── loop
  let elapsed = 0
  let time = 0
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
    time += dt * (reduced ? 0.25 : 1)

    // adaptive resolution: step down while the frame budget is missed
    frameAvg += (dt * 1000 - frameAvg) * 0.05
    if (!fixedQuality && elapsed > 2.5 && frameAvg > 24 && scale > 0.5) {
      if (elapsed - slowSince > 1.2) {
        scale = Math.max(0.5, scale * 0.85)
        slowSince = elapsed
        frameAvg = 16
        resize()
      }
    } else if (frameAvg <= 24) slowSince = elapsed

    const intro = Math.min(Math.max((elapsed - 0.15) / 3.4, 0), 1)
    const eased = 1 - Math.pow(1 - intro, 4)
    shared.uTime.value = time
    shared.uIntro.value = eased
    compositeMat.uniforms.uFade.value = Math.min(elapsed / 1.4, 1)

    if (elapsed - paletteAt > 16) setPalette(paletteIndex + 1)
    const k = 1 - Math.exp(-dt * 1.6)
    colA.lerp(target[0], k)
    colB.lerp(target[1], k)
    colC.lerp(target[2], k)
    pulse *= Math.exp(-dt * 1.8)
    shared.uPulse.value = pulse

    // camera
    const follow = 1 - Math.exp(-dt * 2.2)
    pointerSmooth.lerp(pointerNdc, reduced ? 0 : follow)
    const idle = elapsed - lastPointerAt > 4 ? 0 : 1
    pointerActive += (idle - pointerActive) * (1 - Math.exp(-dt * 2))
    camera.position.set(
      pointerSmooth.x * 0.75 + Math.sin(time * 0.11) * 0.35,
      0.35 + pointerSmooth.y * 0.45 + Math.cos(time * 0.09) * 0.15,
      cameraDistance
    )
    camera.position.setLength(cameraDistance * (1.35 - 0.35 * eased))
    camera.lookAt(origin)
    camera.updateMatrixWorld()

    // pointer in world space, on the plane through the origin that faces the camera
    raycaster.setFromCamera(pointerSmooth, camera)
    plane.normal.copy(camera.position).normalize()
    plane.constant = 0
    if (raycaster.ray.intersectPlane(plane, hit)) shared.uPointer.value.copy(hit)
    shared.uPointerAmt.value = pointerActive * (reduced ? 0 : 1)

    glass.scale.setScalar(0.25 + 0.75 * eased)
    core.scale.setScalar(eased)
    rings.forEach((ring, i) => {
      ring.rotation.z += dt * (i % 2 ? -0.02 : 0.03) * (reduced ? 0.25 : 1)
      ring.scale.setScalar(0.6 + 0.4 * eased)
    })
    particles.rotation.y = time * 0.012

    projected.copy(origin).project(camera)
    backdropMat.uniforms.uCenter.value.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5)
    backdropMat.uniforms.uParallax.value.copy(pointerSmooth)

    const projScale = 1 / (2 * Math.tan((FOV * Math.PI) / 360))

    // 1. everything behind the glass, at half resolution — this is what the glass refracts
    glass.visible = false
    core.visible = true
    particleMat.uniforms.uProj.value = rtBack.height * projScale
    renderer.setRenderTarget(rtBack)
    renderer.render(scene, camera)

    // 2. the full scene, with the glass sampling pass 1
    glass.visible = true
    core.visible = false
    glassMat.uniforms.tBack.value = rtBack.texture
    glassMat.uniforms.uRes.value.set(width, height)
    particleMat.uniforms.uProj.value = height * projScale
    renderer.setRenderTarget(rtMain)
    renderer.render(scene, camera)

    // 3. bloom: progressive downsample, then upsample back up the chain
    let source = rtMain
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      downMat.uniforms.tMap.value = source.texture
      downMat.uniforms.uTexel.value.set(1 / source.width, 1 / source.height)
      downMat.uniforms.uPrefilter.value = i === 0 ? 1 : 0
      pass(downMat, down[i])
      source = down[i]
    }
    for (let i = BLOOM_LEVELS - 2; i >= 0; i--) {
      const lower = i === BLOOM_LEVELS - 2 ? down[i + 1] : up[i + 1]
      upMat.uniforms.tBase.value = down[i].texture
      upMat.uniforms.tMap.value = lower.texture
      upMat.uniforms.uTexel.value.set(1 / lower.width, 1 / lower.height)
      pass(upMat, up[i])
    }

    // 4. lens + tone mapping + grain
    pass(compositeMat, null)
  }

  const update = () => {
    const should = visible && !document.hidden
    if (should && !running) {
      running = true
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
    setPalette,
    dispose: () => {
      running = false
      cancelAnimationFrame(raf)
      intersection.disconnect()
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', update)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerdown', onPointerDown)
      ;[rtBack, rtMain, ...down, ...up].forEach((rt) => rt.dispose())
      scene.traverse((object) => {
        object.geometry?.dispose()
        object.material?.dispose()
      })
      ;[downMat, upMat, compositeMat].forEach((material) => material.dispose())
      renderer.dispose()
    },
  }
}
