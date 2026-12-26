import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, Flight, shotFlight, shots, homeZ, bounds } from '../src/tennis.js'
import { Motion, bodyControls, handTarget } from '../src/motion.js'

const base = {
  mode: 0,
  round: 0,
  level: 2,
  movement: 'manual',
  input: 'camera',
  hand: 'right',
  duration: 60,
  drill: 0,
}
const start = { x: -1, y: 1.04, z: 11.48 }
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.0001, a + ' != ' + b)

test('motion distinguishes vertical swing paths and power', () => {
  function stroke(x, y) {
    const motion = new Motion()
    motion.observe({ x: 0.9, y: 0.8, z: 0 }, 1, 50)
    return motion.observe({ x: 0.9 + x, y: 0.8 + y, z: 0 }, 1, 165)
  }
  assert.equal(stroke(-0.55, 0).type, 'flat')
  assert.equal(stroke(-0.55, -0.33).type, 'topspin')
  assert.equal(stroke(-0.55, 0.33).type, 'slice')
  assert.equal(stroke(-0.13, -0.65).type, 'lob')
  assert.ok(stroke(-0.89, 0).power > stroke(-0.46, 0).power)
  assert.ok(stroke(-0.89, 0).depth > stroke(-0.46, 0).depth)
})
test('camera steps, depth, dead zone and hand target are independent', () => {
  const move = (x, h, small = false) => bodyControls(x, h, 160, 50, 60, small)
  assert.deepEqual(move(162, 62), { position: 0, depth: homeZ })
  assert.ok(move(132, 70).position < 0 && move(132, 70).depth < homeZ)
  assert.ok(move(181, 54).position > 0 && move(181, 54).depth > homeZ)
  assert.ok(move(179, 67, true).depth < move(179, 67).depth)
  assert.deepEqual(handTarget({ x: -0.78, y: 1 }), { aim: -1, depth: 0 })
  assert.deepEqual(handTarget({ x: 0.85, y: -0.26 }), { aim: 1, depth: 1 })
  assert.equal(handTarget({ x: 0.4, y: 1.4 }), null)
})
test('shot paths separate height, pace and bounce while preserving intended target', () => {
  const fs = Object.keys(shots).map((type) => shotFlight(start, { type, aim: 0.55, depth: 0.74 }))
  const [flat, top, slice, lob] = fs
  for (const f of fs) {
    close(f.at(f.duration).x, 0.55 * 3.96)
    close(f.at(f.duration).z, -(3.2 + 0.74 * 8.45))
    close(f.at(f.netTime).z, 0)
    assert.ok(!f.net && !f.out)
  }
  assert.ok(top.kick > flat.kick && flat.kick > slice.kick)
  assert.ok(lob.at(lob.netTime).y > top.at(top.netTime).y)
  assert.ok(top.at(top.netTime).y > flat.at(flat.netTime).y)
  assert.ok(lob.duration > slice.duration && slice.duration > flat.duration)
  assert.ok(shotFlight(start, { power: 0.5 }).duration > shotFlight(start, { power: 1 }).duration)
})
test('preview agrees with good contact and targets stay fixed when the player moves', () => {
  const m = new Match(base)
  m.setTarget({ aim: -0.67, depth: 0.73, type: 'topspin' })
  const initial = m.preview()
  for (let i = 0; i < 18; i++) m.step(1 / 60, { direction: 1, forward: 1 })
  assert.ok(m.player.x > 1 && m.player.z < homeZ - 1)
  close(m.preview().x, initial.x)
  close(m.preview().z, initial.z)
  m.feed(true)
  m.player.x = m.flight.endX - 0.9
  m.flight.age = m.flight.end - 0.11
  const shot = m.preview()
  m.swing()
  m.connect()
  assert.equal(m.flight.incoming, false)
  close(m.flight.duration, shot.duration)
  close(m.flight.x, shot.x)
  close(m.flight.z, shot.z)
  assert.ok(m.flight.from.z < 11)
})
test('manual net play supports volleys but guards a serve before its bounce', () => {
  const m = new Match(base)
  m.state = 'rally'
  m.player.z = 4.4
  m.flight = new Flight({ x: 0, y: 1, z: -11 }, 0.6, 8, 1.05)
  m.step(0.01)
  assert.ok(m.inReach && m.flight.end < m.flight.duration)
  m.flight.serve = true
  assert.ok(!m.inReach)
  m.flight.serve = false
  m.flight.age = m.flight.end - 0.03
  m.swing()
  assert.equal(m.flight.incoming, true)
  for (let i = 0; i < 4; i++) m.step(0.01)
  assert.equal(m.stats.volleys, 1)
  assert.equal(m.flight.incoming, false)
})
test('court boundaries and shot errors are enforced', () => {
  const m = new Match(base)
  for (let i = 0; i < 110; i++) m.step(0.02, { direction: -1, forward: -1 })
  close(m.player.x, -bounds.width)
  close(m.player.z, bounds.back)
  m.state = 'rally'
  m.flight = shotFlight(start, { type: 'topspin', aim: 1, depth: 1, error: 0.65 })
  assert.ok(m.flight.out)
  m.flight.age = m.flight.duration - 0.005
  m.step(0.01)
  assert.deepEqual(m.score, [0, 1])
  m.state = 'rally'
  m.flight = shotFlight({ x: 0, z: 10, y: 0.4 }, { type: 'flat', depth: 0.4, power: 1, error: 0.7 })
  assert.ok(m.flight.net)
  m.flight.age = m.flight.netTime - 0.005
  m.step(0.01)
  assert.equal(m.message, 'Net')
  assert.deepEqual(m.score, [0, 2])
})
test('sideline geometry has finite vertices and normals', async () => {
  const { sideline } = await import('../src/sideline.js')
  const { Scene } = await import('three')
  const scene = new Scene()
  sideline(scene)
  const { position, normal } = scene.children[0].geometry.attributes
  assert.ok(position.array.every(Number.isFinite))
  assert.ok(normal.array.every(Number.isFinite))
})
