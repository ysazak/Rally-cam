export const levels = ['Beginner', 'Easy', 'Intermediate', 'Advanced', 'Professional']
export const rounds = ['Quarterfinal', 'Semifinal', 'Final']
export const modes = ['Quick Match', 'Tournament', 'Stroke Training', 'Fitness']
export const drills = ['Mixed strokes', 'Forehand', 'Backhand']
export const durations = [60, 120, 300, 600]
export const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi)
export const clock = (s) => Math.floor(s / 60) + ':' + String(Math.ceil(s) % 60).padStart(2, '0')
const move = (from, to, amount) => from + clamp(to - from, -amount, amount)
const profiles = [
  { speed: 3.3, delay: 0.5, error: 0.43, pace: 1.55, width: 2.1 },
  { speed: 4.2, delay: 0.4, error: 0.32, pace: 1.41, width: 2.5 },
  { speed: 4.9, delay: 0.31, error: 0.22, pace: 1.29, width: 3 },
  { speed: 5.7, delay: 0.24, error: 0.13, pace: 1.15, width: 3.45 },
  { speed: 6.4, delay: 0.16, error: 0.07, pace: 1.04, width: 3.87 },
]
export function tennisScore([a, b]) {
  if (Math.max(a, b) >= 4 && Math.abs(a - b) >= 2) return a > b ? ['Game', '—'] : ['—', 'Game']
  if (Math.min(a, b) >= 3) return a === b ? ['40', '40'] : a > b ? ['AD', '40'] : ['40', 'AD']
  return [a, b].map((n) => ['0', '15', '30', '40'][n])
}

// Nominal straight-line shot speeds in metres per second. The vertical
// acceleration includes the extra lift or dip from spin. The bounce loses
// vertical speed (restitution) and forward speed (skid) independently.
export const shots = {
  flat: { label: 'Flat', speed: 26.5, gravity: 9.81, restitution: 0.69, skid: 0.77, clearance: 0.21 },
  topspin: { label: 'Topspin', speed: 22.8, gravity: 13.9, restitution: 0.79, skid: 0.81, clearance: 0.52 },
  slice: { label: 'Slice', speed: 20.8, gravity: 8.4, restitution: 0.49, skid: 0.74, clearance: 0.22 },
  lob: { label: 'Lob', speed: 12.4, gravity: 10.1, restitution: 0.69, skid: 0.62, clearance: 2.9 },
}
export const baseline = 11.885
export const homeZ = 12.12
export const bounds = { width: 5.25, front: 1.75, back: 14.25 }
export const targetWidth = 3.96
export const shortDepth = 3.2,
  longDepth = 11.65
const drag = 0.105,
  radius = 0.09
const timeFraction = (portion) =>
  (1 + drag - Math.sqrt(Math.max(0, (1 + drag) ** 2 - 4 * drag * portion))) / (2 * drag)
