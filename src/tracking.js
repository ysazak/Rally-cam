import { Motion, locateRacket, bodyControls, handTarget } from './motion.js'
import { clamp, homeZ } from './tennis.js'
import { inspectPose, SteadyPose } from './calibration.js'

let modelPromise
function getModel() {
  if (!modelPromise)
    modelPromise = import('@mediapipe/tasks-vision')
      .then(async ({ FilesetResolver, PoseLandmarker }) => {
        const vision = await FilesetResolver.forVisionTasks('/wasm')
        return PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: '/models/pose_landmarker_lite.task', delegate: 'CPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
        })
      })
      .catch((err) => {
        modelPromise = null
        throw err
      })
  return modelPromise
}
export class Tracker {
  constructor(box, change, stroke) {
    this.box = box
    this.video = box.querySelector('video')
    this.overlay = box.querySelector('canvas')
    this.info = box.querySelector('#trackInfo')
    this.buffer = document.createElement('canvas')
    this.ctx = this.buffer.getContext('2d', { willReadFrequently: true })
    this.update = change
    this.stroke = stroke
    this.token = 0
    this.active = false
    this.recenter()
  }
  recenter() {
    this.raised = 0
    this.lastSeen = -Infinity
    this.motion = new Motion()
    this.hold = new SteadyPose()
    this.issue = 'missing'
    this.checks = {}
    this.visible = false
    this.overlay.getContext('2d').clearRect(0, 0, this.overlay.width, this.overlay.height)
    this.ready = false
    this.position = 0
    this.depth = homeZ
    this.target = null
    this.pose = null
  }
  async start(hand, onStream) {
    this.stop()
    this.hand = hand
    const token = this.token
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } },
      audio: false,
    })
    if (this.token !== token) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    onStream?.()
    const video = this.video
    video.srcObject = stream
    const [model] = await Promise.all([getModel(), video.play()])
    if (this.token !== token) return
    this.model = model
    const aspect = video.videoWidth / video.videoHeight
    this.box.style.aspectRatio = aspect
    this.box.style.setProperty('--video-aspect', String(aspect))
    this.buffer.width = this.overlay.width = 384
    this.buffer.height = this.overlay.height = Math.round(384 / aspect)
    this.active = true
    this.lastFrame = -1
    this.lastTime = performance.now() - 50
    this.failure = null
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (this.token !== token) return
      this.fail('disconnected')
    })
    this.loop()
  }
  loop = () => {
    if (!this.active) return
    const video = this.video
    const now = performance.now()
    if (video.readyState >= 2 && video.currentTime !== this.lastFrame && now - (this.lastTime || 0) > 42) {
      this.lastFrame = video.currentTime
      this.lastTime = now
      try {
        this.stalled = false
        const res = this.model.detectForVideo(video, now)
        this.process(res.landmarks[0], now)
      } catch (error) {
        console.warn(error)
        modelPromise = null
        this.fail('unavailable')
        return
      }
    } else if (now - this.lastTime > 1800) {
      // Moving a video between the setup dialog and court can pause playback.
      if (!this.stalled) {
        this.stalled = true
        if (video.paused) video.play().catch(() => {})
        this.lost('frozen')
      }
    } else if (now - this.lastTime > 600 && this.visible) this.lost('missing')
    if (!this.failure) this.frame = requestAnimationFrame(this.loop)
  }
  fail(issue) {
    this.failure = issue
    cancelAnimationFrame(this.frame)
    this.lost(issue)
  }
  lost(issue, checks = {}) {
    this.issue = issue
    this.checks = checks
    this.visible = false
    this.raised = 0
    this.overlay.getContext('2d').clearRect(0, 0, this.overlay.width, this.overlay.height)
    this.pose = null
    this.target = null
    this.motion.history = []
    this.info.textContent = this.failure || issue === 'frozen' ? 'Camera interrupted' : 'Looking for player'
    this.update(this.ready ? 0 : this.hold.progress, 0)
  }
  process(landmarks, now) {
    const w = this.buffer.width,
      h = this.buffer.height
    const overlay = this.overlay.getContext('2d')
    const right = this.hand === 'right',
      wi = right ? 16 : 15,
      ei = wi - 2
    const frame = inspectPose(landmarks, this.hand, w, h, this.ready)
    const baseline = !this.ready && this.hold.observe(frame, now)
    if (frame.issue) {
      // Ignore a momentary dropout visually. Never infer a swing or a
      // hands-free start across the gap.
      this.raised = 0
      this.motion.history = []
      if (now - this.lastSeen < 160) return
      return this.lost(frame.issue, frame.checks)
    }
    overlay.clearRect(0, 0, w, h)
    this.lastSeen = now
    this.issue = null
    this.checks = frame.checks
    this.visible = true
    const p = landmarks.map((l) => ({ x: (1 - l.x) * w, y: l.y * h, z: l.z * w }))
    const chest = (p[11].x + p[12].x) / 2,
      hips = (p[23].x + p[24].x) / 2
    const { mid, width, torso } = frame
    const top = (p[11].y + p[12].y) / 2
    if (baseline) {
      Object.assign(this, baseline)
      this.ready = true
    }
    const span = this.ready ? this.scale : width
    const wrist = p[wi],
      elbow = p[ei]
    const ctx = this.ctx
    ctx.setTransform(-1, 0, 0, 1, w, 0)
    ctx.drawImage(this.video, 0, 0, w, h)
    const tip = this.ready && locateRacket(ctx.getImageData(0, 0, w, h), wrist, elbow, span)
    const norm = (q) => ({
      x: (q.x - mid) / span,
      y: (q.y - top) / span,
      z: (q.z - (p[11].z + p[12].z) / 2) / span,
      kind: q.kind,
    })
    const free = right ? 15 : 16
    if (this.ready) {
      const { position, depth } = bodyControls(mid, torso, this.center, span, this.rest, this.compact)
      // When the player coils, a single-view estimate of torso depth can
      // change abruptly. Keep the last reliable reading through the stroke.
      const facing = (p[12].x - p[11].x) / span
      const freeToMove = now - this.motion.lastSwing > 285
      if (freeToMove) this.position += 0.42 * (position - this.position)
      if (freeToMove && facing > 0.68) this.depth += 0.22 * (depth - this.depth)
      const aim =
        freeToMove && facing > 0.66 && landmarks[free].visibility > 0.6 ? handTarget(norm(p[free])) : null
      if (aim && this.target) {
        this.target.aim += 0.34 * (aim.aim - this.target.aim)
        this.target.depth += 0.34 * (aim.depth - this.target.depth)
      } else this.target = aim
      this.pose = {
        span: (p[12].x - p[11].x) / span,
        ...norm(wrist),
        free: landmarks[free].visibility > 0.6 ? norm(p[free]) : null,
        tip: tip ? norm(tip) : null,
        lean: clamp((chest - hips) / span, -0.5, 0.5),
      }
      const swing = this.motion.observe(this.pose, right ? 1 : -1, now)
      if (swing) this.stroke(swing)
    }
    overlay.strokeStyle = '#dcff39'
    overlay.fillStyle = '#dcff39'
    overlay.lineWidth = 1.6
    const draw = (a, b) => {
      overlay.beginPath()
      overlay.moveTo(a.x, a.y)
      overlay.lineTo(b.x, b.y)
      overlay.stroke()
    }
    for (const [a, b] of [
      [11, 12],
      [12, 24],
      [24, 23],
      [23, 11],
      [11, 13],
      [13, 15],
      [12, 14],
      [14, 16],
    ])
      draw(p[a], p[b])
    for (const i of [11, 12, 13, 14, 15, 16, 23, 24]) {
      overlay.beginPath()
      overlay.arc(p[i].x, p[i].y, 2.4, 0, Math.PI * 2)
      overlay.fill()
    }
    if (tip) {
      overlay.strokeStyle = '#ff62a8'
      draw(wrist, tip)
      overlay.beginPath()
      overlay.arc(tip.x, tip.y, 5, 0, Math.PI * 2)
      overlay.stroke()
    }
    this.info.textContent = tip ? tip.kind + ' tracked' : 'Wrist tracking'
    if (this.ready && this.target && this.aiming === 'hand') {
      overlay.strokeStyle = '#4cf7ff'
      overlay.beginPath()
      overlay.arc(p[free].x, p[free].y, 7, 0, Math.PI * 2)
      overlay.stroke()
    }
    if (this.ready && landmarks[free].visibility > 0.6 && p[free].y < top - 0.48 * span) {
      this.raised ||= now
    } else this.raised = 0
    this.update(this.hold.progress, this.raised ? Math.min(1, (now - this.raised) / 1250) : 0)
  }
  stop() {
    ++this.token
    cancelAnimationFrame(this.frame)
    this.video.srcObject?.getTracks().forEach((t) => t.stop())
    this.video.srcObject = null
    this.active = false
    this.failure = null
    this.stalled = false
    this.visible = false
    this.recenter()
  }
}
