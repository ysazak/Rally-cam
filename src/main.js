import './style.css'
import './overlay.css'
import './camera.css'
import { cameraCue, calibrationView, helpButton, showCalibrationHelp, trialCourt } from './camera-guide.js'
import { icon, fillIcons } from './icons.js'
import {
  Match,
  levels,
  rounds,
  modes,
  drills,
  durations,
  tennisScore,
  clock,
  clamp,
  shots,
} from './tennis.js'
import { Tracker } from './tracking.js'
import { playSound } from './sounds.js'

const $ = (s) => document.querySelector(s)
const menu = $('#menu'),
  game = $('#game'),
  modal = $('#modal'),
  trackerBox = $('#tracker')
const icons = ['Racket', 'Trophy', 'Target', 'HeartPulse']
const labels = ['Start match', 'Start tournament', 'Start training', 'Start workout']
const pref = {
  hand: 'right',
  movement: 'manual',
  guide: 'on',
  aiming: 'hand',
  room: 'normal',
  sound: true,
  level: 2,
  drill: 0,
  minutes: 1,
  mode: 0,
}
try {
  Object.assign(pref, JSON.parse(localStorage.getItem('rallycam-settings')))
} catch {}
const save = () => {
  try {
    localStorage.setItem('rallycam-settings', JSON.stringify(pref))
  } catch {}
}
let panel = '',
  match,
  stage,
  paused = false,
  loading = false,
  setupPlay = false,
  connecting = false,
  session = 0
let connectError = '',
  progress = 0,
  feedbackUntil = 0,
  trackingSince = 0
const keys = new Set()
const sound = (type) => {
  if (pref.sound) playSound(type)
}
const tracker = new Tracker(trackerBox, onTracking, cameraSwing)
const types = Object.keys(shots)
const arcPaths = [
  'M2 14 Q18 1 36 14',
  'M2 14 Q24 -8 36 14',
  'M2 14 Q22 4 31 14 L37 12',
  'M3 14 Q18 -12 36 14',
]
$('#shotbar').innerHTML = types
  .map(
    (type, i) =>
      `<button data-action="type" data-value="${type}" title="${shots[type].label} (${i + 1})"><svg viewBox="0 0 40 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="${arcPaths[i]}"/><circle cx="36" cy="14" r="2" fill="currentColor"/></svg><span><small>${i + 1}</small>${shots[type].label}</span></button>`,
  )
  .join('')
let cameraType = null,
  lastHUD = '',
  trial = null
function syncControls() {
  tracker.aiming = pref.aiming
  tracker.compact = pref.room === 'compact'
  $('#footwork').innerHTML = icon('UserRound') + (pref.movement === 'manual' ? 'Manual' : 'Auto')
  $('#guide').setAttribute('aria-pressed', String(pref.guide === 'on'))
  if (match) {
    match.config.movement = pref.movement
    match.guide = pref.guide === 'on'
  }
  save()
}
syncControls()
function setMovement(mode) {
  pref.movement = mode
  pointerPosition = null
  syncControls()
}
function chooseShot(type) {
  if (match.config.input === 'camera') {
    cameraType = cameraType === type ? null : type
  }
  match.setTarget({ type })
}
function toggleGuide() {
  pref.guide = pref.guide === 'on' ? 'off' : 'on'
  syncControls()
}
const bars = (n) =>
  '<span class="bars">' +
  levels.map((_, i) => `<i class="${i <= n ? 'on' : ''}" style="height:${4 + i * 4}px"></i>`).join('') +
  '</span>'
const action = (id, label, symbol = '', css = 'secondary') =>
  `<button class="${css}" data-action="${id}">${symbol ? icon(symbol) : ''}${label}</button>`
const mainAction = (id, text) =>
  `<button class="primary" data-action="${id}">${text} ${icon('ArrowRight')}</button>`
function updateTools() {
  $('#camera').innerHTML =
    icon(tracker.active ? 'Video' : 'VideoOff') + (tracker.active ? 'Camera on' : 'Camera off')
  $('#camera').classList.toggle('live', tracker.active)
  $('#sound').innerHTML = icon(pref.sound ? 'Volume2' : 'VolumeX')
  $('#sound').title = pref.sound ? 'Mute sound' : 'Enable sound'
  $('#sound').setAttribute('aria-label', $('#sound').title)
  $('#sound').setAttribute('aria-pressed', String(pref.sound))
}
const option = () =>
  pref.mode < 2
    ? ['level', levels, 'AI opponent']
    : pref.mode === 2
      ? ['drill', drills, 'Stroke drill']
      : ['minutes', durations.map((t) => t / 60 + ' min'), 'Workout length']
