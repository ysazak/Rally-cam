import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--disable-gpu'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (m) => {
  if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 200))
})
const shot = async (n) => page.screenshot({ path: 'scratch/' + n + '.jpg', quality: 90 })
const click = (a) => page.click('[data-action=' + a + ']', { timeout: 5000 })
try {
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:3000/', { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  assert.match(
    await page.locator('.backdrop').evaluate((el) => getComputedStyle(el).backgroundImage),
    /url\(/,
  )
  await shot('menu')
  for (const [width, height] of [
    [1280, 720],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await shot('menu' + width)
  }
  await page.setViewportSize({ width: 1366, height: 768 })
  await click('next')
  assert.match(await page.innerText('#options'), /Advanced/)
  await click('prev')
  await click('start')
  await shot('setup')
  await page.click('[data-key="movement"][data-value="auto"]')
  // Notify the driver when the cue changes. Polling element visibility
  // can cost several frames on a browser using software WebGL.
  await page.exposeFunction('pressSwing', async () => {
    await page.keyboard.press('Space')
  })
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (document.querySelector('#alert.swing')) {
        observer.disconnect()
        window.pressSwing()
      }
    })
    observer.observe(document.querySelector('#alert'), { attributes: true, attributeFilter: ['class'] })
  })
  await click('keyboard')
  await page.waitForSelector('#game canvas', { timeout: 45000 })
  await page.waitForTimeout(900)
  await shot('game')
  console.log('READY', await page.innerText('body'))
  await page.waitForSelector('#shot:visible', { timeout: 40000 })
  assert.match(await page.innerText('#shot'), /Forehand/)
  await shot('play')
  console.log(await page.innerText('body'))
  await page.keyboard.press('Escape')
  await click('resume')
  await click('pause')
  await click('home')
  await page.waitForSelector('#menu')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
