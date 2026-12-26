import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectPose, SteadyPose } from '../src/calibration.js'

function pose(offset = 0) {
  const p = Array.from({ length: 33 }, () => ({ x: 0.5 + offset, y: 0.5, visibility: 1 }))
  Object.assign(p[11], { x: 0.58 + offset, y: 0.3 })
  Object.assign(p[12], { x: 0.42 + offset, y: 0.3 })
  p[23].y = p[24].y = 0.72
  return p
}
const check = (p, hand = 'right', ready = false) => inspectPose(p, hand, 384, 216, ready)
const valid = check(pose())

test('reports the hidden body part and respects the selected racket hand', () => {
  assert.equal(check(undefined).issue, 'missing')
  assert.equal(check([]).issue, 'missing')
  const p = pose()
  p[0].visibility = 0
  assert.ok(!check(p).issue, 'a momentary loss of the nose should not block calibration')
  p[16].visibility = 0.1
  assert.equal(check(p).issue, 'wrist')
  assert.deepEqual(check(p).checks, { shoulders: true, hips: true, wrist: false })
  assert.ok(!check(p, 'left').issue)
  p[23].visibility = 0
  assert.equal(check(p).issue, 'hips')
  p[23].y = 1.1
  assert.equal(check(p).issue, 'close')
  p[12].visibility = 0
  assert.equal(check(p).issue, 'shoulders')
})
test('guides the player in mirrored coordinates, then allows lateral play', () => {
  assert.equal(check(pose(0.25)).issue, 'right')
  assert.equal(check(pose(-0.25)).issue, 'left')
  assert.ok(!check(pose(-0.25), 'right', true).issue)
  const p = pose()
  p[12].x = 0.57
  assert.equal(check(p).issue, 'turn')
  p[23].y = p[24].y = 0.35
  assert.equal(check(p).issue, 'far')
})
test('a short occlusion pauses calibration and recovery completes the hold', () => {
  const hold = new SteadyPose()
  for (const t of [0, 200, 400, 600]) assert.equal(hold.observe(valid, t), undefined)
  hold.observe({ issue: 'wrist' }, 700)
  assert.equal(hold.progress, 0.6)
  hold.observe(valid, 825)
  hold.observe(valid, 1030)
  const result = hold.observe(valid, 1200)
  assert.equal(hold.progress, 1)
  assert.equal(result.center, 192)
  assert.ok(Math.abs(result.scale - valid.width) < 0.001)
})
test('a large step or a long loss resets the baseline', () => {
  const hold = new SteadyPose()
  for (const t of [0, 240, 480]) hold.observe(valid, t)
  hold.observe(check(pose(0.15)), 600)
  assert.equal(hold.progress, 0)
  hold.observe(check(pose(0.15)), 850)
  hold.observe({ issue: 'missing' }, 1600)
  assert.equal(hold.progress, 0)
  assert.equal(hold.observe(valid, 2050), undefined)
  assert.equal(hold.progress, 0)
})
test('a slow camera needs several stable observations and can still finish', () => {
  const hold = new SteadyPose()
  for (const t of [0, 750, 1500]) assert.equal(hold.observe(valid, t), undefined)
  assert.equal(hold.observe(valid, 2250).center, 192)
})
