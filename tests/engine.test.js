import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, Flight, tennisScore } from '../src/tennis.js'
import { Motion, locateRacket } from '../src/motion.js'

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
function play(extra, choose = () => true, random = () => 0.03) {
  const events = []
  const m = new Match({ ...options, ...extra }, (...info) => events.push(info), random)
  for (let i = 0; i < 60 * 600 && m.state !== 'over'; i++) {
    if (m.cue === 'Swing!' && m.toContact < 0.11 && choose(m)) m.swing()
    m.step(1 / 60)
  }
  assert.equal(m.state, 'over')
  assert.equal(events.filter((x) => x[0] === 'end').length, 1)
  return m
}
test('traditional scoring and deuce until two points ahead', () => {
  assert.deepEqual(tennisScore([1, 2]), ['15', '30'])
  assert.deepEqual(tennisScore([4, 3]), ['AD', '40'])
  assert.deepEqual(tennisScore([7, 7]), ['40', '40'])
  assert.deepEqual(tennisScore([7, 9]), ['—', 'Game'])
  assert.deepEqual(tennisScore([4, 0]), ['Game', '—'])
})
test('ball clears the net, bounces once and arrives at the reach point', () => {
  for (const z of [1, -1]) {
    const f = new Flight({ x: 0.5, y: 1.04, z: -11.48 * z }, 2.4, 8.5 * z, 1.05)
    assert.ok(f.at((1.05 * 11.48) / 19.98).y > 1)
    assert.ok(Math.abs(f.at(f.duration).y - 0.09) < 0.001)
    assert.ok(Math.abs(f.at(f.end).x - 2.4) < 0.001)
    assert.ok(Math.abs(f.at(f.end).z - 11.48 * z) < 0.001)
    assert.ok(f.at(f.end).y > 0.3)
  }
})
test('quick match records both wins and misses', () => {
  const win = play({})
  assert.deepEqual(win.score, [4, 0])
  assert.equal(win.won, true)
  const loss = play({}, () => false)
  assert.deepEqual(loss.score, [0, 4])
  assert.equal(loss.stats.opportunities, 4)
  assert.equal(loss.won, false)
})
test('AI speed, reaction time and accuracy scale across all levels', () => {
  const profiles = Array.from({ length: 5 }, (_, level) => new Match({ ...options, level }).ai)
  profiles.slice(1).forEach((p, i) => {
    assert.ok(
      p.error < profiles[i].error &&
        p.delay < profiles[i].delay &&
        p.pace < profiles[i].pace &&
        p.speed > profiles[i].speed,
    )
  })
})
test('three knockout rounds increase and cap opponent difficulty', () => {
  assert.deepEqual(
    [0, 1, 2].map((round) => play({ mode: 1, round, level: 2 }).level),
    [2, 3, 4],
  )
  assert.equal(play({ mode: 1, round: 2, level: 4 }).level, 4)
})
test('manual positioning prevents out-of-reach returns', () => {
  const match = play(
    { mode: 0, movement: 'manual', level: 4 },
    () => true,
    () => 0.93,
  )
  assert.equal(match.stats.hits, 0)
})
test('both hands get twelve correct training feeds', () => {
  for (const hand of ['right', 'left']) {
    const m = play({ mode: 2, hand })
    assert.equal(m.stats.correct, 12)
    assert.equal(m.stats.forehand, 6)
    assert.equal(m.stats.backhand, 6)
    assert.equal(m.stats.perfect, 12)
    assert.equal(play({ mode: 2, hand, drill: 2 }).stats.backhand, 12)
    assert.equal(play({ mode: 2, hand, drill: 1 }).stats.forehand, 12)
  }
})
test('timed fitness counts returns and stops on the selected time', () => {
  const m = play({ mode: 3, duration: 60 })
  assert.ok(m.stats.hits > 10)
  assert.equal(m.timeLeft, 0)
  assert.ok(Math.abs(m.stats.time - 60) < 0.02)
})
test('motion distinguishes forehand, backhand, hand choice, and jitter', () => {
  const sample = (x, y = 0) => ({ x, y, z: 0 })
  for (const hand of [-1, 1]) {
    const motion = new Motion()
    motion.observe(sample(hand), hand, 0)
    assert.equal(motion.observe(sample(0.99 * hand), hand, 75), undefined)
    assert.equal(motion.observe(sample(0.33 * hand), hand, 145).stroke, 1)
    assert.equal(motion.observe(sample(-0.5 * hand), hand, 230), undefined)
    motion.observe(sample(-hand), hand, 820)
    const back = motion.observe(sample(-0.2 * hand), hand, 950)
    assert.equal(back.stroke, -1)
    assert.equal(Math.sign(back.aim), hand)
  }
})
test('racket tracking recognizes an oval rim, pink tip and empty frames', () => {
  const w = 260,
    h = 140
  const img = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }
  const mark = (x, y, r, g, b) => img.data.set([r, g, b, 255], 4 * (Math.round(x) + Math.round(y) * w))
  const find = () => locateRacket(img, { x: 82, y: 65 }, { x: 52, y: 65 }, 60)
  assert.equal(find(), null)
  for (let i = 0; i < 1000; i++) {
    const a = (2 * Math.PI * i) / 1000
    mark(142 + 60 * 0.443 * Math.cos(a), 65 + 60 * 0.31 * Math.sin(a), 245, 245, 245)
  }
  assert.equal(find()?.kind, 'Rim')
  for (let x = 166; x < 172; x++) for (let y = 62; y < 67; y++) mark(x, y, 245, 20, 180)
  assert.equal(find()?.kind, 'Tape')
})