function updateMenu() {
  const [key, items, title] = option()
  document
    .querySelectorAll('.mode')
    .forEach((el, i) => el.setAttribute('aria-pressed', String(i === pref.mode)))
  $('#level-label').textContent = title
  $('.selection-value').innerHTML =
    (key === 'level' ? bars(pref.level) : icon(key === 'drill' ? 'Target' : 'Timer')) + items[pref[key]]
  $('#start').innerHTML = labels[pref.mode] + icon('ArrowRight')
  updateTools()
  save()
}
$('#modes').innerHTML = modes
  .map(
    (mode, i) =>
      `<button data-action="mode" data-value="${i}" class="mode">${icon(icons[i])}${mode}<span class="tick">${icon('Check')}</span></button>`,
  )
  .join('')
$('#options').innerHTML =
  `<div class="selector" role="group" aria-labelledby="level-label"><button data-action="prev" aria-label="Previous option">${icon('ChevronLeft')}</button><div class="selection-value" aria-live="polite"></div><button data-action="next" aria-label="Next option">${icon('ChevronRight')}</button></div>`
fillIcons()
updateMenu()

function openPanel(type, title, tag, body, dismiss = true) {
  panel = type
  modal.classList.remove('calibrating', 'ready')
  if (trackerBox.parentElement !== document.body) {
    trackerBox.hidden = true
    document.body.append(trackerBox)
  }
  modal.innerHTML = `${dismiss ? `<button class="close" data-action="close" aria-label="Close">${icon('X')}</button>` : ''}
    <div class="eyebrow">${tag}</div><h2 id="heading">${title}</h2>${body}`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function hidePanel() {
  if (modal.contains(trackerBox)) {
    trackerBox.hidden = true
    document.body.append(trackerBox)
  }
  panel = ''
  modal.close()
  modal.innerHTML = ''
}
function segment(key, values) {
  return `<div class="segments">${Object.entries(values)
    .map(
      ([v, title]) =>
        `<button data-action="pref" data-key="${key}" data-value="${v}" aria-pressed="${pref[key] === v}">${title}</button>`,
    )
    .join('')}</div>`
}
function movementOptions() {
  return `<div class="setting"><strong>Movement</strong>${segment('movement', { auto: 'Automatic', manual: 'Manual' })}</div>
  <div class="setting"><strong>Racket hand</strong>${segment('hand', { right: 'Right', left: 'Left' })}</div>
  <div class="setting"><strong>Camera aim</strong>${segment('aiming', { hand: 'Free hand', swing: 'Swing' })}</div>`
}
function settings() {
  openPanel(
    'settings',
    'Settings',
    'RallyCam',
    `${movementOptions()}
  <div class="setting"><strong>Play space</strong>${segment('room', { normal: 'Standard', compact: 'Small' })}</div>
  <p class="note">Small space amplifies short steps. Free hand lets you place shots before swinging. Swing uses your stroke direction and speed to aim.</p>
  <div class="setting"><strong>Shot guide</strong>${segment('guide', { on: 'On', off: 'Off' })}</div>
  <div class="setting"><strong>Sound effects</strong>${segment('sound', { true: 'On', false: 'Off' })}</div>
  ${mainAction('close', 'Done')}`,
  )
}
function help() {
  openPanel(
    'help',
    'How to play',
    'RallyCam',
    `<div class="guide">
  <h3>${icon('Video')} Camera controls</h3><p>Face your laptop with your head, hips and racket hand in view. Allow camera access, stand centered and hold still for calibration. Clear space on all sides and overhead before swinging.</p>
  <p>In Manual, step sideways, closer to the camera to approach the net, or back to retreat. Use small steps and compact swings. Stay back until the serve bounces. In Auto, the player moves to meet each ball.</p>
  <h3>${icon('Crosshair')} Place your shot</h3><p>Move your <b>free hand</b> across your chest to aim left or right. Shoulder height aims deep. Lower toward the waist for a shorter shot. Drop the hand to hold the target. Cyan shows your aim, lime shows the incoming bounce.</p>
  <p>Prefer one-handed control? Select <b>Swing</b> under Camera aim. Swing left or right to steer, faster for depth. Pink tape on the racket tip can help tracking.</p>
  <p>Swing as the timing bar fills the bright zone. The white brackets show where to stand for a manual return. Swing level for flat, low to high for topspin, steeply upward for a lob or downward for slice. A short upward movement is enough. Select a shot below the court to lock its type. Select it again to unlock.</p>
  <h3>${icon('Keyboard')} Keyboard & touch</h3><p><kbd>WASD</kbd> moves the player. Arrow keys move the cyan target. <kbd>1–4</kbd> selects a shot. Press <kbd>Space</kbd> to swing. Hold <kbd>Shift</kbd> for power or <kbd>Q</kbd> for a softer shot. <kbd>M</kbd> toggles movement, <kbd>G</kbd> the guide and <kbd>Esc</kbd> pauses.</p>
  <p>Drag on your half to move. Point at the far court to aim, then click or tap to hit. Select the shot type with the buttons below the court.</p>
  <h3>${icon('Trophy')} Match rules</h3><p>The computer serves every point. Win four points with a two-point lead to take the game. A tournament is three knockout matches against increasingly tough opponents.</p>
  <h3>${icon('HeartPulse')} Practice</h3><p>Train with 12 feeds and review your timing and stroke accuracy, or return as many balls as you can in a timed fitness session.</p></div>${mainAction('close', 'Got it')}`,
  )
}
let hintTimer,
  streamGranted = false
const guideOptions = () => ({
  hand: pref.hand,
  free: pref.hand === 'right' ? 'left' : 'right',
  next: paused ? 'Resume' : setupPlay ? labels[pref.mode] : 'Use camera',
  gesture: paused || setupPlay,
})

function setup(play) {
  clearTimeout(hintTimer)
  hintTimer = null
  tracker.raised = 0
  trial = null
  setupPlay = play
  const live = tracker.active
  const fallback = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keyboard'
  const { next } = guideOptions()
  const controls = `
    ${movementOptions()}
    ${live ? '' : `<p class="note">${pref.movement === 'manual' ? 'Take small steps sideways, forward or back.' : 'Automatic footwork moves you to the ball.'} ${pref.aiming === 'hand' ? 'Steer with your free hand at chest height. Raise it for depth, lower for a short shot.' : 'Swing left or right to steer. Swing faster for depth.'}</p>`}
    ${connectError ? `<p class="error" role="alert">${connectError}</p>` : ''}
    ${connecting ? `<div class="waiting"></div><p id="connecting" role="status">${streamGranted ? 'Camera connected. Loading motion tracking…' : 'Choose Allow in your browser’s camera prompt.'}</p>` : ''}
    ${live ? mainAction(paused ? 'resume' : 'confirm', next) : action('enable', connecting ? 'Connecting…' : connectError ? 'Try camera again' : 'Enable camera', 'Video', 'primary')}
    ${
      live
        ? `<div class="pair">${action('reset', 'Recenter', 'Focus')}${action('disable', 'Turn off', 'VideoOff')}</div>
      <div id="stuck" hidden><p>Still waiting? Check the framing guide or restart your camera.</p>
      ${action('retry', 'Restart camera', 'RefreshCw')}</div>`
        : ''
    }
    ${play ? action(paused ? 'switch' : 'keyboard', (paused ? 'Use ' : 'Play with ') + fallback, 'Keyboard', 'flat') : ''}
    ${paused ? action('home', 'Main menu', 'ArrowLeft', 'flat') : ''}`
  openPanel(
    'setup',
    live ? (paused ? 'Recenter camera' : 'Camera calibration') : 'Camera setup',
    modes[pref.mode],
    `${helpButton}
    ${
      live
        ? `<div class="camera-layout">${calibrationView(pref.hand)}<div class="camera-actions">${controls}${trialCourt}</div></div>`
        : `<p>Face the camera with your head, hips and racket hand in view. Hold still for one second. Clear space around you and overhead before swinging.</p>
      <div class="privacy">${icon('ShieldCheck')} Video is processed on this device only.</div>${controls}`
    }`,
    !paused,
  )
  if (live) {
    modal.classList.add('calibrating')
    $('#monitor').append(trackerBox)
    trackerBox.hidden = false
    refreshCalibration()
  } else $('[data-action=enable]').disabled = connecting
}

function refreshCalibration(raised = 0) {
  if (panel !== 'setup' || !$('#monitor')) return
  const ready = tracker.ready && tracker.visible
  const { next, free, gesture } = guideOptions()
  const readingHelp = $('#calibrationHelp').open
  if (readingHelp) tracker.raised = raised = 0
  const stuck = $('#stuck')
  if (ready) {
    clearTimeout(hintTimer)
    hintTimer = null
    stuck.hidden = true
  } else if (tracker.failure || tracker.stalled) {
    stuck.hidden = false
  } else if (!hintTimer) {
    hintTimer = setTimeout(() => {
      if (stuck.isConnected && !(tracker.ready && tracker.visible)) stuck.hidden = false
    }, 12000)
  }
  $('#trial').hidden = !ready
  if (ready) {
    const player = $('#trialPlayer')
    player.style.left = 50 + tracker.position * 45 + '%'
    player.style.top = 50 + tracker.depth * 3.1 + '%'
    const target = pref.aiming === 'hand' ? tracker.target : trial
    if (target) {
      $('#trialAim').style.left = 50 + target.aim * 44 + '%'
      $('#trialAim').style.top = 38 - target.depth * 31 + '%'
    }
    setText(
      $('#trialResult'),
      trial
        ? shots[trial.type].label + ' · ' + Math.round(trial.power * 100) + '% power'
        : 'Try a compact swing',
    )
  }
  $('.camera-actions .primary').disabled = !ready
  $('[data-action=reset]').disabled = !!tracker.failure || tracker.stalled
  modal.classList.toggle('ready', ready)
  for (const item of modal.querySelectorAll('[data-check]')) {
    const seen = !!tracker.checks[item.dataset.check]
    if (item.classList.contains('seen') !== seen || !item.hasAttribute('aria-label')) {
      item.classList.toggle('seen', seen)
      item.setAttribute('aria-label', item.textContent + (seen ? ' detected' : ' missing'))
    }
  }
  const starting = ready && gesture && raised > 0
  const meter = $('.cal-meter')
  const percent = Math.floor((starting ? raised : progress) * 100)
  meter.setAttribute('aria-label', starting ? 'Hand raised' : 'Calibration')
  meter.setAttribute('aria-valuenow', percent)
  meter.firstElementChild.style.width = percent + '%'
  const [title, detail] = !ready
    ? cameraCue(tracker.failure || tracker.issue, pref.hand)
    : starting
      ? [paused ? 'Resuming…' : 'Starting…', `Keep your ${free} hand raised until the bar fills.`]
      : [
          paused ? 'Centered and ready' : 'Camera ready',
          `Press ${next}${gesture ? ` or hold your ${free} hand above your shoulder` : ''}.`,
        ]
  setText($('#cue'), title)
  setText($('#cueDetail'), detail)
  if (ready && gesture && raised === 1) paused ? resume() : startMatch('camera')
}

async function connect() {
  disconnect()
  connecting = true
  streamGranted = false
  setup(setupPlay)
  const id = session
  let timer
  try {
    await Promise.race([
      tracker.start(pref.hand, () => {
        streamGranted = true
        setText($('#connecting'), 'Camera connected. Loading motion tracking…')
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new DOMException('Camera setup timed out', 'TimeoutError')), 30000)
      }),
    ])
  } catch (e) {
    if (id !== session) return
    console.warn(e)
    tracker.stop()
    const messages = {
      NotAllowedError:
        'Camera access was blocked. Allow camera access in your browser’s site settings, then try again.',
      NotFoundError: 'No camera found. Check your webcam connection.',
      NotReadableError: 'Your camera is busy. Close other camera apps and try again.',
      TimeoutError: streamGranted
        ? 'Motion tracking took too long to load. Check your connection and try again.'
        : 'No camera permission received. Allow access in the browser’s site settings and try again.',
    }
    connectError =
      messages[e.name] ||
      'Camera tracking could not start. Check camera access and reload this page in a current browser.'
  } finally {
    clearTimeout(timer)
  }
  if (id === session) {
    connecting = false
    tracker.hand = pref.hand
    updateTools()
    setup(setupPlay)
  }
}
function disconnect() {
  session++
  connecting = false
  connectError = ''
  progress = 0
  tracker.stop()
  trackerBox.hidden = true
  updateTools()
}
function onTracking(value, raised) {
  progress = value
  if (panel === 'setup') refreshCalibration(raised)
  if (tracker.visible) trackingSince = performance.now()
  if (panel === 'pause' && $('#lost')) {
    setText(
      $('#lost'),
      tracker.visible
        ? 'Back in view. Hold your free hand up to resume.'
        : cameraCue(tracker.failure || tracker.issue, pref.hand).join('. ') +
            ' Use Recenter for camera setup.',
    )
    if (tracker.visible && raised === 1) resume()
  }
}
function close() {
  if (panel === 'pause') {
    resume()
    return
  }
  if (panel === 'setup' && paused) {
    if (tracker.ready && tracker.visible) resume()
    return
  }
  if (panel === 'setup') disconnect()
  if (['end', 'loading'].includes(panel)) return
  hidePanel()
}
function home() {
  match = null
  loading = false
  paused = false
  disconnect()
  hidePanel()
  keys.clear()
  menu.hidden = false
  game.hidden = true
  updateMenu()
}
function startMatch(input, round = 0) {
  if (loading) return
  if (input === 'keyboard') disconnect()
  const config = { ...pref, round, input, duration: durations[pref.minutes] }
  loading = true
  openPanel('loading', 'Preparing court…', modes[pref.mode], '<div class="waiting"></div>', false)
  loadCourt(config)
}
async function loadCourt(config) {
  try {
    if (!stage) {
      const { Court } = await import('./court.js')
      stage = new Court($('#court'))
    }
    await stage.ready
    hidePanel()
    loading = false
    match = new Match(config, gameEvent)
    menu.hidden = true
    game.hidden = false
    stage.resize()
    stage.reset()
    $('#shot').hidden = true
    feedbackUntil = 0
    paused = false
    keys.clear()
    pointerPosition = null
    cameraType = null
    lastHUD = ''
    syncControls()
    if (config.input === 'camera') {
      $('#feed').append(trackerBox)
      trackerBox.hidden = false
      trackingSince = performance.now()
    }
    renderHUD()
    last = performance.now()
  } catch (e) {
    console.error(e)
    loading = false
    disconnect()
    openPanel(
      'issue',
      'Court unavailable',
      'RallyCam',
      `<p>The 3D court needs WebGL 2 and hardware acceleration. Enable graphics acceleration in a current browser and reload the page.</p>${mainAction('home', 'Back to menu')}`,
      false,
    )
  }
}
function pause(lost = false) {
  if (!match || match.state === 'over' || paused) return
  keys.clear()
  paused = true
  tracker.raised = 0
  openPanel(
    'pause',
    lost ? 'Tracking paused' : 'Paused',
    modes[pref.mode],
    `${lost ? '<p id="lost">Move back into view to continue. Keep your head, hips and racket hand visible.</p>' : ''}
    <p class="note">${match.config.input === 'camera' ? 'Step in any direction to move in Manual. ' + (pref.aiming === 'hand' ? 'Move your free hand across your chest to aim and lift to hit deeper.' : 'Swing left or right to aim. Speed controls depth.') + ' Swing level, up, down or steeply up for flat, topspin, slice or lob.' : matchMedia('(pointer:coarse)').matches ? 'Drag on your half of the court to move. Choose a shot below the court and tap a landing spot on the far side to swing.' : 'WASD moves, arrows aim, 1–4 select a shot and Space swings. Hold Shift for power or Q for a soft shot.'}</p>
    <div class="setting"><strong>Movement</strong>${segment('movement', { manual: 'Manual', auto: 'Automatic' })}</div>
    ${match.config.input === 'camera' ? `<div class="setting"><strong>Camera aim</strong>${segment('aiming', { hand: 'Free hand', swing: 'Swing' })}</div><div class="setting"><strong>Play space</strong>${segment('room', { normal: 'Standard', compact: 'Small' })}</div>` : ''}
    ${mainAction('resume', 'Resume')}
    ${match.config.input === 'camera' ? '<div class="pair">' + action('recenter', 'Recenter', 'Focus') + action('switch', 'Use keyboard', 'Keyboard') + '</div>' : ''}
    ${action('restart', 'Restart ' + (match.practice ? 'session' : 'match'), 'RotateCcw')}
    ${action('home', 'Main menu', 'ArrowLeft', 'flat')}`,
    false,
  )
}
function resume() {
  if (!paused) return
  if (match.config.input === 'camera' && !tracker.ready) return
  if (match.config.input === 'camera' && !tracker.visible) {
    if (!$('#lost'))
      $('#heading').insertAdjacentHTML(
        'afterend',
        '<p id="lost">Move back into the camera frame to resume.</p>',
      )
    return
  }
  last = trackingSince = performance.now()
  hidePanel()
  if (match.config.input === 'camera') {
    $('#feed').append(trackerBox)
    trackerBox.hidden = false
  }
  paused = false
}
function summary() {
  const m = match,
    s = m.stats
  const next = pref.mode === 1 && m.won && m.config.round < 2
  const title = m.training
    ? 'Training complete'
    : m.fitness
      ? 'Workout complete'
      : next
        ? 'Round won'
        : m.won
          ? pref.mode === 1
            ? 'Champion!'
            : 'You win!'
          : 'Opponent wins'
  const metrics = [
    ...(m.training ? [[s.correct + '/12', 'Correct strokes']] : []),
    ...(m.fitness ? [[clock(m.config.duration), 'Workout time']] : []),
    ...(m.fitness
      ? [
          [s.hits, 'Returns'],
          [s.swings, 'Swings'],
          [Math.round((60 * s.hits) / m.config.duration), 'Returns / min'],
        ]
      : [[s.hits + '/' + s.opportunities, 'Returns']]),
    [s.perfect, 'Perfect timing'],
    ...(!m.practice ? [[s.best, 'Best rally']] : []),
    [Math.round((s.power * 100) / (s.hits || 1)) + '%', 'Avg. shot power'],
    [s.forehand, 'Forehands'],
    [s.backhand, 'Backhands'],
    [s.inPlay, 'Shots in'],
    [s.volleys, 'Volleys'],
  ]
  openPanel(
    'end',
    title,
    pref.mode === 1 ? rounds[m.config.round] : modes[pref.mode],
    `
    ${!m.practice ? `<p>Points won &nbsp; <b>You ${m.score[0]} – ${m.score[1]} AI</b> &nbsp; · &nbsp; ${levels[m.level]}</p>` : ''}
    <div class="metrics">${metrics.map(([val, k]) => `<div><strong>${val}</strong>${k}</div>`).join('')}</div>
    ${m.training ? `<p>${s.perfect < s.hits / 2 ? 'Aim to swing just after the bounce. Watch for the lime cue.' : s.correct < 8 ? 'Try starting your stroke on the indicated side.' : 'Good control. Try a timed workout to build consistency.'}</p>` : ''}
    ${next ? `<p>Up next &nbsp; <b>${rounds[m.config.round + 1]} · ${levels[Math.min(4, m.level + 1)]}</b></p>` : ''}
    ${mainAction(next ? 'advance' : 'again', next ? 'Next round' : 'Play again')}${action('home', 'Main menu', 'ArrowLeft', 'flat')}`,
    false,
  )
}
function gameEvent(type, info) {
  if (type === 'end') return summary()
  if (type === 'shot' || type === 'feedback') {
    $('#shot').textContent =
      type === 'feedback'
        ? info
        : `${info.forehand ? 'Forehand' : 'Backhand'}${info.volley ? ' volley' : ''} · ${shots[info.type].label} · ${info.timing} · ${info.kph} km/h`
    feedbackUntil = match.elapsed + (type === 'feedback' ? 0.62 : 1.26)
  } else if (type === 'point') {
    sound(info ? 'win' : 'loss')
  } else sound(type === 'hit' && !info ? 'return' : type)
}
function setText(el, t) {
  if (el.textContent !== t) el.textContent = t
}
function renderHUD() {
  const m = match
  const score = tennisScore(m.score)
  let html = m.practice
    ? `<div class="boardTitle">${modes[pref.mode]}</div><div class="boardRow">${m.fitness ? clock(m.timeLeft) : m.stats.opportunities + ' / 12'} <span>${m.fitness ? m.stats.hits + ' returns' : m.stats.correct + ' correct'}</span></div>`
    : `<div class="boardTitle">${pref.mode === 1 ? rounds[m.config.round] : modes[0]}</div><div class="boardRow home">You <b>${score[0]}</b></div><div class="boardRow away">${levels[m.level]} <b>${score[1]}</b></div>`
  if (m.rally) html += '<div class="rallyLine">Rally &nbsp; ' + m.rally + '</div>'
  if (html !== previousBoard) {
    $('#board').innerHTML = html
    previousBoard = html
  }
  const cue = m.cue
  const coach = $('#coach')
  const cam = m.config.input === 'camera'
  const selected = m.queued || m.target
  const summary = [cam, selected.type, cameraType, pref.aiming, pref.movement, m.guide].join('|')
  if (summary !== lastHUD) {
    const manual = pref.movement === 'manual'
    const hint = cam ? (pref.aiming === 'hand' ? 'Free hand to aim' : 'Swing to aim') : 'Arrows to aim'
    const touch = matchMedia('(pointer:coarse)').matches && !cam
    const first = manual
      ? cam
        ? 'Step to move'
        : touch
          ? 'Drag near court to move'
          : 'WASD to move'
      : 'Auto footwork'
    const second = cam ? (cameraType ? shots[cameraType].label + ' locked' : 'Swing to hit') : 'Space to hit'
    coach.innerHTML = `<strong>${first}</strong><span>${touch ? 'Tap far court to hit' : hint + ' · ' + second}</span>`
    for (const button of $('#shotbar').children) {
      button.setAttribute('aria-pressed', String(button.dataset.value === selected.type))
      button.classList.toggle('locked', button.dataset.value === cameraType)
    }
    game.classList.toggle('has-camera', cam)
    lastHUD = summary
  }
  const percent = Math.round(selected.power * 100) + '%'
  setText($('#power strong'), percent)
  $('#power i').style.width = percent
  const notice = $('#alert')
  const message = m.state === 'result' ? m.message : cue
  setText(notice, message)
  notice.hidden = !message
  notice.classList.toggle('swing', message === 'Swing!')
  const progress =
    m.state === 'rally' && m.flight.incoming && m.inReach && !m.queued && m.toContact < m.window
  if (progress) {
    notice.style.setProperty('--until', clamp(1 - m.toContact / m.window, 0, 1))
    notice.style.setProperty('--sweet', (1 - 0.255 / m.window) * 100 + '%')
  }
  $('#shot').hidden = m.elapsed >= feedbackUntil || (m.state === 'rally' && m.flight.incoming && !!message)
}
let pointerPosition = null,
  previousBoard = '',
  last = performance.now()
