// Game simulation. No DOM in here, so tests can play the levels headlessly.
export const W = 960
export const H = 540
export const FLOOR = 420
export const STEP = 1 / 120

const RUN = 260
const GRAVITY = 2000
const JUMP = 680
const JUMP_CUT = 250
const COYOTE = 0.08
const BUFFER = 0.1

export interface Rect { x: number; y: number; w: number; h: number }
export interface Input { left: boolean; right: boolean; jump: boolean }
export interface Solid extends Rect { kind: 'ground' | 'box' | 'counter' | 'title' | 'ledge' | 'bar' | 'body' | 'tile' | 'clause' | 'word' | 'sketch'; oneWay?: boolean; label?: string }
/** x/w is the footprint, y the base line; `grow` runs from 0 (hidden) to 1. */
export interface Spikes { x: number; y: number; w: number; h: number; grow: number }
export interface Door {
  x: number; lift: number; label?: string
  bites: boolean; running: boolean; locked: boolean
  /** 0 = standing, 1 = lying flat on its left side. */
  fall: number
}
export interface Pencil { x: number; tip: number; pen?: boolean; shaking?: boolean; tilt?: number; note?: boolean }
export interface Pose { x: number; y: number; vx: number; face: number; stride: number; grounded: boolean }
export interface PauseButton { x: number; y: number; pressed: boolean }
/** A footprint, or the dust of a landing. */
export interface Print { x: number; y: number; at: number; dust: boolean }
export interface Boulder { x: number; y: number; r: number }
export interface Chain { x: number; broken: boolean }
export interface Note { text: string; x: number; y: number; at: number; size: number; flipped: boolean }
export interface Sign { x: number; text: string }
export interface Flag { x: number; touched: boolean }
export interface Tool { kind: 'eraser' | 'pencil'; x0: number; x1: number; y: number; at: number; dur: number }
/** The helpful second figure of level 14. */
export interface Buddy extends Pose { vy: number; stop: number; say: string }
/** The artist himself, running through level 20. */
export interface Runner extends Pose { vy: number }
export interface Caption { text: string; x: number; y: number; size: number }
export interface Box { x: number; y: number; w: number; h: number; label: string; checked: boolean }
export interface Letter extends Rect { ch: string }
/** Something Yvette shouts. It hangs over the page until the next one. */
export interface Shout { text: string; at: number; quiet: boolean; x: number }
/** A shouted word that comes down on the page. */
export interface Word extends Rect { text: string }
export type Outfit = 'tutu' | 'clown' | 'dress'
export type Paper = 'crayon' | 'grid' | 'squared' | 'staves' | 'contract' | 'comic' | 'blank'
export type Sound = `note${number}` | 'shout' | 'boing' | 'tick' | 'jump' | 'land' | 'die' | 'win' | 'scribble' | 'erase' | 'thud' | 'run' | 'flag' | 'flip'

/** What the artist remembers between attempts at one level. */
export interface Memory { deaths: number; flags: Set<string>; spawnX?: number; trace?: Pose[]; cause?: string; fan?: Pose[]; round?: number }
export const newMemory = (): Memory => ({ deaths: 0, flags: new Set() })

export interface Level {
  name: string
  /** Margin note per attempt; the last one repeats. */
  taunts: string[]
  /** Where the opening note is centred, if the middle is taken. */
  noteX?: number
  noteY?: number
  noteSize?: number
  /** Ignore keys that are still held from before the attempt. */
  freshKeys?: boolean
  paper?: Paper
  setup(w: World): void
  update(w: World): void
}

export const DOOR_W = 40
export const DOOR_H = 64
export const PENCIL_W = 44
export const BODY_MARGIN = 18

export const hits = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

