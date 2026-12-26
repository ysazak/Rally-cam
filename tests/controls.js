import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--disable-gpu'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const shot = async (n) => page.screenshot({ path: 'scratch/' + n + '.jpg', quality: 94 })
// Keep the pre-serve phase open for the independent movement and aim tests.
await page.route('**/src/main.js*', async (r) => {
  const response = await r.fetch()
  let body = await response.text()
  body = body.replace(
    'match = new Match(config, gameEvent)',
    'match = new Match(config, gameEvent);window.match=match;window.court=stage; match.wait=150',
  )
  await r.fulfill({ response, body })
})
try {
  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' })
  await page.click('#start')
  await page.click('[data-action=keyboard]')
  await page.waitForSelector('#game canvas', { timeout: 50000 })
  await page.waitForFunction(() => window.match && match.elapsed > 0.25)
  await page.keyboard.down('KeyD')
  await page.keyboard.down('KeyW')
  await page.keyboard.down('ArrowLeft')
  await page.keyboard.down('ArrowDown')
  await page.keyboard.press('2')
  await page.waitForFunction(() => match.player.x > 1.5 && match.player.z < 10.5 && match.target.aim < -0.45)
  await page.keyboard.up('KeyD')
  await page.keyboard.up('KeyW')
  await page.keyboard.up('ArrowLeft')
  await page.keyboard.up('ArrowDown')
  await page.keyboard.down('Shift')
  await page.waitForFunction(() => match.target.power === 1 && match.target.type === 'topspin')
  const before = await page.evaluate(() => ({
    x: match.player.x,
    z: match.player.z,
    aim: match.target.aim,
    depth: match.target.depth,
    drawn: court.path.visible && court.path.instanceMatrix.array.every(Number.isFinite),
  }))
  console.log(before)
  assert.ok(before.drawn && before.depth < 0.68)
  await shot('aim')
  await page.keyboard.up('Shift')
  await page.keyboard.press('g')
  await page.waitForFunction(() => !court.path.visible)
  await page.keyboard.press('g')
  await page.click('[data-value=lob]')
  await page.waitForFunction(() => court.path.visible && match.target.type === 'lob')
  await shot('lob')
  await page.mouse.move(715, 260)
  await page.waitForFunction(() => match.target.aim > 0)
  await page.keyboard.press('m')
  await page.waitForFunction(() => match.config.movement === 'auto' && Math.abs(match.player.x) < 0.1)
  await page.keyboard.press('3')
  // Send input from inside the animation loop. The headless GPU can take
  // longer than the entire contact window to round-trip a DOM query.
  await page.evaluate(() => {
    match.wait = 0.1
    const observer = new MutationObserver(() => {
      if (document.querySelector('#alert.swing')) {
        observer.disconnect()
        for (const type of ['keydown', 'keyup'])
          window.dispatchEvent(new KeyboardEvent(type, { code: 'Space' }))
      }
    })
    observer.observe(document.querySelector('#alert'), { attributes: true, attributeFilter: ['class'] })
  })
  await page.waitForSelector('#shot:visible', { timeout: 30000 })
  assert.match(await page.innerText('#shot'), /Slice/)
  console.log('Return confirmed', await page.innerText('#shot'))
  await page.keyboard.press('Escape')
  await page.click('#modal [data-value=manual]')
  await page.click('[data-action=resume]')
  assert.equal(await page.innerText('#footwork'), 'Manual')
  assert.deepEqual(errors, [])
} catch (e) {
  console.log(errors, await page.innerText('body'))
  throw e
} finally {
  await browser.close()
}
