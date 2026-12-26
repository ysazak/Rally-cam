import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const fixture = await readFile(process.argv[2] || 'scratch/pose.jpg', 'base64')
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--disable-gpu'],
})
const page = await browser.newPage({ viewport: { width: 980, height: 780 } })
const failures = []
page.on('pageerror', (err) => failures.push(err.message))
page.on('console', (m) => {
  if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 200))
})
page.on('requestfailed', (r) => console.log('failed', r.url(), r.failure()))
const click = (a) => page.click('[data-action=' + a + ']', { timeout: 12000 })
await page.addInitScript((base64) => {
  let input
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    if (constraints.audio) throw new Error('unexpected mic access')
    if (window.cameraDenied) throw new DOMException('Denied', 'NotAllowedError')
    const photo = new Image()
    photo.src = 'data:image/jpeg;base64,' + base64
    await photo.decode()
    input = document.createElement('canvas')
    input.width = photo.width
    input.height = photo.height
    const draw = () => input.getContext('2d').drawImage(photo, 0, 0)
    draw()
    setInterval(draw, 55)
    return (window.testStream = input.captureStream(16))
  }
}, fixture)
try {
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:3000/', { waitUntil: 'networkidle' })
  await click('start')
  await page.evaluate(() => (window.cameraDenied = true))
  await click('enable')
  await page.waitForSelector('.error')
  await page.evaluate(() => (window.cameraDenied = false))
  await click('enable')
  await page.waitForSelector('[data-action=confirm]:enabled', { timeout: 35000 })
  console.log('Calibrated', await page.innerText('#trackInfo'))
  await page.screenshot({ path: 'scratch/calibrated.jpg', quality: 90 })
  await click('reset')
  await page.waitForSelector('[data-action=confirm]:enabled')
  await click('confirm')
  await page.waitForSelector('#feed #tracker', { timeout: 45000 })
  await page.waitForTimeout(3000)
  assert.equal(await page.isVisible('dialog'), false)
  assert.ok(await page.evaluate(() => !document.querySelector('video').paused))
  await click('pause')
  await click('recenter')
  await page.waitForFunction(
    () => document.querySelector('#resetStatus')?.textContent.includes('Centered'),
    {},
    { timeout: 30000 },
  )
  await click('resume')
  await page.waitForSelector('#feed #tracker')
  await click('pause')
  await click('switch')
  assert.equal(await page.evaluate(() => window.testStream.active), false)
  await click('pause')
  await click('home')
  assert.deepEqual(failures, [])
  console.log('Camera denial, calibration, recentering, live feed and stream release passed')
} catch (err) {
  console.log(await page.innerText('body'), failures)
  throw err
} finally {
  await browser.close()
}