export class World {
  t = 0
  status: 'play' | 'dead' | 'won' = 'play'
  cause = ''
  player = { x: 70, y: FLOOR - 46, w: 20, h: 46, vx: 0, vy: 0, grounded: true, face: 1, stride: 0 }
  solids: Solid[] = []
  spikes: Spikes[] = []
  doors: Door[] = []
  pencils: Pencil[] = []
  notes: Note[] = []
  signs: Sign[] = []
  flag?: Flag
  tools: Tool[] = []
  sounds: Sound[] = []
  hud = { deaths: true, title: true }
  fallingTitle?: Rect
  flipped = false
  /** True from the first key press on: timers that punish waiting start here. */
  moved = false
  /** Player hangs in the air, unable to do anything. */
  held = false
  invisible = false
  buttons: PauseButton[] = []
  overlay = ''
  prints: Print[] = []
  walker?: { x: number; dir: number }
  trace: Pose[] = []
  ghost?: Pose
  bar?: Rect & { progress: number; label: string }
  boulder?: Boulder
  coin?: { x: number; y: number }
  chains: Chain[] = []
  debris?: Pencil
  /** Deaths charged without dying. */
  fine = 0
  /** Scratch numbers for level scripts. */
  vars: Record<string, number> = {}
  /** Levels wider than the page scroll. */
  width = W
  speed = RUN
  /** Jumps left, if they are limited. */
  ink?: number
  coffee?: { x: number }
  /** Everything left of this has been torn off the page. */
  tear?: number
  buddy?: Buddy
  letters: Letter[] = []
  confetti = false
  /** A text flying to the death counter. */
  floater?: { text: string; x: number; y: number; at: number }
  loadingLedge?: Rect & { progress: number; label: string }
  /** The pen, handed over; and the door the player draws with it. */
  gift?: { x: number; tip: number }
  sketch?: { x: number; strokes: number }
  captions: Caption[] = []
  boxes: Box[] = []
  banana?: { x: number }
  umbrella?: { x: number; y: number }
  /** Slipped on something: no control until the end. */
  sliding = false
  anvil?: Rect
  /** The last comic panel: always shows how the current run will end. */
  prophecy?: { umbrella: boolean; banana: boolean }
  runner?: Runner
  shouted?: Shout
  words: Word[] = []
  flowers: { x: number }[] = []
  sun?: { x: number; y: number; r: number }
  rainbow?: { x: number }
  outfit?: Outfit
  /** Jumps so far in this attempt. */
  jumps = 0
  fallGravity = GRAVITY
  fallSpeed = 1100
  /** 1 = normal shoes, near 0 = soap. */
  grip = 1
  pet?: Pose
  /** Page cut into equal strips: strip i is glued into place strips[i]. Only looks different. */
  strips?: number[]
  /** 0 = daylight, 1 = only the torch. */
  dark = 0
  /** The player's eraser in level 20: aim, and whether it is used up. */
  eraser?: { x: number; w: number; used: boolean }
  input: Input = { left: false, right: false, jump: false }
  /** True for the one step in which jump goes down. */
  pressed = false

  private coyote = 0
  private buffer = 0
  private released = false
  private bouncing = false
  private jumpWasDown = true // a key held through a restart must not jump
  private fired = new Set<string>()
  private tweens: { start: number; dur: number; fn: (k: number) => void }[] = []

  constructor(readonly level: Level, readonly mem: Memory = newMemory()) {
    if (mem.spawnX !== undefined) this.player.x = mem.spawnX
    level.setup(this)
    const taunt = level.taunts[Math.min(mem.deaths, level.taunts.length - 1)]
    if (taunt) this.note(taunt, level.noteX ?? W / 2, level.noteY ?? 130, level.noteSize)
  }

  // ---- helpers for level scripts ----
  get right() { return this.player.x + this.player.w }
  get camera() { return Math.max(0, Math.min(this.width - W, this.player.x - 330)) }
  get airborne() { return !this.player.grounded }

  ground(x0: number, x1: number) {
    this.solids.push({ kind: 'ground', x: x0, y: FLOOR, w: x1 - x0, h: H - FLOOR })
  }
  door(x: number, opts: Partial<Door> = {}): Door {
    const d = { x, lift: 0, bites: false, running: false, locked: false, fall: 0, ...opts }
    this.doors.push(d)
    return d
  }
  /** Run `fn` the first time `cond` holds in this attempt. */
  once(key: string, cond: boolean, fn: () => void) {
    if (!cond || this.fired.has(key)) return
    this.fired.add(key)
    fn()
  }
  has(key: string) { return this.fired.has(key) }
  tween(dur: number, fn: (k: number) => void, delay = 0) {
    this.tweens.push({ start: this.t + delay, dur, fn })
  }
  after(delay: number, fn: () => void) { this.tween(0, fn, delay) }

