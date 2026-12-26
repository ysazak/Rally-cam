import { clamp, homeZ, bounds } from './tennis.js'

// Search in a wrist-centred region, using shoulder width as the image scale.
// Prioritize a small, highly saturated pink region on the tip of the frame.
export function locateRacket({ width: w, height: h, data }, wrist, elbow, span) {
  const wx = wrist.x,
    wy = wrist.y
  let sumX = 0,
    sumY = 0,
    count = 0
  const idx = (x, y) => (Math.round(y) * w + Math.round(x)) * 4
  const luma = (i) => (data[i] + data[i + 1] * 2 + data[i + 2]) / 4
  const rad = span * 2.15
  const angle = Math.atan2(wy - elbow.y, wx - elbow.x)
  for (let y = Math.max(0, Math.floor(wy - rad)); y < Math.min(h, wy + rad); y++) {
    for (let x = Math.max(0, Math.floor(wx - rad)); x < Math.min(w, wx + rad); x++) {
      const i = idx(x, y),
        r = data[i],
        g = data[i + 1],
        b = data[i + 2]
      if (r < 132 || b < 68 || r - g < 62 || b - g < 32 || b > r * 1.35) continue
      const d = Math.hypot(x - wx, y - wy) / span
      if (d < 0.58 || d > 2.12 || Math.cos(angle - Math.atan2(y - wy, x - wx)) < -0.4) continue
      sumX += x
      sumY += y
      count++
    }
  }
  if (count >= 4 && count < span * span * 0.085) {
    const x = sumX / count,
      y = sumY / count
    let close = 0
    const radius = Math.max(3, span * 0.1)
    for (let j = Math.max(0, Math.floor(y - radius)); j < Math.min(h, y + radius); j++)
      for (let k = Math.max(0, Math.floor(x - radius)); k < Math.min(w, x + radius); k++) {
        const i = idx(k, j)
        if (data[i] - data[i + 1] > 62 && data[i + 2] - data[i + 1] > 32) close++
      }
    if (close > count * 0.52) return { x, y, kind: 'Tape' }
  }
  // Score oval rims oriented away from the hand. A rim needs contrast
  // along most of its perimeter and coverage in all four quadrants.
  let best = null,
    bestScore = 0.63
  for (let step = -9; step <= 9; step++) {
    const a = angle + 0.18 * step,
      ux = Math.cos(a),
      uy = Math.sin(a)
    for (const scale of [0.72, 0.88, 1, 1.14, 1.28]) {
      const size = span * scale
      const cx = wx + ux * size,
        cy = wy + uy * size
      for (const ratio of [0.17, 0.31]) {
        const quadrants = [0, 0, 0, 0]
        let score = 0
        for (let i = 0; i < 32; i++) {
          const theta = (i * Math.PI) / 16
          const dx = Math.cos(theta) * 0.443,
            dy = Math.sin(theta) * ratio
          const rx = ux * dx - uy * dy,
            ry = uy * dx + ux * dy
          const x = cx + rx * size,
            y = cy + ry * size
          if (x < 5 || x >= w - 5 || y < 5 || y >= h - 5) continue
          const factor = 2.6 / Math.hypot(rx, ry)
          const mid = luma(idx(x, y))
          const outside = luma(idx(x + rx * factor, y + ry * factor))
          const inside = luma(idx(x - rx * factor, y - ry * factor))
          const contrast = Math.min(Math.abs(mid - outside), Math.abs(mid - inside))
          if (contrast > 24) quadrants[i >> 3]++
          score += Math.min(1, contrast / 52)
        }
        score = score / 32 - 0.004 * Math.abs(step)
        if (score > bestScore && quadrants.every((n) => n >= 3)) {
          bestScore = score
          best = { x: cx + ux * size * 0.443, y: cy + uy * size * 0.443, kind: 'Rim' }
        }
      }
    }
  }
  return best
}

