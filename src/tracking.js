import { Motion, locateRacket, bodyControls, handTarget } from './motion.js'
import { clamp, homeZ } from './tennis.js'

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
    this.motion = new Motion()
    this.stable = []
    this.ready = false
    this.position = 0
    this.depth = homeZ
    this.target = null
    this.pose = null
  }
  async start(hand) {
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
    const video = this.video
    video.srcObject = stream
    const [model] = await Promise.all([getModel(), video.play()])
    if (this.token !== token) return
    this.model = model
    const aspect = video.videoWidth / video.videoHeight
    this.box.style.aspectRatio = aspect
    this.buffer.width = this.overlay.width = 384
    this.buffer.height = this.overlay.height = Math.round(384 / aspect)
    this.active = true
    this.lastFrame = -1
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (this.token !== token) return
      this.lost()
      this.info.textContent = 'Camera disconnected'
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
        const res = this.model.detectForVideo(video, now)
        this.process(res.landmarks[0], now)
      } catch (error) {
        console.warn(error)
        this.lost()
        this.info.textContent = 'Tracking unavailable'
        return
      }
    } else if (now - this.lastTime > 600 && this.visible) this.lost()
    this.frame = requestAnimationFrame(this.loop)
  }
  lost() {
    this.visible = false
    this.raised = 0
    this.stable = []
    this.pose = null
    this.target = null
    this.motion.history = []
    this.info.textContent = 'Looking for player'
    this.update(0)
  }
  process(landmarks, now) {
    const w = this.buffer.width,
      h = this.buffer.height
    const overlay = this.overlay.getContext('2d')
    overlay.clearRect(0, 0, w, h)
    const right = this.hand === 'right',
      wi = right ? 16 : 15,
      ei = wi - 2
    if (
      !landmarks ||
      [0, 11, 12, 23, 24, wi].some(
        (i) =>
          landmarks[i].visibility < 0.44 ||
          landmarks[i].x < 0 ||
          landmarks[i].x > 1 ||
          landmarks[i].y < 0 ||
          landmarks[i].y > 1,
      )
    ) {
      return this.lost()
    }
    const p = landmarks.map((l) => ({ x: (1 - l.x) * w, y: l.y * h, z: l.z * w }))
    const chest = (p[11].x + p[12].x) / 2,
      hips = (p[23].x + p[24].x) / 2
    const mid = (chest + hips) / 2
    const width = Math.abs(p[11].x - p[12].x)
    const top = (p[11].y + p[12].y) / 2
    const torso = Math.hypot((p[23].y + p[24].y) / 2 - top, chest - hips)
    if (!this.ready && (torso < 20 || width < 20 || Math.abs(mid - w / 2) > w * 0.19)) return this.lost()
    this.visible = true
    if (!this.ready) {
      if (this.stable.length && Math.abs(mid - this.stable[0].mid) > width * 0.16) this.stable = []
      this.stable.push({ mid, width, torso, time: now })
      if (this.stable.length >= 6 && now - this.stable[0].time > 1050) {
        this.center = this.stable.reduce((total, x) => total + x.mid, 0) / this.stable.length
        this.scale = this.stable.reduce((total, x) => total + x.width, 0) / this.stable.length
        this.rest = this.stable.reduce((total, x) => total + x.torso, 0) / this.stable.length
        this.ready = true
      }
    }
    const span = this.ready ? this.scale : width
    const wrist = p[wi],
      elbow = p[ei]
    const ctx = this.ctx
    ctx.setTransform(-1, 0, 0, 1, w, 0)
    ctx.drawImage(this.video, 0, 0, w, h)
    const tip = locateRacket(ctx.getImageData(0, 0, w, h), wrist, elbow, span)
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
    this.update(
      this.ready ? 1 : clamp((now - this.stable[0].time) / 1050, 0, 0.98),
      this.raised ? Math.min(1, (now - this.raised) / 1250) : 0,
    )
  }
  stop() {
    ++this.token
    cancelAnimationFrame(this.frame)
    this.video.srcObject?.getTracks().forEach((t) => t.stop())
    this.video.srcObject = null
    this.active = false
    this.visible = false
    this.recenter()
  }
}