  note(text: string, x: number, y: number, size = 34) {
    // One remark at a time: overlapping handwriting is unreadable.
    this.notes = [{ text, x, y, size, at: this.t, flipped: this.flipped }]
  }
  cut(x0: number, x1: number) {
    this.solids = this.solids.flatMap((s) => {
      if (s.kind !== 'ground' || s.x >= x1 || s.x + s.w <= x0) return [s]
      const parts: Solid[] = []
      if (s.x < x0) parts.push({ ...s, w: x0 - s.x })
      if (s.x + s.w > x1) parts.push({ ...s, x: x1, w: s.x + s.w - x1 })
      return parts
    })
  }
  erase(x0: number, x1: number) {
    this.cut(x0, x1)
    this.tools.push({ kind: 'eraser', x0, x1, y: FLOOR + 14, at: this.t, dur: 0.3 })
    this.sounds.push('erase')
  }
  drawSpikes(x: number, w: number, dur = 0.12) {
    const s: Spikes = { x, y: FLOOR, w, h: 32, grow: 0 }
    this.spikes.push(s)
    this.tween(dur, (k) => { s.grow = k })
    this.tools.push({ kind: 'pencil', x0: x, x1: x + w, y: FLOOR - 20, at: this.t, dur: 0.25 })
    this.sounds.push('scribble')
  }
  stab(x: number, delay = 0) {
    const p: Pencil = { x, tip: -80 }
    this.after(delay, () => { this.pencils.push(p) })
    this.tween(0.18, (k) => { p.tip = -80 + (FLOOR + 80) * k * k }, delay)
    this.after(delay + 0.18, () => this.sounds.push('thud'))
    this.tween(0.25, (k) => { p.tip = FLOOR - (FLOOR + 80) * k }, delay + 0.68)
  }
  shout(text: string, quiet = false, x = W / 2) {
    this.shouted = { text, at: this.t, quiet, x }
    if (!quiet) this.sounds.push('shout')
  }
  /** Shout a word that flattens whatever is below, and stays as an obstacle. */
  dropWord(text: string, x: number, w: number, dur: number) {
    const word: Word = { text, x, y: 40, w, h: 60 }
    this.words.push(word)
    this.sounds.push('shout')
    this.tween(dur, (k) => { word.y = 40 + (FLOOR - 100) * k * k })
    this.after(dur, () => {
      this.words = this.words.filter((q) => q !== word)
      this.solids.push({ kind: 'word', x, y: FLOOR - 60, w, h: 60, label: text })
      this.sounds.push('thud')
    })
  }
  /** Take the ground away so suddenly that no late jump helps. */
  drop() { this.coyote = this.buffer = 0; this.player.grounded = false }
  /** The attempt failed, but nobody died. */
  retry(cause: string) {
    if (this.status !== 'play') return
    this.status = 'dead'
    this.cause = cause
    this.mem.deaths++
  }
  win() {
    if (this.status !== 'play') return
    this.status = 'won'
    this.sounds.push('win')
  }
  charge(n: number, x: number, y: number) {
    this.fine += n
    this.floater = { text: `+${n}`, x, y, at: this.t }
  }
  kill(cause: string) {
    if (this.status !== 'play') return
    this.status = 'dead'
    this.cause = cause
    this.mem.deaths++
    this.mem.trace = this.trace
    this.mem.cause = cause
    this.sounds.push('die')
  }

  // ---- simulation ----
  step(input: Input) {
    this.t += STEP
    const due = this.tweens
    this.tweens = []
    for (const tw of due) {
      if (this.t < tw.start) { this.tweens.push(tw); continue }
      const k = tw.dur ? Math.min(1, (this.t - tw.start) / tw.dur) : 1
      tw.fn(k)
      if (k < 1) this.tweens.push(tw)
    }
    if (this.status !== 'play') return
    if (!input.left && !input.right && !input.jump) this.released = true
    if (this.level.freshKeys && !this.released) input = { left: false, right: false, jump: false }
    this.pressed = input.jump && !this.input.jump && this.released
    this.input = { ...input }
    this.moved ||= input.left || input.right || input.jump
    if (!this.held) this.movePlayer(input)
    if (this.moved) {
      const { x, y, vx, face, stride, grounded } = this.player
      this.trace.push({ x, y, vx, face, stride, grounded })
    }
    this.level.update(this)
    this.checkContacts()
  }