// Scale torso translations to the playable area. Perspective changes the
// apparent length of the spine with distance. Shoulder width alone would
// register every rotation during a backhand as a backward step.
const deadZone = (d, size) => Math.sign(d) * Math.max(0, Math.abs(d) - size)
export function bodyControls(mid, torso, center, scale, rest, compact = false) {
  const ratio = clamp(torso / rest, 0.68, 1.45)
  const lateral = deadZone((mid - center) / (scale * ratio), 0.055)
  const advance = deadZone(ratio - 1, 0.042) * (compact ? 1.56 : 1)
  return {
    position: clamp(lateral / (compact ? 0.64 : 1.04), -1, 1),
    depth: clamp(homeZ - advance * (advance > 0 ? 39 : 16), bounds.front, bounds.back),
  }
}

// Lowering the free hand below the active region keeps the last target.
export function handTarget({ x, y }) {
  if (y > 1.05 || y < -0.55) return null
  return { aim: clamp(x / 0.78, -1, 1), depth: clamp((1 - y) / 1.21, 0, 1) }
}

// Coordinates below are mirrored (screen right is the user's right).
export class Motion {
  constructor() {
    this.history = []
    this.lastSwing = -Infinity
  }
  observe(sample, hand, now) {
    const recent = this.history.filter((s) => now - s.time < 210)
    this.history = recent
    const s = { ...sample, time: now }
    recent.push(s)
    if (recent.length < 2 || now - this.lastSwing < 675) return
    // A deeply turned player can briefly swap left and right wrist
    // landmarks. Avoid using the discontinuity as velocity evidence.
    const facing = (sample) => (sample.span ?? 1) > 0.38 && sample.z < 0.45
    if (!facing(s)) return
    const first = recent.find(facing),
      dt = (now - first.time) / 1000
    if (dt < 0.062) return
    const dx = s.x - first.x,
      dy = s.y - first.y,
      dz = s.z - first.z
    // Count the accelerating drive across the body. An outward reach to
    // set the racket, or a return from overhead, is preparation.
    const across = dx * Math.sign(first.x) < -0.235 && Math.abs(first.x) > 0.37
    const vertical =
      Math.abs(dy) > 0.345 &&
      Math.abs(dx) < Math.abs(dy) * 0.76 &&
      Math.abs(first.x) > 0.47 &&
      first.y > -0.12 &&
      dz < 0.48
    if ((!across && !vertical) || first.y < -0.31 || Math.hypot(dx, dy) < 0.31) return
    if (Math.abs(first.x) < 0.61 && first.y > 1.14) return
    if (now - this.lastSwing < 1800 && (first.y < 0.32 || s.y > 1.1) && dy > 0.22 && dz > -0.25) return
    const forward = clamp(-dz, 0, Math.hypot(dx, dy) * 1.3)
    let speed = Math.hypot(dx, dy * 0.88, forward * 0.43) / dt
    let lateral = dx,
      lift = -dy
    if (s.tip && first.tip && s.tip.kind === first.tip.kind) {
      const tx = s.tip.x - first.tip.x,
        ty = s.tip.y - first.tip.y
      const tipSpeed = Math.hypot(tx, ty) / dt
      // Limit the influence of a missed rim or a spurious colour match.
      speed = 0.65 * speed + 0.35 * Math.min(tipSpeed, speed * 2.4)
      lift = -0.65 * dy - 0.35 * clamp(ty, -1.7, 1.7)
      lateral = 0.65 * dx + 0.35 * clamp(tx, -1.7, 1.7)
    }
    if (speed < 2.2 || speed * dt < 0.32 || speed > 23) return
    const side = Math.abs(first.x) > 0.31 ? Math.sign(first.x) : -Math.sign(lateral) || hand
    this.lastSwing = now
    this.history = []
    const power = clamp(0.24 + speed / 10, 0.33, 1)
    const slope = lift / Math.max(0.24, Math.abs(lateral), forward * 0.52)
    const type = slope > 1.42 ? 'lob' : slope > 0.35 ? 'topspin' : slope < -0.42 ? 'slice' : 'flat'
    return {
      type,
      depth: clamp((power - 0.3) * 1.32 + (type === 'lob' ? 0.2 : 0), 0, 1),
      stroke: side * hand,
      aim: clamp(lateral * 1.25, -1, 1),
      power,
    }
  }
}
