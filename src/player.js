import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { clamp } from './tennis.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const pi = Math.PI,
  Y = V(0, 1, 0)
const materials = new Map()
function mat(color) {
  if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: 0.8 }))
  return materials.get(color)
}
function attach(parent, obj, x, y, z) {
  parent.add(obj)
  obj.position.set(x, y, z)
  return obj
}
const group = (parent, x = 0, y = 0, z = 0) => attach(parent, new T.Group(), x, y, z)
function mesh(parent, geo, color, x = 0, y = 0, z = 0) {
  const piece = new T.Mesh(geo, mat(color))
  piece.castShadow = true
  piece.receiveShadow = true
  return attach(parent, piece, x, y, z)
}
const unit = new T.SphereGeometry(1, 20, 14)
function oval(parent, color, x, y, z, rx, ry, rz) {
  const part = mesh(parent, unit, color, x, y, z)
  part.scale.set(rx, ry, rz)
  return part
}
// Each cross section specifies height, width, depth and forward offset.
function form(parent, color, rings) {
  const vertices = [],
    faces = [],
    n = 24
  rings.forEach(([y, x, z = x, off = 0], r) => {
    for (let i = 0; i < n; i++) {
      const a = (i * pi * 2) / n
      vertices.push(Math.cos(a) * x, y, Math.sin(a) * z + off)
      if (!r) continue
      const j = r * n + i,
        k = r * n + ((i + 1) % n)
      faces.push(j - n, j, k, k, k - n, j - n)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return mesh(parent, g, color)
}
function between(piece, a, b) {
  const axis = b.clone().sub(a)
  piece.position.copy(a)
  piece.scale.y = axis.length()
  piece.quaternion.setFromUnitVectors(Y, axis.normalize())
}
function rod(parent, color, a, b, r) {
  const stick = mesh(parent, new T.CylinderGeometry(r, r, 1, 9).translate(0, 0.5, 0), color)
  between(stick, a, b)
  return stick
}
function racket(parent) {
  const root = group(parent)
  rod(root, 0xe9e9ee, V(0, -0.08), V(0, 0.14), 0.018)
  rod(root, 0x0b1624, V(0, -0.09), V(0, -0.065), 0.022)
  const frame = []
  for (let i = 0; i < 48; i++) {
    const a = (pi * 2 * i) / 48
    frame.push(V(0.146 * Math.cos(a), 0.432 + 0.191 * Math.sin(a), 0))
  }
  const curve = new T.CatmullRomCurve3(frame, true)
  mesh(root, new T.TubeGeometry(curve, 64, 0.012, 8, true), 0x111f2e)
  const strings = []
  for (const s of [-1, 1]) {
    rod(root, 0x182535, V(0, 0.12), V(0.11 * s, 0.282), 0.012)
    rod(root, 0xc1f829, V(0, 0.135), V(0.053 * s, 0.205), 0.013)
    const points = frame.slice(s === 1 ? 0 : 24, s === 1 ? 10 : 34)
    mesh(root, new T.TubeGeometry(new T.CatmullRomCurve3(points), 12, 0.013, 8), 0xd6ff31)
  }
  for (let i = -8; i <= 8; i++) {
    const t = i / 9,
      k = Math.sqrt(1 - t * t)
    strings.push(
      V(-0.146 * k, 0.432 + 0.191 * t),
      V(0.146 * k, 0.432 + 0.191 * t),
      V(t * 0.146, 0.432 + 0.191 * k),
      V(t * 0.146, 0.432 - 0.191 * k),
    )
  }
  const g = new T.BufferGeometry().setFromPoints(strings)
  root.add(
    new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xf3ecd1, transparent: true, opacity: 0.37 })),
  )
  return root
}
const white = 0xf5f6fa,
  navy = 0x182444,
  ink = 0x21171a
