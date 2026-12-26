// Camera coordinates here are mirrored, just like the preview.
const visible = (p) => p?.visibility >= 0.38 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1

export function inspectPose(points, hand, w, h, calibrated = false) {
  const has = (i) => visible(points?.[i])
  const shoulders = has(11) && has(12)
  const hips = has(23) && has(24)
  const wrist = has(hand === 'right' ? 16 : 15)
  const checks = { shoulders, hips, wrist }
  const problem = (issue) => ({ checks, issue })
  if (!points?.[11] || !points[12] || !points[23] || !points[24]) return problem('missing')
  const width = Math.abs(points[11].x - points[12].x) * w
  if (!shoulders || !hips) {
    if (width > w * 0.37 || (shoulders && (points[23].y > 0.98 || points[24].y > 0.98)))
      return problem('close')
    return problem(shoulders ? 'hips' : 'shoulders')
  }
  const chest = (points[11].x + points[12].x) / 2
  const pelvis = (points[23].x + points[24].x) / 2
  const mid = (1 - (chest + pelvis) / 2) * w
  const torso = Math.hypot(
    ((points[23].y + points[24].y - points[11].y - points[12].y) * h) / 2,
    (chest - pelvis) * w,
  )
  if (!calibrated) {
    if (mid < w * 0.3) return problem('right')
    if (mid > w * 0.7) return problem('left')
    if (torso < 20 || (width < 18 && torso < 34)) return problem('far')
    if (width < 18 || width < 0.26 * torso) return problem('turn')
  }
  if (!wrist) return problem('wrist')
  return { checks, mid, width, torso }
}

// Advance on good frames. A missed landmark pauses the hold
// instead of throwing away otherwise useful measurements.
export class SteadyPose {
  constructor() {
    this.samples = []
    this.elapsed = 0
    this.progress = 0
  }

  observe(pose, now) {
    const last = this.samples.at(-1)
    if (last && now - last.time > (this.interrupted || pose.issue ? 650 : 1800)) {
      this.samples = []
      this.elapsed = 0
      this.progress = 0
    }
    const first = this.samples[0]
    if (pose.issue) {
      this.interrupted = true
      return
    }
    if (
      first &&
      (Math.abs(pose.mid - first.mid) > Math.max(6, first.width * 0.22) ||
        Math.abs(pose.torso - first.torso) > first.torso * 0.26)
    ) {
      this.samples = []
      this.elapsed = 0
    } else if (first) {
      this.elapsed += Math.min(this.interrupted ? 65 : 350, now - last.time)
    }
    this.interrupted = false
    this.samples.push({ ...pose, time: now })
    this.progress = Math.min(1, this.elapsed / 1000)
    if (this.progress < 1) return
    const average = (key) => this.samples.reduce((sum, item) => sum + item[key], 0) / this.samples.length
    return { center: average('mid'), scale: average('width'), rest: average('torso') }
  }
}
