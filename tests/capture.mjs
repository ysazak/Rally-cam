import { chromium } from 'playwright-core'
import fs from 'node:fs'
// Render the live court and HUD at specified 60 Hz simulation ticks.
// Usage is documented in README.md. Only the test page receives a seeded
// random source and a manually stepped clock.
const [
  name = 'rally',
  width = '1280',
  height = '720',
  sequence = '1,130,148,151,192,218,230,240,246,250,255,260,265,280,300,330,350,380,420,460,500,550,600',
  type = 'topspin',
  mode = 'auto',
  seed = '13',
] = process.argv.slice(2)
if (!/^[a-zA-Z0-9_-]+$/.test(name) || !/^\d+$/.test(seed))
  throw new Error('Use a folder name and numeric seed')
const dir = 'scratch/review/' + name
fs.mkdirSync(dir, { recursive: true })
const frames = sequence.includes(':')
  ? ((a, b, c) => Array.from({ length: Math.floor((b - a) / c) + 1 }, (_, i) => a + i * c))(
      ...sequence.split(':').map(Number),
    )
  : sequence.split(',').map(Number)
if (!frames.every((n, i) => Number.isInteger(n) && n > 0 && (!i || frames[i - 1] < n)))
  throw new Error('Use ascending positive frame numbers')
if (process.env.MOVIE && !frames.every((n, i) => !i || n === frames[i - 1] + 2))
  throw new Error('The audio pass requires 30 fps')
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--disable-gpu'],
})
try {
  const page = await browser.newPage({
    hasTouch: !!process.env.TOUCH,
    viewport: { width: +width, height: +height },
  })
  page.on('pageerror', (err) => console.error(err))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  await page.route('**/src/main.js*', async (r) => {
    const response = await r.fetch()
    let body = (await response.text())
      .replace(
        'match = new Match(config, gameEvent)',
        `let seed=${seed};pref.movement=config.movement='${mode === 'auto' ? 'auto' : 'manual'}'; window.sounds=[];match = new Match(config, (ev,x)=>{if(ev==='hit'||ev==='bounce')window.sounds.push([ev==='hit'&&!x?'return':ev,match.elapsed]);gameEvent(ev,x)},()=>((seed=seed*16807%2147483647)/2147483647));Object.assign(window,{M:match,S:stage,H:renderHUD})`,
      )
      .replaceAll('requestAnimationFrame(loop)', '')
    await r.fulfill({ response, body })
  })
  // Suppress hot reloads during long captures but keep CSS module injection.
  await page.route('**/@vite/client', async (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: 'export const updateStyle=(id,c)=>{let s=document.createElement(\x22style\x22);s.textContent=c;document.head.appendChild(s)},removeStyle=()=>{},createHotContext=()=>({accept(){},prune(){},on(){},dispose(){}})',
    }),
  )
  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' })
  await page.click('#start')
  await page.click('[data-action=keyboard]')
  await page.waitForFunction(() => window.M)
  await page.mouse.move(2, 2)
  await page.evaluate(
    async ({ type, mode, cap }) => {
      await document.fonts.ready
      if (!cap) S.renderer.setPixelRatio(1)
      let current = 0
      let render = S.renderer.render.bind(S.renderer)
      M.setTarget({ aim: -0.78, depth: 0.84, power: 0.91, type })
      window.next = (n) => {
        let dt = 1 / 60
        for (; current < n; current++) {
          let c = {}
          if (mode === 'edge')
            c =
              current < 50
                ? { direction: 1, forward: -1 }
                : current < 158
                  ? { direction: 0, forward: 1 }
                  : current < 233
                    ? { direction: -1 }
                    : current < 330
                      ? { direction: -1, forward: -1 }
                      : {}
          if (mode === 'manual')
            c =
              current > 58 && current < 80
                ? { direction: 1, forward: 1 }
                : current >= 80 && current < 94
                  ? { direction: 1 }
                  : current > 250 && current < 285
                    ? { direction: -1 }
                    : {}
          if (M.state === 'rally' && M.flight.incoming && M.toContact < 0.18 && !M.queued) M.swing()
          if (M.state === 'rally' && !M.flight.incoming && M.flight.age > 0.45)
            M.setTarget({
              aim: [-0.78, 0.68, -0.58, 0.85][M.stats.hits % 4],
              type: [type, 'slice', 'flat', 'lob'][M.stats.hits % 4],
              depth: 0.8,
            })
          M.step(dt * 0.5, c)
          M.step(dt * 0.5, c)
          S.renderer.render = current === n - 1 ? render : () => {}
          S.render(M, null, dt)
        }
        H()
        let p = S.player.bat.localToWorld(S.player.bat.position.clone().set(0, 0.432, 0))
        return [
          n,
          M.state,
          M.cue,
          M.stats.hits,
          M.toContact,
          M.player.x,
          M.player.z,
          M.player.stroke,
          M.ball.x,
          M.ball.y,
          M.ball.z,
          p.x,
          p.y,
          p.z,
          p.distanceTo(M.ball),
        ].map((x) => (typeof x === 'number' ? +x.toFixed(3) : x))
      }
    },
    { type, mode, cap: process.env.CAP },
  )
  let log = []
  for (let f of frames) {
    const l = await page.evaluate((n) => window.next(n), f)
    log.push(l)
    if (frames.length < 45 || f % 30 === 0) console.log(l.join(' '))
    await page.screenshot({
      path: dir + '/' + String(f).padStart(4, '0') + '.jpg',
      quality: 96,
      animations: 'disabled',
    })
  }
  if (process.env.MOVIE) {
    const events = await page.evaluate(() => window.sounds)
    fs.writeFileSync(dir + '/events.json', JSON.stringify(events))
    const raw = await page.evaluate(
      async ({ start, duration, events }) => {
        const { scheduleSound } = await import('/src/sounds.js')
        const audio = new OfflineAudioContext(1, Math.ceil(duration * 48000), 48000)
        for (const [type, at] of events)
          if (at >= start && at < start + duration) scheduleSound(audio, type, at - start)
        const data = (await audio.startRendering()).getChannelData(0)
        const bytes = new Uint8Array(data.buffer)
        let binary = ''
        for (let i = 0; i < bytes.length; i += 16384)
          binary += String.fromCharCode(...bytes.subarray(i, i + 16384))
        return btoa(binary)
      },
      { start: frames[0] / 60, duration: frames.length / 30, events },
    )
    fs.writeFileSync(dir + '/audio.f32', Buffer.from(raw, 'base64'))
  }
  fs.writeFileSync(dir + '/log.json', JSON.stringify(log))
} finally {
  await browser.close()
}
