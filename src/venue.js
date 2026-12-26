import * as T from 'three'

export function paint(width, height, draw) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  draw(c.getContext('2d', { willReadFrequently: true }), width, height)
  const texture = new T.CanvasTexture(c)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function grain(ctx, w, h, amount) {
  const pixels = ctx.getImageData(0, 0, w, h)
  let seed = 17689
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    const noise = (seed / 4294967296) * amount
    for (let k = 0; k < 3; k++) pixels.data[i + k] += noise
  }
  ctx.putImageData(pixels, 0, 0)
}

function gradient(ctx, a, b, c, d, stops) {
  const g = ctx.createLinearGradient(a, b, c, d)
  stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v))
  ctx.fillStyle = g
}

export function hardcourt(scene) {
  // Regulation doubles & singles markings are drawn once in court coordinates.
  const map = paint(2400, 4000, (ctx, w, h) => {
    ctx.translate(w / 2, h / 2)
    ctx.scale(100, 100)
    gradient(ctx, -9, -17, 9, 16, ['#459698', '#147981', '#176479', '#135676'])
    ctx.fillRect(-12, -20, 24, 40)
    gradient(ctx, -8, -14, 8, 15, ['#4375ac', '#2869b7', '#2459af', '#1c4495'])
    ctx.fillRect(-5.485, -11.885, 10.97, 23.77)
    ctx.fillStyle = '#fffbf6'
    for (const s of [-1, 1]) {
      ctx.fillRect(-5.485, 11.835 * s - 0.05, 10.97, 0.1)
      ctx.fillRect(-4.115, 6.375 * s - 0.025, 8.23, 0.05)
      for (const x of [4.09, 5.46]) ctx.fillRect(s * x - 0.025, -11.885, 0.05, 23.77)
      ctx.fillRect(-0.025, 11.735 * s - 0.05, 0.05, 0.1)
    }
    ctx.fillRect(-0.025, -6.4, 0.05, 12.8)
    ctx.font = '800 79px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.save()
    ctx.scale(0.96, 1.22)
    ctx.fillStyle = '#d5ecf1be'
    ctx.font = '800 .78px Inter, sans-serif'
    ctx.fillText('P A C I F I C    B A Y', 0, -11.55)
    ctx.restore()
    // Low sunlight grazing the acrylic surface.
    ctx.save()
    ctx.translate(-5.4, -12)
    ctx.rotate(0.26)
    ctx.scale(0.56, 1.17)
    const sun = ctx.createRadialGradient(0, 0, 0, 0, 0, 19)
    sun.addColorStop(0, '#ffd89958')
    sun.addColorStop(0.5, '#ffb4651c')
    sun.addColorStop(1, '#ffaf5000')
    ctx.fillStyle = sun
    ctx.fillRect(-20, -20, 40, 40)
    ctx.restore()
    // Upper deck throws a broad, raked shadow across the close apron.
    ctx.save()
    ctx.rotate(-0.27)
    gradient(ctx, 0, 10.9, 0, 14, ['#080f3400', '#0b183c65', '#09173c72'])
    ctx.fillRect(-20, 10.9, 40, 21)
    ctx.restore()
    // Deep ambient contact band below the retaining walls.
    for (const side of [-1, 1]) {
      gradient(ctx, 11.86 * side, 0, 9.3 * side, 0, ['#04112cbe', '#08133350', '#0a1e3600'])
      ctx.fillRect(11.9 * side, -20, -2.61 * side, 40)
    }
    gradient(ctx, 0, -19.8, 0, -17.5, ['#030f2dd9', '#0717365c', '#111d3a00'])
    ctx.fillRect(-12, -20, 24, 2.52)
    function shade(x, z, rx, rz) {
      ctx.save()
      ctx.translate(x, z)
      ctx.scale(rx, rz)
      const g = ctx.createRadialGradient(0, 0, 0.12, 0, 0, 1)
      g.addColorStop(0, '#040c26ad')
      g.addColorStop(0.6, '#06162b59')
      g.addColorStop(1, '#00113500')
      ctx.fillStyle = g
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
    for (const s of [-1, 1]) {
      shade(-8.66, 4.8 * s, 1.14, 2.15)
      shade(-8.7, 4.8 * s - 1.83, 0.56, 0.63)
      shade(s * 6.42, 0, 0.5, 0.5)
    }
    shade(7.77, 0, 1.24, 1.48)
    // Project the net onto the surface, matching the sag and white tape.
    ctx.save()
    ctx.transform(1, 0, 1.26, 0.84, 0, 0)
    ctx.beginPath()
    ctx.moveTo(-6.42, 0)
    ctx.lineTo(6.42, 0)
    ctx.lineTo(6.42, 1.075)
    ctx.quadraticCurveTo(0, 0.755, -6.42, 1.075)
    ctx.closePath()
    ctx.fillStyle = '#04133136'
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(6.42, 1.075)
    ctx.quadraticCurveTo(0, 0.755, -6.42, 1.075)
    ctx.strokeStyle = '#06102e77'
    ctx.lineWidth = 0.058
    ctx.stroke()
    ctx.fillStyle = '#03102a91'
    for (const s of [-1, 1]) ctx.fillRect(s * 6.42 - 0.064, 0, 0.13, 1.12)
    ctx.fillRect(-0.018, 0, 0.04, 0.915)
    ctx.restore()
    grain(ctx, w, h, 23)
  })
  const floor = new T.Mesh(new T.PlaneGeometry(24, 40), new T.MeshBasicMaterial({ map }))
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
}

function mark(ctx, x, y, r) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r / 32, r / 32)
  ctx.fillStyle = '#deff40'
  ctx.beginPath()
  ctx.arc(0, 0, 32, 0, Math.PI * 2)
  ctx.fill()
  ctx.clip()
  ctx.beginPath()
  ctx.moveTo(-33, 4)
  ctx.quadraticCurveTo(8, -2, -4, -35)
  ctx.moveTo(4, 35)
  ctx.quadraticCurveTo(-9, 6, 33, -6)
  ctx.strokeStyle = '#142943'
  ctx.lineWidth = 4.5
  ctx.stroke()
  ctx.restore()
}
function barrier(side) {
  return paint(4096, side ? 220 : 360, (ctx, w, h) => {
    gradient(ctx, 0, 0, 0, h, ['#294660', '#142c49', '#122946', '#0f233e', '#0f253e', '#09172c'])
    ctx.fillRect(0, 0, w, h)
    const width = w / (side ? 16 : 10)
    for (let i = 0; i <= w; i += width) {
      ctx.fillStyle = '#06101b85'
      ctx.fillRect(i - 2, 0, 4, h)
      ctx.fillStyle = '#ffffff1a'
      ctx.fillRect(i + 2, 0, 2, h)
      ctx.fillStyle = '#bbc3d133'
      for (const y of [16, h - 15]) ctx.fillRect(i + 14, y, 4, 4)
    }
    ctx.save()
    ctx.translate(w / 2, h * 0.51)
    ctx.scale(h / 360, h / 360)
    ctx.textAlign = 'center'
    function word(x) {
      ctx.font = 'italic 900 101px Barlow,sans-serif'
      const a = ctx.measureText('RALLY').width
      const b = ctx.measureText('CAM').width
      const start = x - (a + b - 126) / 2
      mark(ctx, start - 69, 0, 43)
      ctx.fillStyle = '#f0f3ff'
      ctx.fillText('RALLY', start + a / 2, 36)
      ctx.fillStyle = '#dcff39'
      ctx.fillText('CAM', start + a + b / 2, 36)
    }
    function club(x) {
      ctx.fillStyle = '#e7eafa'
      ctx.font = '800 72px Inter, sans-serif'
      ctx.fillText('PACIFIC BAY', x, 10)
      ctx.font = '650 32px Inter, sans-serif'
      ctx.fillText('T E N N I S   C L U B', x, 63)
    }
    if (side) {
      word(0)
      for (const s of [-1, 1]) {
        word(s * 2450)
        club(s * 1220)
      }
    } else {
      for (const s of [-1, 1]) {
        word(s * 1150)
      }
    }
    ctx.restore()
    grain(ctx, w, h, 7)
  })
}
export function enclosure(scene) {
  const sides = new T.MeshBasicMaterial({ map: barrier(true) })
  const back = new T.MeshBasicMaterial({ map: barrier(false) })
  for (const s of [-1, 0, 1]) {
    const wall = new T.Mesh(new T.PlaneGeometry(s ? 40 : 24, 2.28), s ? sides : back)
    wall.position.set(11.8 * s, 1.14, s ? 0 : -19.65)
    wall.rotation.y = -Math.PI * 0.5 * s
    scene.add(wall)
    for (const [y, height, color] of [
      [0.055, 0.11, 0x08152a],
      [2.28, 0.071, 0x111f34],
      [2.33, 0.034, 0xb1a99e],
      [2.37, 0.043, 0x293d53],
    ]) {
      const trim = new T.Mesh(new T.BoxGeometry(s ? 40 : 24, height, 0.2), new T.MeshBasicMaterial({ color }))
      trim.position.copy(wall.position)
      trim.position.y = y
      trim.rotation.copy(wall.rotation)
      scene.add(trim)
    }
  }
}

export function grandstand(scene, map) {
  // Arc centred on the baseline camera. It spans beyond the widest pan.
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.MirroredRepeatWrapping
  map.wrapT = T.ClampToEdgeWrapping
  const geo = new T.PlaneGeometry(1, 1, 128, 1)
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++) {
    const t = position.getX(i) * 3.75
    position.setXYZ(i, 46 * Math.sin(t), position.getY(i) + 0.5, 21 - 46 * Math.cos(t))
    uv.setX(i, 0.5 + t / 1.37)
  }
  const stand = new T.Mesh(geo, new T.MeshBasicMaterial({ map }))
  stand.scale.y = 14.2
  stand.position.y = 0.4
  scene.add(stand)
  return stand
}
