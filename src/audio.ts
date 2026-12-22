import type { Sound } from './world'

let ctx: AudioContext | undefined
let noise: AudioBuffer | undefined
export let muted = false
export const setMuted = (m: boolean) => { muted = m }

/** Browsers only allow audio after a user gesture. */
export function unlock() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
}

function tone(from: number, to: number, dur: number, type: OscillatorType = 'triangle', vol = 0.15, delay = 0) {
  if (!ctx) return
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  gain.gain.setValueAtTime(vol, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + dur)
}

function scratch(freq: number, dur: number, vol = 0.2, delay = 0) {
  if (!ctx) return
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const t = ctx.currentTime + delay
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  src.buffer = noise
  filter.type = 'bandpass'
  filter.frequency.value = freq
  gain.gain.setValueAtTime(vol, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(filter).connect(gain).connect(ctx.destination)
  src.start(t, Math.random() * 0.5, dur)
}

// C major, from low to high: the footsteps of level 17 play a tune.
const SCALE = [131, 165, 196, 220, 262, 294, 330, 392, 440, 523, 587, 659, 784, 880]

const sounds: Record<Exclude<Sound, `note${number}`>, () => void> = {
  tick: () => tone(880, 700, 0.05, 'square', 0.05),
  jump: () => tone(240, 520, 0.12),
  land: () => scratch(300, 0.05, 0.12),
  die: () => { tone(420, 70, 0.4, 'sawtooth', 0.09); scratch(900, 0.18, 0.3) },
  win: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.14, i * 0.09)),
  scribble: () => [0, 0.06, 0.12].forEach((d) => scratch(2600, 0.06, 0.3, d)),
  erase: () => [0, 0.1, 0.2].forEach((d) => scratch(900, 0.1, 0.3, d)),
  thud: () => { tone(130, 45, 0.18, 'sine', 0.35); scratch(250, 0.08, 0.3) },
  run: () => [0, 1, 2, 3, 4, 5].forEach((i) => tone(500 + (i % 2) * 160, 400, 0.05, 'square', 0.04, i * 0.09)),
  // Heard on every jump in level 22, so it has to stay gentle: two soft toy-piano notes.
  shout: () => { tone(392, 388, 0.14, 'sine', 0.08); tone(523, 518, 0.22, 'sine', 0.07, 0.09) },
  boing: () => tone(160, 420, 0.22, 'sine', 0.12),
  flag: () => tone(660, 990, 0.2),
  flip: () => { tone(120, 700, 0.6, 'sine', 0.15); scratch(1400, 0.6, 0.18) },
}
export function playSound(s: Sound) {
  if (muted) return
  if (s.startsWith('note')) {
    const i = Number(s.slice(4))
    const f = SCALE[Math.min(i, SCALE.length - 1)]!
    // The first notes are the beat, and have to be heard over the footsteps.
    tone(f, f, i < 4 ? 0.3 : 0.18, 'triangle', i < 4 ? 0.25 : 0.09)
  } else sounds[s as keyof typeof sounds]()
}
