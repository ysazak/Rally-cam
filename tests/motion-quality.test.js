import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { Motion } from '../src/motion.js'
import { Player } from '../src/player.js'
import { Match, homeZ } from '../src/tennis.js'

const options = {
  mode: 0,
  round: 0,
  level: 2,
  movement: 'auto',
  input: 'keyboard',
  hand: 'right',
  duration: 60,
  drill: 0,
}

test('a takeback, a turned shoulder and recovery do not score as drives', () => {
  for (const hand of [1, -1]) {
    const motion = new Motion()
    const observe = (x, y, time, span = 1) => motion.observe({ x: x * hand, y, z: -0.55, span }, hand, time)
    observe(0.39, 1.3, 1)
    assert.equal(observe(1.15, 0.88, 130), undefined)
    assert.equal(observe(-1.32, 0.48, 210, -0.72), undefined)
    observe(1.1, 0.69, 480)
    assert.equal(observe(0.43, 0.36, 580).stroke, 1)
    assert.equal(observe(-0.7, -0.46, 800), undefined)
    observe(-0.66, 0.08, 1280)
    assert.equal(observe(-0.05, 0.87, 1450), undefined)
    observe(-0.95, 0.76, 2280)
    assert.equal(observe(-0.26, 0.68, 2390).stroke, -1)
  }
})
test('real racket geometry aligns at contact for both hands and sides', () => {
  const scene = new Scene()
  const player = new Player(scene, false)
  for (const hand of [1, -1]) {
    for (const side of [1, -1]) {
      for (const height of [0.74, 1.08, 1.37]) {
        const state = {
          x: 2,
          z: homeZ,
          stroke: 0,
          contactHeight: height,
          contactX: 1.035 * side,
          contactZ: -0.59,
          velocity: 0,
          vz: 0,
          side,
          shot: 'topspin',
        }
        player.reset()
        player.update(state, 4, 1 / 60, hand, null, 2 + state.contactX)
        const target = new Vector3(2 + state.contactX, height, state.z + state.contactZ)
        const center = player.bat.localToWorld(new Vector3(0, 0.432, 0))
        const miss = center.distanceTo(target)
        assert.ok(
          miss < 0.06,
          'contact error ' + miss + 'm at ' + height + 'm for hand ' + hand + ' side ' + side,
        )
      }
    }
  }
})
test('late contact preserves the incoming position and first bounce', () => {
  const m = new Match(
    { ...options },
    () => {},
    () => 0.05,
  )
  m.feed(true)
  m.player.x = m.flight.endX - 0.9
  m.flight.age = m.flight.end + 0.018
  const from = m.flight.at(m.flight.age)
  m.swing({ type: 'slice', aim: -0.5, depth: 0.48 })
  assert.equal(m.stats.hits, 1)
  assert.deepEqual(m.flight.from, from)
  assert.deepEqual(m.ball, from)
  assert.equal(m.stats.volleys, 0)
})
test('60 Hz rally keeps both skeletons finite and avoids one-frame racket reversals', () => {
  let seed = 13
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const m = new Match({ ...options, level: 3 }, () => {}, random)
  const scene = new Scene()
  const bodies = [new Player(scene, false), new Player(scene, true)]
  const last = []
  for (let frame = 0; frame < 2500 && m.state !== 'over'; frame++) {
    if (m.state === 'rally' && m.flight.incoming && m.toContact < 0.18 && !m.queued)
      m.swing({
        aim: random() * 1.9 - 0.95,
        power: 0.76,
        depth: 0.5 + random() * 0.5,
        type: ['flat', 'slice', 'topspin', 'lob'][Math.floor(random() * 4)],
      })
    for (let j = 0; j < 2; j++) m.step(1 / 120)
    for (const [i, p] of bodies.entries()) {
      const state = i ? m.cpu : m.player
      p.update(state, m.elapsed, 1 / 60, 1, null, m.ball.x)
      const tip = p.bat.localToWorld(new Vector3(0, 0.432, 0))
      if (frame > 0) assert.ok(tip.distanceTo(last[i]) < 0.43, 'racket discontinuity at ' + frame)
      for (const leg of p.legs) assert.ok(leg.knee.position.toArray().every(Number.isFinite))
      last[i] = tip
    }
  }
  assert.ok(m.stats.hits > 6)
})
