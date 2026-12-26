// Fast UI integration suite. Isolate the renderer and inject a pose sequence
// for repeatable gesture tests, alongside the full browser and model checks.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-gpu'],
})
const page = await browser.newPage({ viewport: { width: 1180, height: 760 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
const click = (selector) => page.locator(selector).click({ timeout: 6000 })
const act = (a) => click('[data-action=' + a + ']')
const waitFor = (s) => page.waitForSelector(s, { timeout: 10000 })
await page.route('**/src/court.js*', (r) =>
  r.fulfill({
    contentType: 'text/javascript',
    body: `
  export class Court{
    reset(){}resize(){}
    render(m){
      if(window.auto&&m.cue==='Swing!'&&m.toContact<.18)document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',bubbles:true}))
      window.testMatch=m
    }
  }`,
  }),
)
await page.route('**/deps/@mediapipe_tasks-vision.js*', (r) =>
  r.fulfill({
    contentType: 'text/javascript',
    body: `
  export const FilesetResolver={forVisionTasks:()=>true}
  export const PoseLandmarker={createFromOptions:()=>({detectForVideo:()=>{
    const pose=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:1}))
    Object.assign(pose[0],{y:.17})
    Object.assign(pose[11],{x:.58,y:.36})
    Object.assign(pose[12],{x:.42,y:.36})
    Object.assign(pose[23],{x:.56,y:.78})
    Object.assign(pose[24],{x:.44,y:.78})
    Object.assign(pose[15],{x:.68,y:window.raise?.09:.52})
    Object.assign(pose[16],{x:window.swing?.49:.27,y:.5})
    if(window.coverWrist) pose[16].visibility=.1
    if(window.approach){
      for(const k of pose) k.x-=.081
      pose[23].y=pose[24].y=.85
    }
    return {landmarks:window.lost?[]:[pose]}
  }})}`,
  }),
)
await page.addInitScript(() => {
  Math.random = () => 0.01
  navigator.mediaDevices.getUserMedia = async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 360
    canvas.height = 240
    const draw = () => canvas.getContext('2d').fillRect(0, 0, 360, 240)
    draw()
    setInterval(draw, 40)
    return (window.inputStream = canvas.captureStream(24))
  }
})
try {
  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' })
  await act('settings')
  await click('[data-key=hand][data-value=left]')
  await click('[data-key=movement][data-value=manual]')
  await click('.close')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage['rallycam-settings']).movement), 'manual')
  await act('settings')
  await click('[data-key=hand][data-value=right]')
  await click('[data-key=movement][data-value=auto]')
  await click('.close')
  await act('start')
  await click('[data-key=hand][data-value=left]')
  await act('calibration-help')
  assert.match(await page.innerText('#calibrationHelp'), /left wrist/i)
  assert.match(await page.innerText('#calibrationHelp'), /right hand above/i)
  await page.keyboard.press('Escape')
  await click('[data-key=hand][data-value=right]')
  await page.evaluate(() => (window.coverWrist = true))
  await act('enable')
  await waitFor('[data-check=hips].seen')
  assert.equal(await page.isEnabled('[data-action=confirm]'), false)
  assert.match(await page.innerText('#cue'), /right wrist/i)
  await page.evaluate(() => {
    window.firstStream = window.inputStream
    window.inputStream.getVideoTracks()[0].dispatchEvent(new Event('ended'))
  })
  await waitFor('[data-action=retry]')
  assert.match(await page.innerText('#cue'), /disconnected/i)
  await act('retry')
  await waitFor('[data-check=hips].seen')
  assert.equal(await page.evaluate(() => window.firstStream.active), false)
  await act('calibration-help')
  await page.evaluate(() => {
    window.coverWrist = false
    window.raise = true
  })
  await waitFor('[data-action=confirm]:enabled')
  await page.waitForTimeout(1450)
  assert.ok(await page.isVisible('#calibrationHelp'))
  assert.ok(await page.isHidden('#game'))
  await page.evaluate(() => (window.raise = false))
  await click('#calibrationHelp .primary')
  assert.equal(await page.locator('.checks .seen').count(), 3)
  assert.equal(await page.getAttribute('.cal-meter', 'aria-valuenow'), '100')
  console.log('Passed hand-specific help, missing wrist, restart and calibration while reading help')
  await page.waitForTimeout(250)
  await page.evaluate(() => (window.swing = true))
  await page.waitForFunction(() => document.querySelector('#trialResult').textContent.includes('power'))
  await page.evaluate(() => {
    window.swing = false
    window.raise = true
  })
  await waitFor('#game:not([hidden])')
  await page.evaluate(() => (window.raise = false))
  await act('footwork')
  await page.evaluate(() => (window.approach = true))
  await page.waitForFunction(
    () => testMatch.player.x > 1 && testMatch.player.z < 10 && testMatch.target.aim < -0.6,
    {},
    { timeout: 3000 },
  )
  await page.evaluate(() => (window.approach = false))
  await act('footwork')
  await waitFor('#alert.swing')
  await page.evaluate(() => (window.swing = true))
  await waitFor('#shot:visible')
  assert.match(await page.innerText('#shot'), /Forehand/)
  assert.ok(await page.evaluate(() => testMatch.flight.x < -3.7))
  await act('pause')
  await act('resume')
  await waitFor('#feed #tracker')
  await page.evaluate(() => (window.lost = true))
  await waitFor('#lost')
  await act('switch')
  await act('pause')
  await act('home')
  console.log('Passed simulated hands-free start, forehand detection and lost tracking')
  // Advance simulated frames with monotonic timestamps after testing camera time.
  await page.evaluate(() => {
    let now = performance.now()
    const real = requestAnimationFrame
    window.requestAnimationFrame = (cb) =>
      cb.name === 'loop' ? setTimeout(() => cb((now += 100)), 2) : real(cb)
    window.auto = true
  })
  for (let mode = 0; mode < 4; mode++) {
    await click('.mode[data-value="' + mode + '"]')
    await act('start')
    await act('keyboard')
    if (mode === 1) {
      for (let i = 0; i < 2; i++) {
        await waitFor('[data-action=advance]')
        await act('advance')
      }
    }
    await waitFor('[data-action=again]')
    console.log(await page.innerText('#modal'))
    assert.match(
      await page.innerText('#heading'),
      [/You win/i, /Champion/i, /Training complete/i, /Workout complete/i][mode],
    )
    await act('home')
  }
  assert.deepEqual(errors, [])
} catch (e) {
  console.log(await page.innerText('body'))
  throw e
} finally {
  await browser.close()
}
