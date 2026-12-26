import * as T from 'three'
import { sideline, courtShadow } from './sideline.js'
import { Player } from './player.js'
import { clamp, homeZ, targetWidth, shortDepth, longDepth, bounds } from './tennis.js'

import { paint, hardcourt, enclosure, grandstand } from './venue.js'
function net(scene) {
  const tex = paint(64, 64, (ctx) => {
    ctx.fillStyle = '#0a1525'
    ctx.fillRect(0, 0, 3.8, 64)
    ctx.fillRect(0, 0, 64, 3.8)
  })
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(239, 18)
  const positions = [],
    faces = [],
    uv = []
  const band = new T.MeshBasicMaterial({ color: 0xffffff })
  for (let i = 0; i <= 60; i++) {
    const t = i / 60,
      x = 12.8 * t - 6.4
    const height = 0.915 + 0.16 * (x / 6.4) ** 2
    positions.push(x, 0.022, 0, x, height, 0)
    uv.push(t, 0, t, 1)
    if (i > 0) faces.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i, 2 * i + 1, 2 * i - 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(faces)
  scene.add(
    new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        map: tex,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.91,
        depthWrite: false,
      }),
    ),
  )
  const pts = Array.from(
    { length: 61 },
    (_, i) => new T.Vector3((i / 60 - 0.5) * 12.8, 0.915 + 0.16 * (i / 30 - 1) ** 2, 0),
  )
  scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, 0.031, 6), band))
  const strap = new T.Mesh(new T.BoxGeometry(0.046, 0.912, 0.025), band)
  strap.position.y = 0.457
  scene.add(strap)
  for (const s of [-1, 1]) {
    const post = new T.Mesh(
      new T.CylinderGeometry(0.065, 0.065, 1.14, 16),
      new T.MeshStandardMaterial({ color: 0x0b1c28 }),
    )
    post.position.set(6.42 * s, 0.57, 0)
    post.castShadow = true
    scene.add(post)
  }
}
function shadow(scene, width) {
  const tex = paint(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32)
    g.addColorStop(0, '#000513bb')
    g.addColorStop(1, '#00051300')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
  const m = new T.Mesh(
    new T.PlaneGeometry(width, width * 0.63),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  )
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.012
  scene.add(m)
  return m
}
export class Court {
  constructor(target) {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL 2 unavailable')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    this.software =
      info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    const r = (this.renderer = new T.WebGLRenderer({ canvas, context: gl }))
    this.limit = this.software ? 1366 : 2880
    this.slowFrames = 0
    target.appendChild(r.domElement)
    const scene = (this.scene = new T.Scene())
    this.camera = new T.PerspectiveCamera(40, 1, 0.1, 95)
    scene.background = new T.Color(0x102a3b)
    this.ready = new T.TextureLoader().loadAsync('/bay.png').then((map) => {
      this.sky = grandstand(scene, map)
    })
    scene.add(new T.HemisphereLight(0xfff6f1, 0x8097cb, 1.66))
    const sun = new T.DirectionalLight(0xffd19a, 3.8)
    sun.position.set(-18.9, 15, -12.6)
    scene.add(sun)
    const fill = new T.DirectionalLight(0xf1f6ff, 0.84)
    fill.position.set(4, 7, 10)
    scene.add(fill)
    hardcourt(scene)
    enclosure(scene)
    net(scene)
    sideline(scene)
    this.player = new Player(scene, false)
    this.cpu = new Player(scene, true)
    this.shadows = [courtShadow(scene, this.player), courtShadow(scene, this.cpu)]
    this.playerShadow = shadow(scene, 1.78)
    this.cpuShadow = shadow(scene, 1.78)
    const ball = (this.ball = new T.Mesh(
      new T.SphereGeometry(0.081, 20, 16),
      new T.MeshBasicMaterial({ color: 0xedff31 }),
    ))
    scene.add(ball)
    // Render a muted ball through the player, only for fragments that the
    // normal depth test rejected. Contact stays legible even on a body shot.
    const hiddenBall = new T.Mesh(
      ball.geometry,
      new T.ShaderMaterial({
        depthFunc: T.GreaterDepth,
        transparent: true,
        depthWrite: false,
        vertexShader: `varying float facing;
      void main(){
        facing=(normalMatrix*normal).z;
        gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
        // Pull the test just ahead of the visible shell to prevent
        // self-occlusion on multisampled edges.
        gl_Position.z-=.00004*gl_Position.w;
      }`,
        fragmentShader: `varying float facing;
      void main(){
        float core=smoothstep(.43,.66,facing);
        gl_FragColor=vec4(mix(vec3(.045,.109,.147),vec3(.893,1.,.244),core),.79);
      }`,
      }),
    )
    hiddenBall.renderOrder = 6
    ball.add(hiddenBall)
    this.hiddenBall = hiddenBall
    const halo = paint(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 9, 32, 32, 32)
      g.addColorStop(0, '#eeff3499')
      g.addColorStop(1, '#deff3600')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    })
    const glow = new T.Sprite(new T.SpriteMaterial({ map: halo, transparent: true, depthWrite: false }))
    glow.scale.set(0.39, 0.39, 1)
    ball.add(glow)
    this.ballShadow = shadow(scene, 0.47)
    this.trail = Array.from({ length: 9 }, (_, i) => {
      const item = new T.Mesh(
        ball.geometry,
        new T.MeshBasicMaterial({
          color: 0xe9ff47,
          transparent: true,
          opacity: 0.34 * (1 - i / 9),
          depthWrite: false,
        }),
      )
      item.scale.setScalar(1 - (i + 1) / 11)
      scene.add(item)
      return item
    })
    this.ring = new T.Mesh(
      new T.RingGeometry(0.39, 0.46, 48),
      new T.MeshBasicMaterial({ color: 0xe2ff56, transparent: true, opacity: 0.8, depthWrite: false }),
    )
    this.ring.rotation.x = -Math.PI / 2
    scene.add(this.ring)
    // The preview uses the same flight equation as actual shots. A dotted
    // path and a cyan bullseye keep it distinct from the incoming lime ball.
    this.target = new T.Group()
    scene.add(this.target)
    for (const [inner, outer, opacity] of [
      [0, 0.77, 0.24],
      [0.665, 0.74, 1],
      [0, 0.18, 1],
    ]) {
      const ring = new T.Mesh(
        new T.RingGeometry(inner, outer, 64),
        new T.MeshBasicMaterial({
          color: 0x51f5ff,
          transparent: true,
          opacity,
          depthWrite: false,
          depthTest: false,
        }),
      )
      ring.rotation.x = -Math.PI / 2
      ring.renderOrder = 3
      this.target.add(ring)
    }
    this.path = new T.InstancedMesh(
      new T.SphereGeometry(1, 8, 6),
      new T.MeshBasicMaterial({ color: 0x7affff, transparent: true, opacity: 0.76, depthWrite: false }),
      36,
    )
    this.path.frustumCulled = false
    this.pathMatrix = new T.Matrix4()
    scene.add(this.path)
    this.pointerRay = new T.Raycaster()
    this.floorPlane = new T.Plane(new T.Vector3(0, 1, 0), 0)
    this.playerRing = new T.Mesh(
      new T.RingGeometry(0.536, 0.568, 56),
      new T.MeshBasicMaterial({
        color: 0xf2f9ff,
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
      }),
    )
    this.playerRing.rotation.x = -Math.PI / 2
    scene.add(this.playerRing)
    this.feet = new T.Group()
    scene.add(this.feet)
    for (const s of [-1, 1]) {
      const bracket = new T.Mesh(
        new T.RingGeometry(0.481, 0.535, 32, 1, (s === 1 ? 0 : Math.PI) - 0.97, 1.94),
        new T.MeshBasicMaterial({ transparent: true, opacity: 0.87, depthWrite: false, color: 0xf5ffff }),
      )
      bracket.rotation.x = -Math.PI * 0.5
      this.feet.add(bracket)
    }
    this.ball.rotation.z = 0.55
    const seam = []
    for (let i = 0; i < 80; i++) {
      const angle = (Math.PI * i) / 40
      const latitude = 0.63 * Math.cos(2 * angle)
      seam.push(
        new T.Vector3(
          Math.cos(angle) * Math.cos(latitude),
          Math.sin(latitude),
          Math.sin(angle) * Math.cos(latitude),
        ).multiplyScalar(0.081),
      )
    }
    this.ball.add(
      new T.Mesh(
        new T.TubeGeometry(new T.CatmullRomCurve3(seam, true), 80, 0.0035, 4, true),
        new T.MeshBasicMaterial({ color: 0xffffff }),
      ),
    )
  }
  projectPointer(x, y) {
    this.pointerRay.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, this.camera)
    const p = this.pointerRay.ray.intersectPlane(this.floorPlane, new T.Vector3())
    if (!p) return null
    if (p.z <= 0)
      return {
        aim: clamp(p.x / targetWidth, -1, 1),
        depth: clamp((-p.z - shortDepth) / (longDepth - shortDepth), 0, 1),
      }
    return { position: clamp(p.x / bounds.width, -1, 1), depth: clamp(p.z, bounds.front, bounds.back) }
  }
  drawGuide(match) {
    const preview = match.preview()
    this.target.visible = !!preview
    this.path.visible = !!preview && preview !== match.flight
    if (!preview) return
    this.target.position.set(preview.x, 0.029, preview.z)
    if (preview === match.flight && preview.bounced) this.target.visible = false
    this.target.scale.z = 1.38
    if (!this.path.visible) return
    for (let i = 0; i < this.path.count; i++) {
      const t = (i + 1) / (this.path.count + 1)
      const point = preview.at(t * preview.duration)
      const radius = 0.018 + 0.028 * t
      this.path.setMatrixAt(
        i,
        this.pathMatrix.makeScale(radius, radius, radius).setPosition(point.x, point.y, point.z),
      )
    }
    this.path.instanceMatrix.needsUpdate = true
  }
  // Quality only steps down after consecutive slow frames. Avoid a feedback
  // loop that oscillates between two resolutions. The HUD stays native.
  adapt(realDt) {
    if (realDt < 0.055) {
      this.slowFrames = 0
      return
    }
    const pixels = this.renderer.domElement
    const width = Math.max(pixels.width, pixels.height)
    const floor = this.software ? 768 : 1024
    if (width <= floor || ++this.slowFrames < (this.software ? 6 : 22)) return
    this.slowFrames = 0
    this.limit = Math.max(floor, Math.floor(width * 0.74))
    this.renderer.setPixelRatio(this.limit / Math.max(innerWidth, innerHeight))
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      a = w / h
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio, this.limit / Math.max(w, h)))
    this.renderer.setSize(w, h)
    const cam = this.camera
    cam.aspect = a
    cam.fov = clamp(43 / a + 10, 34, 61)
    const narrow = clamp(1.22 / a - 1, 0, 1.9)
    const elevation = clamp((a - 0.82) * 2, 0, 1)
    cam.position.set(
      0,
      4.04 + narrow * 2.9 + elevation * 0.58,
      21.5 + elevation * 0.7 - clamp((cam.fov - 34) * 0.185, 0, 2) + narrow * 4,
    )
    this.baseZ = cam.position.z
    this.pitch = ((cam.fov * 0.5 - 4.9 - narrow * 2 + elevation * 1.52) * Math.PI) / 180
    cam.rotation.x = -this.pitch
    cam.updateProjectionMatrix()
    if (this.sky) this.sky.scale.y = 14.2 + narrow * 8
  }
  reset() {
    this.player.reset()
    this.cpu.reset()
    this.camera.position.x = 0
    this.camera.position.z = this.baseZ
  }
  render(match, pose, dt) {
    const { player, cpu, ball, elapsed, flight } = match
    const cam = this.camera
    const shift = player.x * (cam.aspect < 1 ? 0.86 : 0.64)
    const dz = player.z - homeZ
    const targetZ = this.baseZ + dz * (dz > 0 ? 1 : 0.73)
    cam.position.z += (targetZ - cam.position.z) * (1 - Math.exp(-dt * 7.3))
    // Keep the near player's feet clear of the controls even during a retreat.
    cam.position.z = Math.max(cam.position.z, this.baseZ + dz - 0.38)
    cam.rotation.x = -this.pitch
    cam.position.x += (shift - cam.position.x) * (1 - Math.exp(-dt * 3.8))
    cam.rotation.order = 'YXZ'
    cam.rotation.y = cam.position.x / (cam.position.z + 6)
    this.drawGuide(match)
    this.playerRing.visible = match.config.movement === 'manual'
    this.playerRing.position.set(player.x, 0.019, player.z)
    const stance = match.idealPosition
    this.feet.visible = !!(this.playerRing.visible && match.guide && stance && !match.inReach)
    if (this.feet.visible) this.feet.position.set(stance.x, 0.023, stance.z)
    this.playerRing.material.color.set(match.cue === 'Swing!' ? 0xdfff38 : 0xffffff)
    this.playerRing.material.opacity = match.cue === 'Swing!' ? 0.98 : 0.52
    if (flight)
      this.ball.rotation.x +=
        dt *
        (flight.type === 'slice' ? -18 : flight.type === 'topspin' ? 43 : 14) *
        (flight.incoming ? 1 : -1)
    this.player.update(player, elapsed, dt, match.hand, pose, ball.x)
    this.cpu.update(cpu, elapsed, dt, 1, null, ball.x)
    for (const draw of this.shadows) draw()
    this.playerShadow.position.set(player.x, 0.013, player.z)
    this.cpuShadow.position.set(cpu.x, 0.013, cpu.z)
    this.ball.position.copy(ball)
    this.ballShadow.position.set(ball.x, 0.015, ball.z)
    this.ball.visible = this.ballShadow.visible =
      match.state !== 'result' ||
      cpu.holding ||
      (match.pointAge < 0.76 && Math.abs(ball.z) < 19.4 && Math.abs(ball.x) < 11.75)
    this.hiddenBall.visible = match.state === 'rally' && flight.incoming && ball.z > 0
    this.ring.visible = match.state === 'rally' && flight.incoming && flight.age < flight.duration + 0.16
    if (this.ring.visible) {
      this.ring.position.set(flight.x, 0.017, flight.z)
      const since = flight.age - flight.duration
      // Fade the bounce prediction where the player would mask the floor.
      const distance = Math.hypot((flight.x - player.x) * 1.5, (flight.z - player.z) * 0.43)
      this.ring.material.opacity =
        0.87 * clamp(1 - since / 0.16, 0, 1) * clamp((distance - 0.93) / 0.88, 0, 1)
      this.ring.scale.setScalar(0.68 + clamp(-since, 0, 1) * 0.92 + Math.max(0, since) * 3.1)
    }
    this.trail.forEach((sphere, i) => {
      sphere.visible = match.state === 'rally' && flight.age > (i + 1) * 0.0048
      if (sphere.visible) sphere.position.copy(flight.at(flight.age - (i + 1) * 0.0048))
    })
    this.renderer.render(this.scene, this.camera)
  }
}