export class Player {
  constructor(scene, opponent) {
    this.root = group(scene)
    this.opponent = opponent
    if (opponent) this.root.rotation.y = pi
    const skin = opponent ? 0x9c5330 : 0xc67849,
      hair = opponent ? 0x20161a : 0x392020
    const jersey = opponent ? 0xff542e : white
    const trim = opponent ? navy : 0xd9ff30
    this.chest = group(this.root)
    const chest = this.chest
    shirt(chest, jersey, opponent)
    form(chest, skin, [
      [0.51, 0.077],
      [0.66, 0.08],
    ])
    form(chest, opponent ? navy : 0xcbd8e2, [
      [0.535, 0.117, 0.096],
      [0.56, 0.092, 0.087],
      [0.566, 0.078, 0.073],
    ])
    for (let i = 0; i < 3; i++)
      rod(chest, navy, V(-0.032 + 0.021 * i, 0.454, 0.136), V(-0.014 + 0.021 * i, 0.486, 0.123), 0.005)
    this.head = group(chest, 0, 0.692, -0.024)
    const head = this.head
    head.scale.set(0.87, 0.914, 0.9)
    oval(head, skin, 0, 0, 0, 0.113, 0.141, 0.129)
    oval(head, skin, 0, -0.046, -0.036, 0.1, 0.105, 0.1)
    oval(head, skin, 0, -0.035, -0.132, 0.021, 0.022, 0.03)
    oval(head, hair, 0, 0.042, 0.032, 0.124, 0.129, 0.124)
    for (const s of [-1, 1]) {
      oval(head, skin, s * 0.108, -0.019, 0, 0.021, 0.033, 0.02)
      oval(head, ink, s * 0.045, -0.012, -0.123, 0.013, 0.008, 0.006)
      rod(head, hair, V(0.025 * s, 0.009, -0.127), V(0.064 * s, 0.014, -0.118), 0.007)
    }
    this.ties = band(head, hair)
    this.hips = group(this.root)
    oval(this.hips, navy, 0, -0.076, 0, 0.183, 0.138, 0.121)
    this.arms = []
    this.legs = []
    for (const side of [-1, 1]) {
      const thigh = group(this.root)
      form(thigh, skin, [
        [0, 0.087],
        [0.32, 0.1],
        [0.85, 0.068],
        [1, 0.058],
      ])
      form(thigh, navy, [
        [-0.14, 0.041, 0.079],
        [-0.018, 0.084, 0.102],
        [0.24, 0.109, 0.122],
        [0.49, 0.108, 0.113],
        [0.65, 0.111, 0.117],
        [0.652, 0.001],
      ])
      form(thigh, trim, [
        [0.587, 0.114, 0.12],
        [0.608, 0.111, 0.1171],
      ])
      const shin = group(this.root)
      form(shin, skin, [
        [0, 0.058],
        [0.15, 0.062],
        [0.37, 0.069, 0.074, -0.009],
        [0.67, 0.048],
        [1, 0.039],
      ])
      form(shin, white, [
        [0.56, 0.058],
        [0.61, 0.059],
        [0.82, 0.047],
        [1, 0.047],
      ])
      form(shin, navy, [
        [0.585, 0.06],
        [0.614, 0.06],
      ])
      const foot = group(this.root)
      shoe(foot, trim, side)
      this.legs.push({ side, thigh, shin, foot, knee: oval(this.root, skin, 0, 0, 0, 0.061, 0.064, 0.061) })
      const upper = group(this.root)
      form(upper, skin, [
        [0, 0.066],
        [0.48, 0.076],
        [0.86, 0.052],
        [1, 0.049],
      ])
      form(upper, jersey, [
        [-0.22, 0.01],
        [-0.16, 0.071],
        [0.045, 0.095],
        [0.37, 0.092],
        [0.56, 0.086],
        [0.562, 0.001],
      ])
      form(upper, opponent ? navy : 0xe4eaf3, [
        [0.494, 0.09],
        [0.54, 0.088],
      ])
      form(upper, trim, [
        [0.46, 0.092],
        [0.485, 0.091],
      ])
      const lower = group(this.root)
      form(lower, skin, [
        [0, 0.049],
        [0.21, 0.059],
        [0.37, 0.057],
        [0.85, 0.036],
        [1, 0.039],
      ])
      form(lower, white, [
        [0.58, 0.052],
        [0.615, 0.054],
        [0.802, 0.048],
        [0.83, 0.045],
      ])
      form(lower, navy, [
        [0.648, 0.054],
        [0.673, 0.054],
      ])
      const palm = group(this.root)
      oval(palm, skin, 0, 0, 0, 0.047, 0.058, 0.048)
      for (let j = 0; j < 4; j++) oval(palm, skin, 0.019, -0.039 + j * 0.025, -0.03, 0.026, 0.014, 0.025)
      oval(palm, skin, -0.02, 0.015, -0.027, 0.023, 0.038, 0.03)
      this.arms.push({
        side,
        upper,
        lower,
        elbow: oval(this.root, skin, 0, 0, 0, 0.051, 0.056, 0.055),
        hand: palm,
      })
    }
    this.bat = racket(this.root)
    for (const limb of this.legs)
      for (const joint of [limb.thigh, limb.shin, limb.foot]) batchRigidDetails(joint)
    for (const limb of this.arms)
      for (const joint of [limb.upper, limb.lower, limb.hand]) batchRigidDetails(joint)
    for (const joint of [this.bat, this.head, this.chest]) batchRigidDetails(joint)
    this.reset()
  }
  reset() {
    this.cycle = 0
    this.speed = 0
    this.motion = V()
    this.shape = 0.3
    this.holding = 0
    this.pose = V(0.18, 1, -0.48)
    this.tip = V(0, 0.8, -0.52)
    this.free = V(-0.16, 1.07, -0.54)
  }
  update(data, time, dt, hand, pose, ballX) {
    const { root, chest, hips, head } = this
    const facing = this.opponent ? -1 : 1
    root.position.set(data.x, 0, data.z)
    root.scale.x = hand
    const side = data.side * hand
    const prep = data.prep || 0,
      serving = data.toss > 0 || (data.serve && data.stroke < 0.74)
    const swing = serving
      ? data.toss
        ? (data.toss - 1) * 0.77
        : data.stroke
      : prep
        ? Math.min(data.committed ? 0 : -0.057, prep - 0.58)
        : data.stroke
    const load = smooth(-0.58, -0.2, swing)
    const release = smooth(-0.17, 0.19, swing)
    const finish = 1 - smooth(0.34, 0.72, swing)
    const active = load * finish
    const wind = active * (1 - release)
    const high = clamp((data.contactHeight ?? 1.05) - 1.04, -0.85, 1.35)
    const strike = serving ? 0 : smooth(-0.28, -0.015, swing) * (1 - smooth(0.01, 0.3, swing))
    const lower = Math.max(0, -high) * strike
    const reach = clamp(Math.abs(data.contactX ?? 0.85) - 0.89, 0, 0.7) * strike
    const back = side < 0 ? strike : 0
    const lean = side * reach * 0.8 - 0.155 * back
    const step = 1 - Math.exp(-dt * 15)
    const velocity = V(data.velocity * facing * hand, 0, data.vz * facing)
    this.motion.lerp(velocity, step)
    const speed = this.motion.length()
    const run = (this.speed = clamp(speed / 4.5, 0, 1))
    const across = this.motion.x / Math.max(0.5, speed)
    const along = this.motion.z / Math.max(0.5, speed)
    this.cycle += dt * (9 + speed * 1.05)
    const stride = Math.sin(this.cycle) * run
    const jump = serving ? smooth(-0.24, -0.02, swing) * (1 - smooth(0, 0.2, swing)) : 0
    const lift = smooth(-0.04, 0.16, swing) * (1 - smooth(0.2, 0.48, swing))
    const loadLegs = serving ? smooth(-0.72, -0.3, swing) * (1 - smooth(-0.27, -0.03, swing)) : wind
    const kick = serving ? smooth(0.005, 0.174, swing) * (1 - smooth(0.206, 0.47, swing)) : 0
    const coil = serving ? smooth(-0.75, -0.38, swing) * (1 - smooth(-0.3, -0.03, swing)) : 0
    const center =
      0.872 -
      0.082 * coil -
      0.035 * kick +
      0.012 * Math.sin(time * 4.8) -
      0.066 * loadLegs -
      0.215 * lower +
      0.044 * lift +
      0.105 * Math.max(high, 0) * strike +
      0.045 * stride * stride +
      0.178 * jump
    const twist = active * side * (serving ? 1.22 - 2.05 * release : 1.04 - 1.99 * release)
    const turn =
      twist -
      (this.opponent ? 0.8 : 0.665) * back +
      (1 - active) * (0.11 + run * across * 0.29 + stride * 0.14)
    const transfer = side * active * (0.092 - 0.18 * release)
    hips.position.set(transfer + lean * 0.49 - 0.044 * back, center, -0.16 * kick)
    hips.rotation.y = -turn * 0.54 - 0.36 * coil
    chest.position.copy(hips.position)
    chest.rotation.set(
      -0.31 + 0.118 * active - 0.29 * lower + 0.14 * along * run + 0.26 * jump - 0.13 * lift - 0.235 * kick,
      -turn,
      -(pose?.lean || 0) * hand * 0.32 -
        0.21 * across * run -
        lean -
        0.344 * coil +
        0.078 * side * active * (release * 2 - 1),
      'YXZ',
    )
    head.rotation.x = -chest.rotation.x * 0.82 + 0.035 * Math.sin(time * 2.7) + 0.25 * jump
    head.rotation.y = 0.78 * turn - clamp((ballX - data.x) * 0.115, -0.56, 0.56) * hand * facing
    head.rotation.z = -chest.rotation.z * 0.64
    for (const [i, tie] of this.ties.entries()) {
      tie.rotation.x = -0.24 - 0.48 * run - 0.32 * lift + 0.085 * Math.sin(13 * time + i)
      tie.rotation.z = (i ? 1 : -1) * 0.47 - 0.26 * stride + turn * 0.35
    }
    for (const leg of this.legs) {
      const s = leg.side,
        foot = leg.foot
      const start = V(s * 0.102, -0.038, 0)
        .applyQuaternion(hips.quaternion)
        .add(hips.position)
      // A runner turns into the travel direction. The stance leg sweeps back
      // at ground speed while the other heel lifts and comes through.
      const support = s * Math.cos(this.cycle)
      const airborne = run * Math.max(0, support)
      const track = clamp(speed / (9 + speed * 1.05), 0.22, 0.47) * s * stride
      const plant = 0.345 - 0.14 * run + 0.032 * wind - 0.112 * coil - 0.161 * jump - 0.134 * kick
      const pivot = lift * (s === side ? 1 : 0.025)
      const split = clamp(0.17 + 0.5 * active + 0.25 * run, 0, 1)
      const runYaw = -across * run * 0.83
      const off = V(s * plant, 0, s * (0.04 + side * active * 0.105 + 0.066 * coil + 0.075 * run))
      off.applyAxisAngle(Y, runYaw * 0.88)
      const travel = clamp(speed / 5.4, 0, 1)
      const dx = track * across * (0.32 + 0.49 * travel)
      const dz = track * along + 0.044 * s * stride
      const legLift = s > 0 ? kick : 0
      foot.position.set(
        off.x + dx - 0.117 * kick,
        0.077 + 0.205 * airborne + 0.102 * pivot + 0.109 * jump + 0.192 * legLift,
        off.z + dz - 0.093 * pivot + 0.328 * legLift - 0.235 * kick * (s < 0 ? 1 : 0),
      )
      foot.rotation.order = 'YXZ'
      foot.rotation.y = -s * 0.32 * (1 - run) + runYaw - turn * split * 0.65
      foot.rotation.x = -0.74 * airborne - 0.51 * pivot - 0.48 * jump - 0.77 * legLift
      const guide = V(s * (0.29 - 0.24 * run), 0, -1).applyAxisAngle(Y, runYaw - 0.53 * turn)
      const knee = joint(start, foot.position, guide, 0.432)
      leg.knee.position.copy(knee)
      between(leg.thigh, start, knee)
      between(leg.shin, knee, foot.position)
    }
    const shoulder = (s) =>
      V(s * 0.217, 0.444, 0)
        .applyQuaternion(chest.quaternion)
        .add(chest.position)
    const pivot = shoulder(1)
    const ready = V(
      0.231 + 0.244 * run + 0.066 * stride,
      center + 0.161 - 0.079 * stride,
      -0.565 + 0.145 * stride + 0.094 * run,
    )
    const up = V(0.43 + 0.49 * run, 0.69 - 0.384 * run, -0.61)
    const left = V(-0.156 - 0.26 * run, center + 0.244 + 0.11 * stride, -0.635 - 0.144 * stride)
    this.holding += ((data.holding ? 1 : 0) - this.holding) * step
    if (this.holding > 0.0001) {
      ready.lerp(V(0.42, 1.01, -0.38), this.holding)
      up.lerp(V(0.52, 0.67, -0.5), this.holding)
      left.lerp(V(-0.31, 1.036, -0.41), this.holding)
    }
    if (pose) {
      const projected = (p) =>
        V(p.x * 0.416 * hand, center + 0.435 - p.y * 0.395, clamp(p.z * 0.23 - 0.215, -0.605, 0.12))
      this.pose.lerp(projected(pose), step)
      this.tip.lerp(
        pose.tip
          ? V((pose.tip.x - pose.x) * hand, pose.y - pose.tip.y, -0.32)
          : V(this.pose.x, 0.24 + 0.4 * (this.pose.y - center), -0.4),
        step,
      )
      ready.copy(this.pose)
      up.copy(this.tip)
      if (pose.free) left.copy(this.free.lerp(projected(pose.free), step))
    }
    let grip = ready,
      dir = up.normalize(),
      free = left,
      roll = -0.29
    if (serving) {
      const s = swing
      const start = smooth(-0.77, -0.44, s)
      const recover = smooth(0.28, 0.65, s)
      grip = V(0.42, 1.01, -0.38)
        .lerp(V(0.43, 1.57, 0.23), start)
        .lerp(V(0.32, 1.79, 0.15), smooth(-0.36, -0.155, s))
        .lerp(V(0.27, 2.1, -0.33), smooth(-0.155, 0, s))
        .lerp(V(0.065, 1.5, -0.64), smooth(0, 0.14, s))
        .lerp(V(-0.28, 0.97, -0.39), smooth(0.14, 0.28, s))
        .lerp(ready, recover)
      dir = V(0.52, 0.67, -0.5)
        .lerp(V(0.52, 0.84, 0.16), start)
        .lerp(V(0.39, -0.44, 0.72), smooth(-0.38, -0.16, s))
        .lerp(V(0.16, 0.99, -0.07), smooth(-0.16, 0, s))
        .lerp(V(-0.43, -0.26, -0.77), smooth(0, 0.14, s))
        .lerp(V(-0.8, -0.42, 0.09), smooth(0.14, 0.28, s))
        .lerp(up, recover)
      free = V(-0.31, 1.036, -0.41)
        .lerp(V(-0.11, 1.98, -0.38), smooth(-0.77, -0.45, s))
        .lerp(V(-0.29, 1.23, -0.27), smooth(-0.25, 0.04, s))
        .lerp(left, recover)
    } else if (active > 0) {
      const slice = data.shot === 'slice'
      const desired = slice ? -0.53 : data.shot === 'lob' ? 0.93 : data.shot === 'topspin' ? 0.72 : 0.3
      this.shape += (desired - this.shape) * (1 - Math.exp(-dt * 17))
      const path = this.shape
      // Solve from the desired string centre back to the grip. The angle
      // opens on a low reach and rises on a shoulder-high ball.
      const contact = V(
        clamp((data.contactX ?? 0.84) * hand, -1.52, 1.52),
        clamp(data.contactHeight ?? 1.05, 0.23, 2.23),
        clamp(data.contactZ ?? -0.64, -0.87, 0.17),
      )
      const axis = contact.clone().sub(pivot).normalize()
      const nominal = V(side, high * 0.88 - 0.04, -0.07).normalize()
      const amount = clamp(
        (contact.clone().addScaledVector(nominal, -0.432).distanceTo(pivot) - 0.57) * 4.7,
        0,
        1,
      )
      const face = nominal.lerp(axis, amount).normalize()
      const hit = contact.addScaledVector(face, -0.432)
      const drop = V(
        side * (side === 1 ? 0.637 : 0.515),
        center + 0.235 + high * 0.51 - path * 0.31,
        side === 1 ? -0.06 : -0.31,
      )
      const turnGrip = side > 0 ? V(0.52, center + 0.571, 0.13) : V(-0.434, center + 0.5, -0.36)
      const turnHead = V(side * 0.51, 0.77, 0.48)
      const drive = smooth(-0.3, -0.12, swing)
      const sweep = smooth(-0.13, 0.14, swing)
      // Keep the racket moving through impact.
      const prepare = clamp((swing + 0.134) / 0.134, 0, 1) ** 1.36,
        push = 1 - clamp(1 - swing / 0.171, 0, 1) ** 1.28
      const wrap = smooth(0.157, 0.335, swing)
      const finalY = slice ? 1.08 : 1.54 + path * 0.17
      const through = V(-side * 0.076, finalY - 0.085, -0.733)
      const finishGrip = V(-side * (side === 1 ? 0.341 : 0.605), finalY, -0.228)
      grip = turnGrip.lerp(drop, drive).lerp(hit, prepare).lerp(through, push).lerp(finishGrip, wrap)
      grip.lerp(ready, 1 - active)
      dir = turnHead
        .lerp(V(side * 0.79, -path * 0.5, 0.57), drive)
        .lerp(face, prepare)
        .lerp(V(-side * 0.694, path * 0.74, -0.71), push)
        .lerp(V(-side * 0.72, slice ? -0.42 : 0.25, 0.614), wrap)
      // Arc the racket over the shoulder on recovery, avoiding a flip
      // between opposite racket directions during a running slice.
      if (swing > 0.335) {
        const t = 1 - active
        const highPoint = V(-0.27 * side, 1, -0.38)
        dir
          .multiplyScalar((1 - t) ** 2)
          .addScaledVector(highPoint, 2 * t * (1 - t))
          .addScaledVector(up, t * t)
      } else dir.lerp(up, 1 - active)
      const balance = V(-0.298, center + 0.269, -0.835)
        .lerp(V(-0.488, center + 0.208, -0.539), smooth(-0.23, -0.025, swing))
        .lerp(V(-0.252, center + 0.203, -0.325), sweep)
      const assist = grip.clone().addScaledVector(dir.clone().normalize(), 0.108)
      free = (side < 0 && !slice ? assist : balance).lerp(left, 1 - active)
      roll = -0.29 + active * (0.29 + side * (slice ? -0.23 : 0.14) - side * push * 0.63)
    }
    for (const arm of this.arms) {
      const s = arm.side,
        origin = shoulder(s)
      const wrist = (s === 1 ? grip : free).clone().sub(origin).clampLength(0.15, 0.673).add(origin)
      const pole = V(s * 0.64, -1, 0.71)
      const elbow = joint(origin, wrist, pole, 0.339)
      between(arm.upper, origin, elbow)
      between(arm.lower, elbow, wrist)
      arm.elbow.position.copy(elbow)
      arm.hand.position.copy(wrist)
      arm.hand.quaternion.copy(arm.lower.quaternion)
      if (s === 1) {
        this.bat.position.copy(wrist)
        this.bat.quaternion.setFromUnitVectors(Y, dir.normalize())
        this.bat.rotateY(roll)
        arm.hand.quaternion.copy(this.bat.quaternion)
      }
    }
  }
}
function smooth(a, b, t) {
  const u = clamp((t - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}
function joint(start, end, pole, length) {
  const axis = end.clone().sub(start)
  const bend = Math.sqrt(Math.max(0.0005, length * length - axis.lengthSq() * 0.25))
  axis.normalize()
  pole.addScaledVector(axis, -pole.dot(axis)).normalize()
  return start.clone().lerp(end, 0.5).addScaledVector(pole, bend)
}
// Fabric follows the torso, with compression folds gathered around the
// waist, diagonal seams at the shoulder and a narrow contrasting side panel.
function shirt(chest, color, opponent) {
  const shape = [
    [-0.079, 0.213, 0.162],
    [-0.052, 0.215, 0.158],
    [-0.008, 0.206, 0.143],
    [0.08, 0.198, 0.131],
    [0.16, 0.183, 0.118],
    [0.3, 0.204, 0.131],
    [0.397, 0.23, 0.139],
    [0.461, 0.244, 0.124],
    [0.515, 0.206, 0.104],
    [0.553, 0.095, 0.082],
    [0.562, 0.04, 0.05],
  ]
  const geo = new T.PlaneGeometry(1, 1, 64, 76)
  const { position } = geo.attributes,
    colors = []
  const base = new T.Color(color)
  const panel = new T.Color(opponent ? 0xc33819 : 0xb6c4df)
  const edge = new T.Color(opponent ? 0x192036 : 0x20385a)
  for (let i = 0; i < position.count; i++) {
    const a = position.getX(i) * pi * 2
    const y = Math.min(0.562, (position.getY(i) + 0.5) * 0.624 - 0.062)
    const j = clamp(
      shape.findIndex((k) => k[0] >= y),
      1,
      shape.length - 1,
    )
    const [y0, x0, z0] = shape[j - 1],
      [y1, x1, z1] = shape[j]
    const u = clamp((y - y0) / (y1 - y0), 0, 1)
    const x = Math.sin(a),
      z = Math.cos(a)
    const f =
      Math.sin(75 * y + 2.7 * x + 1.93 * z + Math.sin(4 * a + y * 4)) * 0.004 +
      Math.sin(128 * y - 5 * x + Math.sin(3 * a + 17 * y)) * 0.002
    const taper = 1 - smooth(0.03, 0.28, y)
    const fold =
      f * taper +
      0.002 * Math.sin(13 * a + Math.sin(y * 21)) * (1 - smooth(0.3, 0.52, y)) +
      0.003 * Math.sin(63 * y - 8 * x + 4 * z) * smooth(0.18, 0.42, y)
    position.setXYZ(
      i,
      x * (x0 + u * (x1 - x0) + fold),
      y + 0.009 * Math.sin(2 * a + 1) * taper,
      z * (z0 + u * (z1 - z0) + fold),
    )
    const shade = base.clone()
    const seam = Math.abs(z) - 0.295 - 0.071 * Math.sin(y * 9)
    if (seam < 0.045 && y < 0.477) shade.copy(seam < 0 ? panel : edge)
    if (y < -0.042) shade.copy(panel)
    const back = y - 0.452 + 0.12 * Math.pow(x, 2)
    if (z > 0 && Math.abs(back) < 0.004) shade.copy(panel)
    if (z > 0 && back > 0.014 && y < 0.484) shade.multiplyScalar(0.87)
    shade.multiplyScalar(0.91 + 0.024 * Math.sin(92 * a + y * 4) - 0.13 * taper)
    colors.push(...shade.toArray())
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  // The pattern runs clockwise round the player.
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.92 })
  const top = new T.Mesh(geo, material)
  chest.add(top)
}
function shoe(foot, trim, s) {
  form(foot, 0x142334, [
    [-0.073, 0.04, 0.11, -0.057],
    [-0.07, 0.072, 0.155, -0.057],
    [-0.057, 0.076, 0.157, -0.057],
  ])
  form(foot, white, [
    [-0.061, 0.075, 0.156, -0.057],
    [-0.043, 0.078, 0.161, -0.059],
    [-0.024, 0.074, 0.154, -0.058],
    [0.015, 0.067, 0.137, -0.047],
    [0.059, 0.063, 0.078, 0.002],
    [0.066, 0.049, 0.054, 0.005],
  ])
  form(foot, navy, [
    [-0.032, 0.076, 0.157, -0.055],
    [-0.011, 0.073, 0.15, -0.054],
    [0.023, 0.067, 0.12, -0.031],
    [0.043, 0.062, 0.086, -0.005],
  ])
  form(foot, trim, [
    [-0.057, 0.077, 0.156, -0.057],
    [-0.045, 0.079, 0.161, -0.058],
  ])
  for (let i = 0; i < 3; i++)
    rod(foot, white, V(s * 0.071, -0.011, -0.049 + i * 0.027), V(s * 0.071, 0.031, -0.018 + i * 0.027), 0.007)
  oval(foot, trim, 0, 0.011, 0.087, 0.024, 0.03, 0.008)
  for (let i = 0; i < 4; i++)
    rod(
      foot,
      white,
      V(-0.032, 0.026 + i * 0.009, -0.124 + i * 0.018),
      V(0.032, 0.026 + i * 0.009, -0.124 + i * 0.018),
      0.005,
    )
}
function band(head, hair) {
  const curl = []
  for (let i = 0; i < 76; i++) {
    const a = 2.4 * i,
      t = 0.24 + 1.2 * Math.sqrt(i / 76)
    const points = []
    for (let j = 0; j <= 7; j++) {
      const k = a + (0.27 * j) / 7
      const v = t + 0.27 * Math.sin(j / 4 - 0.5)
      const amp = 0.114 + 0.008 * Math.sin(7.21 * i) + 0.01 * Math.sin(j * 0.73)
      points.push(
        V(
          Math.cos(k) * amp * Math.sin(v) + 0.012,
          0.05 + amp * Math.cos(v),
          0.018 + Math.sin(k) * amp * 1.17 * Math.sin(v),
        ),
      )
    }
    const g = new T.TubeGeometry(new T.CatmullRomCurve3(points), 7, 0.014, 5)
    const c = new T.Color(hair).multiplyScalar(
      0.64 + 0.46 * Math.sin(i * 1.78) + 0.43 * Math.abs(Math.sin(i)),
    )
    const colors = []
    for (let j = 0; j < g.attributes.position.count; j++) colors.push(...c.toArray())
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    curl.push(g)
  }
  head.add(
    new T.Mesh(mergeGeometries(curl), new T.MeshStandardMaterial({ roughness: 0.64, vertexColors: true })),
  )
  form(head, white, [
    [0.02, 0.124, 0.141, 0.014],
    [0.027, 0.133, 0.154, 0.014],
    [0.046, 0.134, 0.155, 0.014],
    [0.053, 0.131, 0.154, 0.014],
    [0.069, 0.132, 0.153, 0.014],
    [0.075, 0.127, 0.148, 0.014],
  ])
  oval(head, white, -0.016, 0.046, 0.169, 0.028, 0.021, 0.022)
  const ties = []
  for (const s of [-1, 1]) {
    const cloth = group(head, -0.016, 0.046, 0.166)
    const len = s > 0 ? 0.127 : 0.167
    form(cloth, white, [
      [-len, 0.016, 0.005, 0.045],
      [-len * 0.82, 0.023, 0.006, 0.04],
      [-len * 0.59, 0.022, 0.006, 0.026],
      [-len * 0.3, 0.019, 0.005, 0.021],
      [0, 0.013, 0.008, 0.001],
    ])
    ties.push(cloth)
  }
  return ties
}
// Merge rigid details once per bone. Keep articulated joints, fabric and
// translucent strings independent while reducing per-frame draw calls.
const apparel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })
function batchRigidDetails(parent) {
  const rigid = parent.children.filter(
    (child) => child.isMesh && child.material.isMeshStandardMaterial && !child.material.vertexColors,
  )
  if (rigid.length < 2) return
  const pieces = rigid.map((child) => {
    child.updateMatrix()
    const g = child.geometry.clone().applyMatrix4(child.matrix)
    const rgb = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) child.material.color.toArray(rgb, i)
    g.deleteAttribute('uv')
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    return g
  })
  const geometry = mergeGeometries(pieces)
  if (!geometry) return
  parent.remove(...rigid)
  parent.add(new T.Mesh(geometry, apparel))
}