function swing(event) {
  if (!match || paused || loading) return
  match.swing(event)
}
function cameraSwing(input) {
  if (panel === 'setup') {
    trial = input
    return
  }
  if (!match || match.config.input !== 'camera' || paused || loading) return
  const { stroke, power, type, depth, aim } = input
  swing({ power, stroke, type: cameraType || type, ...(pref.aiming === 'swing' ? { depth, aim } : {}) })
}
const axis = (plus, minus) => Number(keys.has(plus)) - Number(keys.has(minus))
const power = () => (keys.has('KeyQ') ? 0.45 : keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0.76)
function controls(dt, cam) {
  const direction = axis('KeyD', 'KeyA'),
    forward = axis('KeyW', 'KeyS')
  const ax = axis('ArrowRight', 'ArrowLeft'),
    ay = axis('ArrowUp', 'ArrowDown')
  if (!match.queued) {
    if (cam && pref.aiming === 'hand' && tracker.visible && tracker.target) match.setTarget(tracker.target)
    if (ax || ay)
      match.setTarget({ aim: match.target.aim + ax * dt * 1.95, depth: match.target.depth + ay * dt * 1.22 })
    if (!cam) match.setTarget({ power: power() })
  }
  if (direction || forward) return { direction, forward }
  if (cam) return { position: tracker.position, depth: tracker.depth }
  return pointerPosition || {}
}
function loop(now) {
  const realDt = Math.max(0.001, (now - last) / 1000)
  const dt = Math.min(0.1, realDt)
  last = now
  if (match && !paused && !loading && match.state !== 'over') {
    const cam = match.config.input === 'camera'
    if (cam && !tracker.visible && now - trackingSince > 900 && match.state !== 'ready') pause(true)
    if (!paused) {
      // Resolve contact and foot placement at small steps even on a busy webcam frame.
      const count = Math.ceil(dt * 120)
      const input = controls(dt, cam)
      for (let i = 0; i < count; i++) match.step(dt / count, input, realDt / count)
      stage.adapt?.(realDt)
      stage.render(match, cam && tracker.visible ? tracker.pose : null, dt)
      renderHUD()
    }
  }
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
window.addEventListener('resize', () => {
  if (stage && !game.hidden) {
    stage.resize()
    if (paused || match?.state === 'over') stage.render(match, null, 0.001)
  }
})
window.addEventListener('keydown', (e) => {
  if (!match || match.state === 'over' || loading) return
  if (e.code === 'Escape' && !modal.open) {
    e.preventDefault()
    pause()
    return
  }
  if (paused) return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const key = e.code
  if (
    ![
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Space',
      'KeyM',
      'KeyG',
      'ShiftLeft',
      'ShiftRight',
      'KeyQ',
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
    ].includes(key)
  )
    return
  e.preventDefault()
  keys.add(key)
  if (e.repeat) return
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(key)) setMovement('manual')
  if (key.startsWith('Arrow')) {
    const ax = axis('ArrowRight', 'ArrowLeft'),
      ay = axis('ArrowUp', 'ArrowDown')
    match.setTarget({ aim: match.target.aim + 0.075 * ax, depth: match.target.depth + 0.055 * ay })
  }
  if (key === 'KeyM') setMovement(pref.movement === 'auto' ? 'manual' : 'auto')
  if (key === 'KeyG') toggleGuide()
  if (key.startsWith('Digit')) chooseShot(types[Number(key.slice(-1)) - 1])
  if (key === 'Space') swing({ power: power() })
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => {
  keys.clear()
  if (match) pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
let dragId = null
function pointCourt(e, press) {
  if (!match || paused || loading || match.state === 'over') return
  const location = stage.projectPointer(e.clientX, e.clientY)
  if (!location) return
  if ('aim' in location) {
    if (dragId === e.pointerId) return
    if (!match.queued) match.setTarget(location)
    if (press) swing({ ...location, power: power() })
  } else if (pref.movement === 'manual') {
    if (press) {
      dragId = e.pointerId
      $('#court').setPointerCapture(e.pointerId)
    }
    if (dragId === e.pointerId) pointerPosition = location
  } else if (press) swing({ power: power() })
}
$('#court').addEventListener('pointermove', (e) => pointCourt(e, false))
$('#court').addEventListener('pointerdown', (e) => pointCourt(e, true))
$('#court').addEventListener('lostpointercapture', (e) => {
  if (e.pointerId === dragId) dragId = null
})
modal.addEventListener('cancel', (e) => {
  e.preventDefault()
  close()
})
document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]')
  if (!btn || btn.disabled) return
  const { action: a, value, key } = btn.dataset
  if (a !== 'sound') sound('click')
  switch (a) {
    case 'footwork':
      setMovement(pref.movement === 'auto' ? 'manual' : 'auto')
      break
    case 'guide':
      toggleGuide()
      break
    case 'type':
      chooseShot(value)
      break
    case 'mode':
      pref.mode = Number(value)
      updateMenu()
      break
    case 'next':
    case 'prev': {
      const [k, list] = option()
      pref[k] = (pref[k] + (a === 'next' ? 1 : -1) + list.length) % list.length
      updateMenu()
      break
    }
    case 'sound':
      pref.sound = !pref.sound
      sound('click')
      save()
      updateTools()
      break
    case 'camera':
      setup(false)
      break
    case 'help':
      help()
      break
    case 'settings':
      settings()
      break
    case 'pref':
      pref[key] = key === 'sound' ? value === 'true' : value
      if (key === 'hand' && tracker.active && tracker.hand !== value) {
        progress = 0
        tracker.hand = value
        tracker.recenter()
      }
      save()
      updateTools()
      syncControls()
      if (panel === 'pause') {
        btn.parentElement
          .querySelectorAll('button')
          .forEach((button) => button.setAttribute('aria-pressed', String(button === btn)))
        pointerPosition = null
      } else if (panel === 'settings') settings()
      else setup(setupPlay)
      break
    case 'start':
      setup(true)
      break
    case 'retry':
    case 'enable':
      connect()
      break
    case 'calibration-help':
      tracker.raised = 0
      showCalibrationHelp(guideOptions())
      break
    case 'recenter':
      if (!tracker.failure) tracker.recenter()
      progress = 0
      setup(true)
      break
    case 'reset':
      clearTimeout(hintTimer)
      hintTimer = null
      $('#stuck').hidden = true
      trial = null
      tracker.recenter()
      progress = 0
      refreshCalibration()
      break
    case 'disable':
      disconnect()
      setup(setupPlay)
      break
    case 'confirm':
      if (!tracker.ready || !tracker.visible) return
      if (setupPlay) startMatch('camera')
      else hidePanel()
      break
    case 'keyboard':
      startMatch('keyboard')
      break
    case 'close':
      close()
      break
    case 'pause':
      pause()
      break
    case 'switch':
      match.config.input = 'keyboard'
      cameraType = null
      disconnect()
      resume()
      break
    case 'resume':
      resume()
      break
    case 'home':
      home()
      break
    case 'again':
      startMatch(match.config.input)
      break
    case 'restart':
      startMatch(match.config.input, match.config.round)
      break
    case 'advance':
      startMatch(match.config.input, match.config.round + 1)
      break
  }
})
window.addEventListener('pagehide', () => tracker.stop())
