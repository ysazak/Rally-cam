import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Bake fixed courtside equipment into a single draw call.
export function sideline(scene) {
  const parts = []
  function part(geometry, hex, x, y, z, axis) {
    if (axis) geometry.applyQuaternion(axis)
    geometry.translate(x, y, z)
    const color = new T.Color(hex)
    const values = new Float32Array(geometry.attributes.position.count * 3)
    for (let i = 0; i < values.length; i += 3) color.toArray(values, i)
    geometry.setAttribute('color', new T.BufferAttribute(values, 3))
    parts.push(geometry)
  }
  const box = (c, x, y, z, w, h, d) => part(new T.BoxGeometry(w, h, d), c, x, y, z)
  function bar(c, x, y, z, a, b, d, r = 0.026) {
    const vector = new T.Vector3(a - x, b - y, d - z)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), vector.clone().normalize())
    part(new T.CylinderGeometry(r, r, vector.length(), 8), c, (x + a) / 2, (y + b) / 2, (z + d) / 2, q)
  }
  const silver = 0xb7c5d0,
    navy = 0x11223a,
    teal = 0x206680,
    cream = 0xf6f1e4,
    ink = 0x101822
  function soft(c, x, y, z, w, h, d, r = 0.023) {
    const g = new RoundedBoxGeometry(w, h, d, 2, r)
    // RoundedBoxGeometry is a triangle soup. Index all parts consistently.
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    part(g, c, x, y, z)
  }
  function ell(c, x, y, z, a, b, d) {
    part(new T.SphereGeometry(1, 14, 9).scale(a, b, d), c, x, y, z)
  }
  // An elevated umpire station with a folding sun canopy, microphone,
  // foot rest and a recessed scorer's tablet.
  for (const s of [-1, 1]) {
    for (const dir of [-1, 1]) {
      const x = 7.77 + 0.56 * dir
      bar(silver, x, 0.02, 0.53 * s, 7.77 + 0.34 * dir, 2.52, 0.34 * s, 0.038)
      bar(ink, x, 0, 0.53 * s, x, 0.1, 0.53 * s, 0.054)
    }
    bar(silver, 7.43, 2.52, 0.34 * s, 8.11, 2.52, 0.34 * s, 0.035)
    bar(silver, 7.26, 0.32, s * 0.49, 8.27, 0.32, s * 0.49)
    bar(silver, 8.1, 2.4, 0.33 * s, 8.1, 3.54, 0.33 * s, 0.023)
    bar(silver, 8.1, 3.13, 0.33 * s, 7.47, 3.6, 0.33 * s, 0.017)
    bar(ink, 7.45, 3.6, 0.33 * s, 8.12, 3.5, 0.33 * s, 0.023)
    box(0x17304d, 7.77, 1.08, s * 0.436, 0.78, 1.61, 0.045)
    for (let i = 0; i < 5; i++) {
      const col = [0x24758e, 0x297589, 0x338c95, 0x619c9a, 0xbadc83][i]
      const angle = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 0.6)
      part(new T.BoxGeometry(0.61, 0.041, 0.018), col, 7.77, 0.57 + 0.083 * i, 0.472 * s, angle)
    }
    bar(silver, 7.04, 1.58, 0.29 * s, 7.43, 2.14, 0.29 * s, 0.032)
  }
  for (let i = 1; i < 9; i++)
    bar(silver, 8.35 - i * 0.026, i * 0.244, -0.414, 8.35 - i * 0.026, i * 0.244, 0.414, 0.028)
  soft(ink, 7.77, 2.11, 0, 0.79, 0.13, 0.69)
  soft(navy, 8.045, 2.47, 0, 0.13, 0.71, 0.67)
  soft(cream, 7.34, 2.52, 0, 0.32, 0.053, 0.83)
  soft(navy, 7.26, 1.57, 0, 0.43, 0.06, 0.65)
  soft(ink, 7.29, 2.571, 0.08, 0.14, 0.046, 0.32)
  bar(ink, 7.28, 2.56, -0.27, 7.46, 2.86, -0.138, 0.013)
  ell(ink, 7.46, 2.86, -0.138, 0.05, 0.024, 0.024)
  const tilt = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.12)
  part(new T.BoxGeometry(1.38, 0.074, 1.45), navy, 7.64, 3.56, 0, tilt)
  part(new T.BoxGeometry(1.39, 0.026, 1.46), cream, 7.64, 3.61, 0, tilt)
  // Seated official, facing the net.
  const tan = 0xa96040
  ell(navy, 7.81, 2.26, 0, 0.197, 0.159, 0.196)
  bar(0x358594, 7.8, 2.32, 0, 7.73, 2.704, 0, 0.18)
  bar(cream, 7.737, 2.738, 0, 7.73, 2.78, 0, 0.108)
  bar(tan, 7.74, 2.758, 0, 7.703, 2.874, 0, 0.086)
  ell(tan, 7.69, 2.937, 0, 0.129, 0.15, 0.105)
  ell(0x392524, 7.737, 2.96, 0, 0.096, 0.142, 0.118)
  ell(cream, 7.694, 3.045, 0, 0.144, 0.082, 0.132)
  ell(cream, 7.573, 3.014, 0, 0.138, 0.014, 0.132)
  ell(ink, 7.59, 2.955, 0, 0.039, 0.034, 0.108)
  for (const s of [-1, 1]) {
    bar(navy, 7.78, 2.256, 0.11 * s, 7.32, 2.24, 0.14 * s, 0.102)
    bar(navy, 7.32, 2.24, 0.14 * s, 7.205, 1.71, 0.15 * s, 0.078)
    soft(cream, 7.155, 1.662, 0.15 * s, 0.269, 0.122, 0.128, 0.045)
    ell(0x358594, 7.733, 2.657, 0.175 * s, 0.1, 0.115, 0.086)
    bar(0x358594, 7.74, 2.665, 0.17 * s, 7.625, 2.515, 0.24 * s, 0.082)
    bar(tan, 7.638, 2.527, 0.24 * s, 7.56, 2.447, 0.25 * s, 0.053)
    bar(tan, 7.56, 2.447, 0.25 * s, 7.379, 2.601, 0.131 * s, 0.043)
    ell(tan, 7.354, 2.596, 0.114 * s, 0.062, 0.03, 0.046)
  }
  // Slatted player benches, draped towels, carry bags, bottles and coolers.
  for (const s of [-1, 1]) {
    const center = 4.8 * s
    for (const dz of [-1.12, 1.12]) {
      for (const x of [-8.957, -8.408]) {
        bar(navy, x, 0.024, center + dz, x, 0.484, center + dz, 0.046)
        soft(ink, x, 0.025, center + dz, 0.13, 0.05, 0.128)
      }
      soft(navy, -8.69, 0.448, center + dz, 0.72, 0.07, 0.092)
      bar(navy, -8.956, 0.449, center + dz, -9.084, 1.071, center + dz, 0.034)
    }
    for (let i = 0; i < 5; i++) {
      soft(silver, -8.416 - i * 0.132, 0.512, center, 0.124, 0.058, 2.72)
      soft(silver, -8.952 - i * 0.026, 0.592 + i * 0.11, center, 0.068, 0.094, 2.72)
    }
    const towel = s < 0 ? teal : 0x42a4af
    soft(towel, -8.625, 0.572, center - 0.675, 0.586, 0.064, 0.43)
    soft(towel, -8.34, 0.455, center - 0.675, 0.047, 0.29, 0.43)
    for (const d of [-1, 1]) {
      box(cream, -8.312, 0.453, center - 0.675 + d * 0.165, 0.009, 0.281, 0.024)
      box(cream, -8.624, 0.605, center - 0.675 + d * 0.165, 0.594, 0.005, 0.024)
      bar(cream, -8.89, 0.668, center - 0.675 + d * 0.09, -8.433, 0.668, center - 0.675 + d * 0.09, 0.065)
    }
    const z = center + 0.472
    soft(navy, -8.645, 0.731, z, 0.43, 0.363, 1.018, 0.143)
    soft(0x273b57, -8.438, 0.692, z, 0.107, 0.232, 0.718, 0.049)
    soft(s > 0 ? 0xc0e635 : 0xff6939, -8.378, 0.744, z, 0.016, 0.026, 0.612)
    for (const d of [-1, 1]) {
      bar(ink, -8.59, 0.929, z + 0.214 * d, -8.411, 0.592, z + 0.214 * d, 0.023)
      bar(ink, -8.59, 0.929, z + 0.214 * d, -8.587, 1.008, z + 0.103 * d, 0.022)
    }
    bar(ink, -8.587, 1.008, z - 0.103, -8.587, 1.008, z + 0.103, 0.032)
    const cz = center - 1.833
    soft(0xd34b30, -8.7, 0.32, cz, 0.571, 0.625, 0.548, 0.069)
    soft(cream, -8.7, 0.622, cz, 0.589, 0.1, 0.578, 0.038)
    soft(navy, -8.414, 0.551, cz, 0.028, 0.118, 0.074)
    bar(cream, -8.699, 0.482, cz + 0.282, -8.699, 0.447, cz + 0.282, 0.073)
    for (let i = 0; i < 3; i++) {
      const x = -8.55 - i * 0.11,
        z = cz + 0.128 - i * 0.128
      bar(0x82c9dc, x, 0.674, z, x, 0.873, z, 0.052)
      bar(cream, x, 0.703, z, x, 0.784, z, 0.053)
      bar(0x8db5cb, x, 0.87, z, x, 0.935, z, 0.026)
      bar(0x2357ab, x, 0.935, z, x, 0.956, z, 0.029)
    }
    // Broadcast camera on a low pedestal just outside the run-off.
    const x = s * 10.16,
      z2 = -18.11
    for (let j = 0; j < 3; j++) {
      const a = j * 2.094
      bar(ink, x, 1.125, z2, x + 0.6 * Math.sin(a), 0.02, z2 + 0.6 * Math.cos(a), 0.041)
    }
    soft(ink, x, 1.31, z2, 0.55, 0.44, 0.7)
    bar(0x243147, x, 1.35, z2 + 0.26, x - 0.092 * s, 1.35, z2 + 0.61, 0.159)
    bar(ink, x - 0.092 * s, 1.35, z2 + 0.6, x - 0.103 * s, 1.35, z2 + 0.66, 0.134)
    soft(navy, x, 1.596, z2, 0.38, 0.16, 0.51)
    box(0xff3d39, x, 1.58, z2 + 0.257, 0.105, 0.05, 0.009)
  }
  const geometry = mergeGeometries(parts)
  const equipment = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }))
  equipment.castShadow = true
  equipment.receiveShadow = true
  scene.add(equipment)
  // Project static triangle silhouettes once, so crossed bars do not
  // darken the same pixel twice and no shadow map is needed each frame.
  if (typeof document === 'undefined') return
  const shade = document.createElement('canvas')
  shade.width = 1728
  shade.height = 2880
  const ctx = shade.getContext('2d')
  ctx.setTransform(72, 0, 0, 72, 864, 1440)
  const coords = geometry.attributes.position
  const index = geometry.index.array
  const x = (i) => coords.getX(i) + 1.26 * coords.getY(i)
  const z = (i) => coords.getZ(i) + 0.84 * coords.getY(i)
  ctx.beginPath()
  for (let j = 0; j < index.length; j += 3) {
    const a = index[j],
      b = index[j + 1],
      c = index[j + 2]
    if ((x(b) - x(a)) * (z(c) - z(a)) < (z(b) - z(a)) * (x(c) - x(a))) continue
    ctx.moveTo(x(a), z(a))
    ctx.lineTo(x(b), z(b))
    ctx.lineTo(x(c), z(c))
    ctx.closePath()
  }
  ctx.fill()
  const map = new T.CanvasTexture(shade)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(24, 40),
    new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.36, depthWrite: false }),
  )
  shadow.position.y = 0.006
  shadow.rotation.x = -Math.PI * 0.5
  scene.add(shadow)
}