  private movePlayer(input: Input) {
    const p = this.player
    if (this.sliding) { input = { left: false, right: true, jump: false }; p.vx = this.speed }
    const dir = Number(input.right) - Number(input.left)
    const rate = (dir === 0 ? 3200 : 2600) * this.grip * STEP
    const target = dir * this.speed
    p.vx = p.vx < target ? Math.min(target, p.vx + rate) : Math.max(target, p.vx - rate)
    if (dir) p.face = dir

    this.buffer = input.jump && !this.jumpWasDown ? BUFFER : this.buffer - STEP
    this.coyote = p.grounded ? COYOTE : this.coyote - STEP
    this.jumpWasDown = input.jump
    if (this.buffer > 0 && this.coyote > 0 && this.ink !== 0) {
      if (this.ink) this.ink--
      p.vy = -JUMP
      this.jumps++
      this.buffer = this.coyote = 0
      this.sounds.push('jump')
    }
    if (!input.jump && p.vy < -JUMP_CUT && !this.bouncing) p.vy = -JUMP_CUT
    if (p.vy >= 0) this.bouncing = false
    p.vy = Math.min(this.fallSpeed, p.vy + (p.vy > 0 ? this.fallGravity : GRAVITY) * STEP)

    p.x = Math.max(0, Math.min(this.width - p.w, p.x + p.vx * STEP))
    for (const s of this.solids) {
      if (s.oneWay || !hits(p, s)) continue
      p.x = p.x + p.w / 2 < s.x + s.w / 2 ? s.x - p.w : s.x + s.w
      p.vx = 0
    }

    const wasGrounded = p.grounded
    const feet = p.y + p.h
    p.y += p.vy * STEP
    p.grounded = false
    for (const s of this.solids) {
      if (!hits(p, s)) continue
      if (p.vy >= 0 && feet <= s.y + 1) {
        p.y = s.y - p.h
        p.vy = 0
        p.grounded = true
      } else if (!s.oneWay && p.vy < 0) {
        p.y = s.y + s.h
        p.vy = 0
      }
    }
    if (p.grounded && !wasGrounded) this.sounds.push('land')
    if (p.grounded) p.stride += Math.abs(p.vx) * STEP
  }

  /** Launch the player; letting go of jump does not shorten this one. */
  bounce(vy: number) {
    this.player.vy = -vy
    this.player.grounded = false
    this.bouncing = true
    this.coyote = this.buffer = 0
    this.sounds.push('boing')
  }

  private checkContacts() {
    const p = this.player
    for (const q of this.words) if (hits(p, q)) this.kill('word')
    if (this.sun) {
      const { x, y, r } = this.sun
      if (hits(p, { x: x - r * 0.8, y: y - r * 0.8, w: r * 1.6, h: r * 1.6 })) this.kill('sun')
    }
    for (const s of this.spikes) {
      // Slightly forgiving: only the inner part of the spikes is deadly.
      const h = s.h * s.grow - 6
      if (h > 0 && hits(p, { x: s.x + 4, y: s.y - h, w: s.w - 8, h })) this.kill('spikes')
    }
    for (const c of this.pencils) {
      if (c.tip > 0 && hits(p, { x: c.x + 5, y: -100, w: PENCIL_W - 10, h: c.tip + 100 })) this.kill('pencil')
    }
    if (this.fallingTitle && hits(p, this.fallingTitle)) this.kill('title')
    if (this.ghost && hits(p, { ...this.ghost, w: p.w, h: p.h })) this.kill('ghost')
    if (this.walker && hits(p, { x: this.walker.x + 2, y: FLOOR - 44, w: 16, h: 44 })) this.kill('stranger')
    if (this.boulder) {
      const { x, y, r } = this.boulder
      if (hits(p, { x: x - r * 0.75, y: y - r * 0.8, w: r * 1.5, h: r * 1.6 })) this.kill('boulder')
    }
    if (this.anvil && hits(p, this.anvil)) this.kill('anvil')
    for (const l of this.letters) if (hits(p, l)) this.kill('letter')
    if (this.tear !== undefined && p.x + p.w / 2 < this.tear) this.kill('torn')
    if (p.y > H + 40) this.kill('fall')

    for (const d of this.doors) {
      if (d.running) continue
      const flat = d.fall > 0
      const box = flat
        ? { x: d.x - DOOR_H, y: FLOOR - 14, w: DOOR_H, h: 14 }
        : { x: d.x + 8, y: FLOOR - DOOR_H - d.lift, w: DOOR_W - 16, h: DOOR_H }
      if (!hits(p, box)) continue
      if (d.locked) continue
      if (d.bites) this.kill('door')
      else if (flat && d.fall < 1) { if (d.fall > 0.5) this.kill('squashed') }
      else this.win()
    }
  }
}
