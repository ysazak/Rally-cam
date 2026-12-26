import { icon } from './icons.js'

const cues = {
  missing: ['Step into view', 'Face the camera in good light. Keep your head, hips and racket hand in view.'],
  shoulders: ['Show both shoulders', 'Face forward and step back until your upper body fits in the frame.'],
  hips: [
    'Bring your hips into view',
    'Step back or tilt the camera down a little. Keep your shoulders in view.',
  ],
  close: ['Step back a little', 'Leave space below your hips and above your head in the preview.'],
  far: ['Move a little closer', 'Your upper body is too small in the frame. Keep space for your racket.'],
  turn: ['Face the camera', 'Turn both shoulders toward the lens and stand upright.'],
  left: ['Move to your left', 'Take a small step left to center yourself between the brackets.'],
  right: ['Move to your right', 'Take a small step right to center yourself between the brackets.'],
  frozen: ['Camera feed paused', 'Return to this tab. If the picture stays frozen, restart the camera.'],
  disconnected: ['Camera disconnected', 'Reconnect your camera, then choose Restart camera.'],
  unavailable: ['Tracking stopped', 'Restart the camera. If this keeps happening, reload the page.'],
}

export function cameraCue(issue, hand) {
  if (issue === 'wrist')
    return [
      `Show your ${hand} wrist`,
      `Hold your ${hand} hand out from your waist. Check your racket hand setting.`,
    ]
  return (
    cues[issue] || ['Hold still for 1 second', 'Stay upright with your racket hand in view. No swing needed.']
  )
}

export const helpButton = `<button class="camera-help" data-action="calibration-help" aria-haspopup="dialog">${icon('CircleHelp')} How to calibrate</button>`

// The preview is mirrored, so the racket is on the player's chosen side.
function figure(hand) {
  return `<svg class="stance" viewBox="0 0 230 220" role="img" aria-label="Stand facing the camera, with your ${hand} wrist beside your waist and hips in view.">
    <defs>
      <linearGradient id="shirt" x2="0.8" y2="1"><stop stop-color="#f8ffff"/><stop offset="1" stop-color="#9abbdd"/></linearGradient>
      <linearGradient id="skin" x2="0.8" y2="1"><stop stop-color="#eaa977"/><stop offset="1" stop-color="#a76146"/></linearGradient>
      <pattern id="strings" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M4 0H0V4" stroke="#abd3e9" stroke-width=".8" fill="none"/></pattern>
    </defs>
    <path d="M0 176H230L230 220H0" fill="#20446c"/>
    <path d="M0 196H230M64 176L27 220M166 176L203 220" fill="none" stroke="#6188aa" stroke-width="1.5"/>
    <g fill="none" stroke="#dcff39" stroke-width="2.5" stroke-linecap="round">
      <path d="M36 17H17V36M194 17H213V36M36 180H17V161M194 180H213V161"/>
    </g>
    <g transform="${hand === 'left' ? 'translate(230 0) scale(-1 1)' : ''}">
      <path d="M95 147L88 221M130 147L141 221" fill="none" stroke="url(#skin)" stroke-width="20"/>
      <path d="M85 135Q77 159 76 189L106 192L113 163L122 192L154 188L141 134Z" fill="#071328"/>
      <path d="M83 81L71 120L60 148M142 81L153 114L177 122" fill="none" stroke="url(#skin)" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M106 52V70H121V52" fill="#aa6549"/>
      <path d="M104 60Q91 62 81 70L70 93L88 100L92 91L84 141Q109 148 142 141L135 91L141 99L156 93L145 69Q135 63 122 60Q113 73 104 60" fill="url(#shirt)"/>
      <path d="M97 46C94 14 134 14 129 46Q127 61 113 62Q100 60 97 46" fill="url(#skin)"/>
      <path d="M96 45Q88 21 112 20Q134 18 130 45L125 36L102 34Z" fill="#132036"/>
      <path d="M97 36Q112 32 130 36" stroke="#e4ff58" stroke-width="5"/>
      <path d="M126 81H133L128 86H121" fill="#224573"/>
      <path d="M91 125L86 141L105 143" fill="#779ec2"/>
      <g transform="translate(178 122) rotate(13)">
        <path d="M0 11V-19L-10 -34M0 -19L10 -34" stroke="#e7ff58" stroke-width="3" fill="none"/>
        <ellipse cy="-51" rx="15" ry="22" fill="url(#strings)" stroke="#dfff42" stroke-width="4"/>
        <path d="M0 -10V12" stroke="white" stroke-width="6"/>
      </g>
      <path d="M163 117L160 126M65 132L55 128" stroke="#effaff" stroke-width="7"/>
      <circle cx="177" cy="122" r="7" fill="#bc7956"/>
      <g stroke="#0c253a" stroke-width="2" fill="#dcff39">
        <circle cx="88" cy="76" r="5"/><circle cx="138" cy="76" r="5"/>
        <circle cx="94" cy="142" r="5"/><circle cx="132" cy="142" r="5"/>
        <circle cx="177" cy="122" r="5"/>
      </g>
    </g>
  </svg>`
}

const help = document.createElement('dialog')
help.id = 'calibrationHelp'
help.setAttribute('aria-labelledby', 'helpTitle')
document.body.append(help)

export function showCalibrationHelp({ hand, free, next, gesture }) {
  help.innerHTML = `
    <form method="dialog"><button class="close" aria-label="Close calibration help">${icon('X')}</button></form>
    <div class="eyebrow">Camera setup</div>
    <h2 id="helpTitle">How to calibrate</h2>
    <div class="help-layout">
      ${figure(hand)}
      <ol>
        <li><b>Frame your upper body</b>Allow camera access. Start about 2 m (6 ft) away. Face the lens in good light with your head and hips in view.</li>
        <li><b>Show your ${hand} wrist</b>Hold your racket hand away from your waist. Watch for three green checks.</li>
        <li><b>Hold still for one second</b>Stand centered as the bar fills. No swing needed. Once ready, press <strong>${next}</strong>${gesture ? ` or hold your ${free} hand above your shoulder` : ''}.</li>
      </ol>
    </div>
    <p class="trouble"><b>Still waiting?</b> Check the cue below the video. Step back if your hips are cut off. Restart the camera if the picture freezes.</p>
    <form method="dialog"><button class="primary" autofocus>Got it ${icon('Check')}</button></form>`
  help.showModal()
  help.scrollTop = 0
}

export function calibrationView(hand) {
  return `<div class="preview">
    <div id="monitor"></div>
    <div class="checks">
      ${[
        ['shoulders', 'Shoulders'],
        ['hips', 'Hips'],
        ['wrist', (hand === 'left' ? 'Left' : 'Right') + ' wrist'],
      ]
        .map(([key, label]) => `<span data-check="${key}"><i>${icon('Check')}</i>${label}</span>`)
        .join('')}
    </div>
    <div class="cal-meter" role="progressbar" aria-label="Calibration" aria-valuenow="0"><div></div></div>
    <div id="calibration" role="status" aria-atomic="true">
      <strong id="cue"></strong><p id="cueDetail"></p>
    </div>
  </div>`
}

export const trialCourt = `<div id="trial" hidden><div class="trialCourt"><i id="trialPlayer"></i><i id="trialAim"></i></div><div><strong id="trialResult">Try a compact swing</strong><small>White is you · Cyan is your aim</small></div></div>`