// On software WebGL, use a small projected silhouette instead of a shadow map.
export function courtShadow(scene, player) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 240
  const ctx = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  const mesh = new T.Mesh(
    new T.PlaneGeometry(6.5, 6.5),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      color: 0x091031,
      opacity: 0.32,
      map,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  scene.add(mesh)
  const project = (obj, offset = new T.Vector3()) => {
    const v = obj.localToWorld(offset).sub(player.root.position)
    return [v.x + v.y * 1.26, v.z + v.y * 0.84]
  }
  function line(a, b, r) {
    ctx.lineWidth = r
    ctx.beginPath()
    ctx.moveTo(...a)
    ctx.lineTo(...b)
    ctx.stroke()
  }
  ctx.setTransform(36.923, 0, 0, 36.923, 60, 75)
  ctx.lineCap = 'round'
  return () => {
    mesh.position.copy(player.root.position)
    mesh.position.y = 0.008
    mesh.position.x += 60 / 36.923
    mesh.position.z += 45 / 36.923
    ctx.clearRect(-2, -3, 8, 8)
    const chest = project(player.chest, new T.Vector3(0, 0.42, 0))
    line(project(player.hips), chest, 0.43)
    line(chest, project(player.head), 0.18)
    line(project(player.head), project(player.head, new T.Vector3(0, 0.1, 0)), 0.25)
    for (const leg of player.legs) {
      line(project(leg.foot, new T.Vector3(0, -0.038, -0.18)), project(leg.foot), 0.126)
      line(project(leg.foot), project(leg.knee), 0.13)
      line(project(leg.knee), project(leg.thigh), 0.185)
    }
    for (const arm of player.arms) {
      line(project(arm.upper), project(arm.elbow), 0.146)
      line(project(arm.elbow), project(arm.hand), 0.104)
    }
    line(project(player.bat), project(player.bat, new T.Vector3(0, 0.27, 0)), 0.045)

    ctx.beginPath()
    for (let i = 0; i <= 26; i++) {
      const t = (2 * Math.PI * i) / 26
      const position = project(player.bat, new T.Vector3(0.146 * Math.sin(t), 0.432 + 0.191 * Math.cos(t), 0))
      if (i) ctx.lineTo(...position)
      else ctx.moveTo(...position)
    }
    ctx.lineWidth = 0.035
    ctx.stroke()
    map.needsUpdate = true
  }
}
