import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--disable-gpu'],
})
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const failures = []
  page.on('pageerror', (err) => failures.push(err.message))
  await page.route('**/src/main.js*', async (r) => {
    const response = await r.fetch()
    let body = (await response.text()).replace(
      'match = new Match(config, gameEvent)',
      'match = new Match(config, gameEvent);window.match=match;match.wait=300',
    )
    await r.fulfill({ response, body })
  })
  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' })
  await page.tap('#start')
  assert.match(await page.innerText('[data-action=keyboard]'), /touch/i)
  await page.tap('[data-key=hand][data-value=left]')
  await page.tap('[data-action=keyboard]')
  await page.waitForSelector('#court canvas', { timeout: 60000 })
  await page.waitForFunction(() => window.match && match.elapsed > 0.1)
  assert.match(await page.innerText('#coach'), /drag near court/i)
  await page.tap('[data-value=lob]')
  await page.touchscreen.tap(275, 498)
  await page.waitForFunction(() => match.player.x > 0.6 && match.player.z < 11.85)
  await page.touchscreen.tap(155, 318)
  await page.waitForFunction(() => match.target.aim < -0.4)
  assert.equal(await page.evaluate(() => match.hand), -1)
  assert.equal(await page.evaluate(() => match.target.type), 'lob')
  await page.screenshot({ path: 'scratch/touch.jpg', quality: 94 })
  await page.tap('[data-action=pause]')
  assert.match(await page.innerText('#modal'), /tap a landing spot/i)
  await page.tap('[data-action=home]')
  assert.deepEqual(failures, [])
  console.log('Touch setup, left hand, footwork, lob selection, aiming and pause passed')
} finally {
  await browser.close()
}
