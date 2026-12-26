// Short, locally synthesized effects. Bounce and racket each have a damped
// low body, a much shorter contact transient and quiet wall reflections.
let audio
export function playSound(type) {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    scheduleSound(audio, type, audio.currentTime)
  } catch {
    // Sound may be unavailable in privacy mode.
  }
}

export function scheduleSound(context, type, start) {
  if (['hit', 'return', 'bounce'].includes(type)) {
    const bounce = type === 'bounce',
      far = type === 'return'
    const rate = context.sampleRate
    const sample = context.createBuffer(1, Math.floor(rate * 0.22), rate)
    const v = sample.getChannelData(0)
    const pitch = (bounce ? 158 : 224) * (1 + (Math.random() - 0.5) * 0.11)
    const radians = 2 * Math.PI
    let filtered = 0
    for (let i = 0; i < v.length; i++) {
      const t = i / rate
      const rnd = Math.random() * 2 - 1
      filtered += (rnd - filtered) * (bounce ? 0.17 : 0.38)
      const transient = (bounce ? 0.39 : 0.67) * filtered * Math.exp(-t * 135)
      const felt = (rnd - filtered) * (bounce ? 0.087 : 0.31) * Math.exp(-t * 213)
      const hollow =
        Math.sin(radians * pitch * (t + 0.0016 * (1 - Math.exp(-t * 345)))) * 0.46 * Math.exp(-t * 46)
      const resonance = Math.sin(t * radians * pitch * 2.39) * 0.17 * Math.exp(-t * 59)
      const strings = bounce ? 0 : Math.sin(t * radians * pitch * 3.13) * 0.11 * Math.exp(-t * 34)
      v[i] = Math.min(1, t * 2800) * (transient + felt + hollow + resonance + strings)
    }
    const gain = bounce ? 0.29 : far ? 0.36 : 0.7
    for (const [delay, level] of [
      [0, 1],
      [0.051, 0.15],
      [0.086, 0.081],
      [0.135, 0.045],
    ]) {
      const source = context.createBufferSource(),
        node = context.createGain()
      source.buffer = sample
      node.gain.value = gain * level
      source.connect(node).connect(context.destination)
      source.start(start + delay)
    }
    return
  }
  const tone = context.createOscillator(),
    gain = context.createGain()
  const [pitch, end, volume, length] = {
    click: [680, 410, 0.052, 0.045],
    win: [390, 700, 0.072, 0.16],
    loss: [245, 156, 0.062, 0.17],
  }[type]
  tone.frequency.setValueAtTime(pitch, start)
  tone.frequency.exponentialRampToValueAtTime(end, start + length)
  gain.gain.setValueAtTime(volume, start)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  tone.connect(gain).connect(context.destination)
  tone.start(start)
  tone.stop(start + length)
}