const netHeight = (x) => 0.915 + 0.16 * (x / 6.4) ** 2 + radius
export class Flight {
  // Feeds specify where the ball crosses the baseline. For a player shot
  // the coordinates are the actual intended first bounce, in court metres.
  constructor(from, toX, toZ, duration, serve = false, type = 'flat', landing = false) {
    this.from = { ...from }
    this.duration = duration
    this.age = 0
    this.serve = serve
    this.incoming = toZ > 0
    this.type = type
    this.z = toZ
    const contactZ = (this.incoming ? 1 : -1) * 11.48
    const ratio = (toZ - from.z) / (contactZ - from.z)
    this.x = landing ? toX : from.x + (toX - from.x) * ratio
    const spin = shots[type]
    this.gravity = spin.gravity
    this.afterRate = ((1 - drag) * spin.skid) / duration
    this.kick = clamp(
      spin.restitution * ((from.y - radius) / duration + (spin.gravity * duration) / 2),
      2.6,
      6.65,
    )
    this.second = duration + (2 * this.kick) / 9.81
    this.netTime = this.timeAtZ(0)
    const crossing = this.at(this.netTime)
    this.net = crossing.y <= netHeight(crossing.x)
    this.out = Math.abs(this.x) > 4.115 || Math.abs(this.z) > baseline
    this.end = this.timeAtZ(contactZ)
    this.endX = this.at(this.end).x
    this.bounced = false
  }
  timeAtZ(z) {
    const ratio = (z - this.from.z) / (this.z - this.from.z)
    return ratio <= 1 ? this.duration * timeFraction(ratio) : this.duration + (ratio - 1) / this.afterRate
  }
  at(time) {
    const { x, y, z } = this.from
    const q = Math.min(1, time / this.duration),
      after = Math.max(0, time - this.duration)
    const part = q + drag * q * (1 - q) + this.afterRate * after
    const height =
      after > 0
        ? after * (this.kick - 4.905 * after)
        : (1 - q) * (y - radius + 0.5 * this.gravity * this.duration ** 2 * q)
    return { x: x + (this.x - x) * part, y: radius + Math.max(0, height), z: z + (this.z - z) * part }
  }
  intercept(z) {
    // A continuous intercept keeps the aim guide stable across half volleys.
    const at = this.timeAtZ(z)
    this.end = at
    this.endX = this.at(at).x
  }
}
function minimumTime(from, x, z, gravity, extra) {
  const fraction = from.z / (from.z - z)
  const q = timeFraction(fraction)
  const minHeight = netHeight(from.x + (x - from.x) * fraction) + extra
  const lift = minHeight - radius - (from.y - radius) * (1 - q)
  return Math.sqrt(Math.max(0, (2 * lift) / (gravity * q * (1 - q))))
}
export function shotFlight(
  from,
  { aim = 0, depth = 0.68, power = 0.76, type = 'flat', error = 0, side = 1 } = {},
) {
  const s = shots[type]
  const x = targetWidth * clamp(aim, -1, 1) + error * side * 0.68
  const z = -(shortDepth + clamp(depth, 0, 1) * (longDepth - shortDepth) + error * 0.84)
  const speed = s.speed * (0.6 + 0.47 * power)
  const rawTime = Math.hypot(x - from.x, z - from.z) / speed
  // Shallow targets need more elevation. Mistimed flat shots have less
  // margin at the tape and stretched returns may go wide or long.
  const clearance = s.clearance + (1 - power) * 0.23 - Math.abs(error) * 0.55
  const duration = Math.max(rawTime, minimumTime(from, x, z, s.gravity, clearance), 0.42)
  const f = new Flight(from, x, z, duration, false, type, true)
  const distance = Math.min(12.55, Math.abs(z) + Math.min(3.35, Math.abs(z) * 0.67))
  f.intercept(-distance)
  return f
}
function athlete(x, z) {
  return { x, z, velocity: 0, vz: 0, side: 1, stroke: 10, serve: false }
}
function run(p, x, z, speed, dt) {
  const dx = x - p.x,
    dz = z - p.z
  const distance = Math.hypot(dx, dz)
  const rate = Math.min(1 / dt, speed / Math.max(distance, 0.001))
  const acceleration = dt * 34
  p.velocity = move(p.velocity, dx * rate, acceleration)
  p.vz = move(p.vz, dz * rate, acceleration)
  const sx = p.velocity * dt,
    sz = p.vz * dt
  // Come to rest at an absolute target without carrying phantom velocity.
  if (dx && sx * dx > 0 && Math.abs(sx) > Math.abs(dx)) {
    p.x = x
    p.velocity = 0
  } else p.x += sx
  if (dz && sz * dz > 0 && Math.abs(sz) > Math.abs(dz)) {
    p.z = z
    p.vz = 0
  } else p.z += sz
}
export class Match {
  constructor(config, event = () => {}, random = Math.random) {
    this.config = config
    this.emit = event
    this.random = random
    this.training = config.mode === 2
    this.fitness = config.mode === 3
    this.practice = this.training || this.fitness
    this.level = this.practice ? 1 : Math.min(config.level + config.round, 4)
    this.ai = profiles[this.level]
    this.player = athlete(0, homeZ)
    this.target = { aim: 0, depth: 0.68, type: 'flat', power: 0.76 }
    this.guide = config.guide !== 'off'
    this.queued = null
    this.cpu = athlete(-1, -12.15)
    this.score = [0, 0]
    this.stats = {
      time: 0,
      swings: 0,
      hits: 0,
      inPlay: 0,
      volleys: 0,
      opportunities: 0,
      best: 0,
      power: 0,
      correct: 0,
      forehand: 0,
      backhand: 0,
      perfect: 0,
      points: 0,
    }
    this.elapsed = 0
    this.state = 'ready'
    this.wait = config.input === 'camera' ? 4 : 2.5
    this.rally = 0
    this.hand = config.hand === 'right' ? 1 : -1
    this.nextStroke()
    this.cooldown = 0
    this.ball = { x: -1, y: 1.1, z: -11.8 }
  }
  setTarget({ aim, depth, type, power }) {
    if (Number.isFinite(aim)) this.target.aim = clamp(aim, -1, 1)
    if (Number.isFinite(depth)) this.target.depth = clamp(depth, 0, 1)
    if (Number.isFinite(power)) this.target.power = clamp(power, 0.23, 1)
    if (shots[type]) this.target.type = type
  }
  preview() {
    if (!this.guide || this.state === 'result' || this.state === 'over') return null
    if (this.state === 'rally' && !this.flight.incoming) return this.flight
    const from =
      this.state === 'rally'
        ? this.flight.at(this.flight.end)
        : { x: this.player.x + 0.82 * this.hand, y: 1.04, z: this.player.z - 0.64 }
    return shotFlight(from, this.queued || this.target)
  }
  nextStroke() {
    const drill = this.config.drill
    this.required = this.training
      ? drill === 0
        ? this.stats.opportunities % 2 === 0
          ? 1
          : -1
        : drill === 1
          ? 1
          : -1
      : 0
  }
  get timeLeft() {
    return Math.max(0, Math.ceil(this.config.duration - this.stats.time))
  }
  get toContact() {
    return this.flight ? this.flight.end - this.flight.age : Infinity
  }
  get inReach() {
    const f = this.flight
    return (
      Math.abs(f.endX - this.player.x) < 1.52 &&
      f.at(Math.max(f.end, f.age)).z <= this.player.z + 0.16 &&
      f.end < f.second &&
      (!f.serve || f.end >= f.duration) &&
      f.at(f.end).y < 2.32
    )
  }
  get window() {
    return (this.flight.serve ? 0.43 : 0.32) + (this.config.input === 'camera' ? 0.09 : 0)
  }
  get idealPosition() {
    const f = this.flight
    if (this.state !== 'rally' || !f.incoming) return null
    const z = clamp(this.player.z, f.serve ? f.z + 1.25 : bounds.front, bounds.back)
    const x = f.at(f.timeAtZ(z - 0.64)).x
    const side = this.required ? this.required * this.hand : Math.sign(x) || this.hand
    return { x: clamp(x - side * 1.035, -bounds.width, bounds.width), z }
  }
  get cue() {
    if (this.state === 'ready') {
      if (!this.practice && this.player.z < 6.6) return 'Move back  ↓'
      return this.wait > 1 ? 'Get ready' : 'Watch the ball'
    }
    if (this.state !== 'rally' || !this.flight.incoming) return ''
    const f = this.flight
    if (!this.inReach && this.config.movement === 'manual') {
      if ((f.serve && f.end < f.duration) || f.at(f.end).y >= 2.32) return 'Move back  ↓'
      if (f.end >= f.second) return 'Move forward  ↑'
      return f.endX > this.player.x ? 'Move right  →' : '←  Move left'
    }
    if (this.toContact < this.window) return this.queued ? '' : 'Swing!'
    if (this.training) return this.required === 1 ? 'Forehand' : 'Backhand'
    return this.toContact < 0.66 ? 'Get ready' : ''
  }
  feed(serve = false) {
    this.state = 'rally'
    this.cpu.holding = false
    const cpu = this.cpu
    const direction = this.stats.points % 2 === 0 ? 1 : -1
    let target
    if (this.training) target = this.required * this.hand * (1.55 + this.random() * 1.25)
    else if (this.fitness) target = direction * (1.6 + this.random() * 1.65)
    else
      target = serve
        ? direction * (1.15 + this.random() * (this.ai.width - 1))
        : (this.random() < 0.48 ? -Math.sign(this.player.x || 1) : this.random() > 0.5 ? 1 : -1) *
          this.ai.width *
          (0.38 + this.random() * 0.62)
    const service = serve && !this.practice
    const origin = serve
      ? { x: cpu.x - (service ? 0.34 : 0.88), y: service ? 2.52 : 1.14, z: cpu.z + (service ? 0.36 : 0.64) }
      : this.flight.at(this.flight.end)
    cpu.serve = service
    cpu.toss = 0
    cpu.side = serve ? 1 : Math.sign(cpu.x - origin.x) || 1
    cpu.stroke = 0
    cpu.prep = 0
    cpu.contactX = cpu.x - origin.x
    cpu.contactZ = cpu.z - origin.z
    cpu.shot = 'flat'
    cpu.contactHeight = origin.y
    const depth = service ? 5.95 : 7.5 + this.random() * 2.2
    const type = !serve && this.random() < 0.45 ? 'topspin' : 'flat'
    const nominal = this.ai.pace * (service ? 0.77 : 1) * ((depth - origin.z) / (service ? 17.43 : 20.2))
    const time = Math.max(nominal, minimumTime(origin, target, depth, shots[type].gravity, 0.22))
    this.flight = new Flight(origin, target, depth, time, service, type)
    this.flight.intercept(this.player.z - 0.64)
    this.ball = this.flight.at(0)
    this.queued = null
    this.emit('hit', false)
  }
  swing(input = {}) {
    if (this.state !== 'rally' || !this.flight.incoming || this.queued || this.cooldown > 0) return
    this.cooldown = 0.24
    this.stats.swings++
    this.setTarget(input)
    const side = input.stroke ? input.stroke * this.hand : Math.sign(this.flight.endX - this.player.x) || 1
    this.player.side = side
    this.player.shot = this.target.type
    this.player.contactX = this.flight.endX - this.player.x
    this.player.contactHeight = this.flight.at(this.flight.end).y
    if (this.toContact > this.window + 0.12) {
      this.player.stroke = -0.145
      this.player.prep = 0
      this.emit('feedback', 'Too early')
      return
    }
    this.queued = { ...this.target, side, contact: this.toContact }
    if (this.toContact <= 0 && this.inReach) this.connect()
  }
  connect() {
    if (!this.inReach) return
    const { power, side, contact, type } = this.queued
    const stats = this.stats
    // Take late hits where the ball really is, never rewind the inbound flight.
    const from = this.flight.at(Math.max(this.flight.age, this.flight.end))
    const volley = this.flight.end < this.flight.duration
    const stretch = Math.max(0, Math.abs(this.player.x - from.x) - 1.12)
    const timing = Math.abs(contact - 0.11)
    const perfect = timing < 0.145 && stretch < 0.23
    const forehand = side * this.hand === 1
    const correct = (forehand ? 1 : -1) === this.required
    stats.hits++
    stats.opportunities++
    stats[forehand ? 'forehand' : 'backhand']++
    stats.perfect += Number(perfect)
    stats.correct += Number(correct)
    stats.power += power
    stats.volleys += Number(volley)
    this.rally++
    stats.best = Math.max(stats.best, this.rally)
    const offset = Math.max(0, timing - 0.15) * 1.5 + stretch * 0.65
    const error = offset * (0.45 + 0.66 * power) * (contact > 0.11 ? 1 : -1)
    this.flight = shotFlight(from, { ...this.queued, error })
    this.queued = null
    this.player.stroke = 0
    this.player.prep = 0
    this.player.contactZ = from.z - this.player.z
    this.player.contactHeight = from.y
    this.player.contactX = from.x - this.player.x
    this.ball = from
    this.emit('hit', true)
    const next = this.flight.at(0.001)
    const kph = Math.round(Math.hypot(next.x - from.x, next.y - from.y, next.z - from.z) * 3600)
    this.emit('shot', {
      kph,
      forehand,
      power,
      type,
      volley,
      perfect,
      correct,
      timing: perfect ? 'Perfect' : stretch > 0.23 ? 'Stretched' : contact > 0.11 ? 'Early' : 'Late',
    })
    // A wide, well-timed shot forces a more difficult return.
    this.cpuMiss =
      this.random() <
      this.ai.error * (0.48 + 0.38 * power + (perfect ? 0.31 : 0) + Math.abs(this.flight.x) * 0.06)
  }
  point(won, reason = '') {
    this.stats.points++
    if (!won && this.flight.incoming) this.stats.opportunities++
    if (!this.practice) this.score[won ? 0 : 1]++
    this.state = 'result'
    this.wait = this.practice
      ? 1.12
      : Math.max(
          1.75,
          0.85 +
            Math.hypot((this.stats.points % 2 ? 1 : -1) * 1.25 - this.cpu.x, this.cpu.z + 12.15) /
              this.ai.speed,
        )
    this.pointAge = 0
    for (const athlete of [this.player, this.cpu]) {
      // An attempted return should complete its swing after a missed ball.
      if (athlete.prep > 0.4) athlete.stroke = athlete.committed ? 0 : -0.057
      athlete.prep = 0
    }
    this.queued = null
    const f = this.flight
    const after = f.at(f.age + 0.01)
    const stop = reason === 'Net'
    this.residual = {
      x: stop ? 0 : (after.x - this.ball.x) * 92,
      y: stop ? 0 : (after.y - this.ball.y) * 92,
      z: (after.z - this.ball.z) * (stop ? -16 : 92),
    }
    this.message =
      reason || (this.practice ? (won ? 'Returned' : 'Missed') : won ? 'Your point' : 'Opponent point')
    if (!this.practice && Math.min(...this.score) >= 3 && this.score[0] === this.score[1])
      this.message = 'Deuce'
    this.emit('point', won)
  }
  finish() {
    this.state = 'over'
    this.won = this.score[0] > this.score[1]
    this.emit('end')
  }
  prepare(athlete, f, sign) {
    if (athlete.stroke < 0.64 || this.toContact > 0.58) return
    const point = f.at(f.end)
    const side = Math.sign((point.x - athlete.x) * sign) || 1
    if (!athlete.prep || Math.abs(point.x - athlete.x) > 0.35)
      athlete.side = sign === 1 && this.queued ? this.queued.side : side
    athlete.contactX = (point.x - athlete.x) * sign
    athlete.contactZ = (point.z - athlete.z) * sign
    athlete.contactHeight = point.y
    athlete.shot = sign === 1 ? (this.queued || this.target).type : 'flat'
    athlete.serve = false
    athlete.prep = clamp(0.58 - this.toContact, 0, 0.58)
    athlete.committed = sign < 0 || !!this.queued
  }
  step(dt, controls = {}, realDt = dt) {
    if (this.state === 'over') return
    const stats = this.stats,
      p = this.player,
      c = this.cpu
    this.elapsed += dt
    if (this.state === 'result') {
      this.pointAge += dt
      const v = this.residual,
        b = this.ball
      v.y -= 9.81 * dt
      b.y += v.y * dt
      if (b.y < radius) {
        b.y = radius
        v.y = Math.abs(v.y) * 0.48
      }
      b.x += v.x * dt
      b.z += v.z * dt
    }
    this.cooldown -= dt
    p.stroke += dt
    c.stroke += dt
    if (this.state !== 'ready') stats.time += realDt
    if (this.fitness && stats.time >= this.config.duration) return this.finish()
    let px = 0,
      pz = homeZ,
      cx = -(stats.points % 2 === 0 ? 1 : -1) * 1.25,
      cz = -12.15
    const f = this.flight
    if (this.state === 'rally') {
      f.age += dt
      this.ball = f.at(f.age)
      const side = Math.sign(f.endX) || 1
      if (f.incoming) {
        px = f.endX - side * 1.035
        if (c.stroke < 0.18) {
          cx = c.x
          cz = c.z
        } else {
          cx = 0
          cz = -11.2
        }
      } else if (f.age > this.ai.delay) {
        cx = f.endX - side * 0.84
        cz = f.at(f.end).z - 0.64
      } else {
        cx = c.x
        cz = c.z
      }
    }
    if (this.state === 'rally' && p.stroke < 0.16 && !f.incoming) {
      px = p.x
      pz = p.z
    }
    if (this.config.movement === 'manual') {
      const { position, depth, direction = 0, forward = 0 } = controls
      px = position == null ? p.x + direction * 2 : position * bounds.width
      pz = depth == null ? p.z - forward * 2 : depth
    }
    run(p, clamp(px, -bounds.width, bounds.width), clamp(pz, bounds.front, bounds.back), 7.3, dt)
    p.x = clamp(p.x, -bounds.width, bounds.width)
    p.z = clamp(p.z, bounds.front, bounds.back)
    run(c, cx, cz, this.ai.speed, dt)
    if (this.state === 'ready' || this.state === 'result') {
      this.wait -= dt
      // Toss from the non-racket hand, then strike on the way down.
      const lastPoint =
        (this.training && stats.opportunities >= 12) ||
        (!this.practice && tennisScore(this.score).includes('Game'))
      c.holding = !lastPoint && (this.state === 'ready' || this.wait < 0.84)
      if (c.holding) {
        if (this.practice) {
          Object.assign(c, {
            side: 1,
            shot: 'flat',
            contactX: 0.88,
            contactZ: -0.64,
            contactHeight: 1.14,
            committed: true,
            prep: clamp(0.58 - this.wait, 0, 0.58),
          })
        }
        c.toss = this.practice ? 0 : clamp(1 - this.wait / 0.77, 0, 1)
        this.ball = {
          x: c.x + (this.practice ? 0.32 - 1.2 * clamp(1 - this.wait / 0.48, 0, 1) : 0.32 - 0.66 * c.toss),
          y: this.practice
            ? 1.14 + Math.max(0, 1 - ((this.wait - 0.24) / 0.24) ** 2) * 0.49
            : 1.04 + 1.48 * c.toss + 2.908 * c.toss * (1 - c.toss),
          z: c.z + (this.practice ? 0.64 : 0.42 - 0.06 * c.toss),
        }
      }
      if (this.wait <= 0) {
        if (lastPoint) return this.finish()
        this.rally = 0
        this.nextStroke()
        this.feed(true)
      }
      return
    }
    if (f.net && f.age >= f.netTime) return this.point(f.incoming, 'Net')
    if (f.age >= f.duration && !f.bounced) {
      f.bounced = true
      this.emit('bounce')
      if (f.out) return this.point(f.incoming, Math.abs(f.x) > 4.115 ? 'Wide' : 'Long')
      if (!f.incoming) stats.inPlay++
    }
    if (f.incoming) {
      f.intercept(p.z - 0.64)
      const illegalVolley = f.serve && f.end < f.duration
      this.prepare(p, f, 1)
      if (this.queued && this.toContact <= 0 && this.inReach) return this.connect()
      if (f.age >= f.second) return this.point(false, 'Double bounce')
      if (!illegalVolley && (this.ball.z > p.z + 0.16 || this.toContact < -0.09)) return this.point(false)
      if (illegalVolley && f.bounced) return this.point(false, 'Let the serve bounce')
    } else if (this.practice) {
      if (f.bounced) this.point(true)
    } else {
      this.prepare(c, f, -1)
      if (this.toContact > 0 && f.age < f.second) return
      const intercept = f.at(f.end)
      const distance = Math.hypot(c.x - intercept.x, c.z + 0.64 - intercept.z)
      if (this.cpuMiss || distance > 1.61 || f.age >= f.second || intercept.y > 2.36) this.point(true)
      else this.feed()
    }
  }
}
