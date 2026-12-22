import { BODY_MARGIN, DOOR_H, DOOR_W, FLOOR, H, PENCIL_W, W, type Door, type Pose, type World } from './world'

const DESK = '#2c5a4c'
const PAPER = '#fbf8ee'
const GRID = '#cfe0ec'
const INK = '#26324f' // the world
const RED = '#cf2e3c' // the artist, and anything that kills
const GREEN = '#2f7d4f'
const PAD = 18
const CRAYONS = ['#d9364a', '#2f7fd0', '#3f9a4d', '#ee8d22', '#9a55c4', '#d6479a']
const LABEL = "'Patrick Hand', cursive"
const SCRAWL = "'Covered By Your Grace', cursive"

export interface Scene {
  world: World
  /** Number on the counter, and how much it is jumping right now (0 to 1). */
  deaths: number
  pulse: number
  levelNumber: number
  /** Where earlier attempts at this level ended. */
  marks: { x: number; y: number }[]
  /** Sheet sliding in from the right: 1 = off screen, 0 = in place. */
  slide: number
  deadFor: number
}

export class Renderer {
  private readonly c: CanvasRenderingContext2D
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)')
  private boil = 0
  private angle = 0
  /** Overrides text colours while drawing on the desk instead of on paper. */
  private tint?: string
  private isNight = false

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!
  }

  draw(s: Scene, dt: number) {
    const { c, canvas } = this
    const w = s.world
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const cw = innerWidth
    const ch = innerHeight
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr)
      canvas.height = Math.round(ch * dpr)
    }
    // Hand-drawn lines "boil": redraw them slightly differently six times a second.
    this.boil = this.calm.matches ? 0 : Math.floor(w.t * 6)
    const goal = w.flipped ? Math.PI : 0
    if (goal === 0 || this.calm.matches) this.angle = goal
    else this.angle += (goal - this.angle) * Math.min(1, dt * 7)

    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.fillStyle = DESK
    c.fillRect(0, 0, cw, ch)

    const top = 36 // room for the buttons
    const scale = Math.min(cw / (W + PAD * 2 + 8), (ch - top - 6) / (H + PAD * 2))
    const sheetH = (H + PAD * 2) * scale
    const free = ch - top - sheetH
    c.translate(cw / 2 + (this.calm.matches ? 0 : s.slide * cw), top + free * (ch > cw ? 0.25 : 0.5) + sheetH / 2)
    c.scale(scale, scale)
    c.rotate(this.angle)
    c.translate(-W / 2, -H / 2)

    this.sheet()
    c.save()
    c.beginPath()
    c.rect(-PAD, -PAD, W + PAD * 2, H + PAD * 2)
    c.clip()
    c.lineCap = c.lineJoin = 'round'

    c.save()
    c.translate(-w.camera, 0)
    if (w.strips) this.shuffled(s, w.strips)
    else this.page(s)
    c.restore()
    this.isNight = w.dark > 0.3
    if (w.dark > 0) this.night(w)
    if (w.confetti) this.confetti(w.t)
    if (w.dark > 0.3) this.tint = PAPER
    this.hud(s)
    this.tint = undefined
    if (w.overlay) this.text(w.overlay, W / 2, 200, 54)
    if (w.dark > 0.3) this.tint = '#ffb3ba'
    for (const n of w.notes) this.note(n.text, n.x, n.y, n.size, w.t - n.at, n.flipped)
    this.tint = undefined
    if (w.tear !== undefined) {
      // Dark ink is unreadable where the page is gone: write that part again in light.
      c.save()
      this.tearPath(w.tear - w.camera)
      c.fillStyle = DESK
      c.fill()
      c.clip()
      this.tint = PAPER
      this.hud(s)
      for (const n of w.notes) this.note(n.text, n.x, n.y, n.size, w.t - n.at, n.flipped)
      this.tint = undefined
      c.restore()
    }
    if (w.floater) this.floater(w.floater, w)
    if (w.shouted) this.shout(w.shouted, w.t - w.shouted.at)
    c.restore()
  }

  /** Everything drawn on the paper, in level coordinates. */
  private page(s: Scene) {
    const w = s.world
    this.paper(w)
    for (const m of s.marks) this.cross(m.x, Math.min(m.y, H - 14))
    this.ground(w)
    this.plates(s)
    for (const q of w.captions) this.text(q.text, q.x, q.y, q.size)
    for (const b of w.boxes) this.checkbox(b)
    if (w.umbrella) this.umbrella(w.umbrella.x, w.umbrella.y)
    if (w.banana) this.bananaPeel(w.banana.x, FLOOR)
    if (w.prophecy) this.prophecy(w.prophecy)
    for (const sign of w.signs) this.sign(sign.x, sign.text)
    if (w.flag) this.flag(w.flag.x, w.flag.touched)
    for (const q of w.chains) if (!q.broken) this.chain(q.x, w.doors[0]!)
    for (const b of w.buttons) this.pauseButton(b.x, b.y, b.pressed)
    if (w.bar) this.bar(w.bar)
    if (w.loadingLedge) this.bar(w.loadingLedge)
    if (w.coffee) this.mug(w.coffee.x)
    if (w.sketch) this.sketch(w.sketch.x, w.sketch.strokes)
    if (w.coin) this.coin(w.coin.x, w.coin.y)
    if (w.rainbow) this.rainbow(w.rainbow.x)
    for (const f of w.flowers) this.flower(f.x)
    if (w.sun) this.sunShape(w.sun.x, w.sun.y, w.sun.r, true)
    for (const d of w.doors) this.door(d, w)
    for (const q of w.prints) this.print(q.x, q.y, w.t - q.at, q.dust)
    for (const sp of w.spikes) this.spikes(sp.x, sp.y, sp.w, sp.h * sp.grow)
    if (w.fallingTitle) this.plate(w.fallingTitle, `LEVEL ${s.levelNumber}`, RED)
    if (w.boulder) this.boulder(w.boulder)
    for (const p of [...w.pencils, ...(w.debris ? [w.debris] : [])]) {
      const shake = p.shaking && !this.calm.matches ? Math.sin(w.t * 90) * 3 : 0
      if (p.note) this.musicNote(p.x + PENCIL_W / 2, p.tip)
      else this.pencil(p.x + PENCIL_W / 2 + shake, p.tip, PENCIL_W, p.tilt ?? 0, p.pen)
    }
    if (w.anvil) this.anvilShape(w.anvil.x, w.anvil.y, 1)
    if (w.runner) this.figure(w.runner, RED)
    if (w.eraser) this.aim(w.eraser)
    if (w.gift) this.pencil(w.gift.x, w.gift.tip, PENCIL_W, 0, true)
    if (w.ghost) this.figure(w.ghost, RED)
    if (w.buddy) {
      this.figure(w.buddy, GREEN)
      this.text(w.buddy.say, Math.min(w.buddy.x + 10, W - 90), w.buddy.y - 20, 23, GREEN)
    }
    for (const q of w.words) this.word(q, q.text)
    if (w.pet && !(w.status === 'dead' && w.cause === 'fluff' && s.deadFor > 0.15)) this.pet(w.pet)
    if (w.status === 'dead' && w.cause !== 'escaped') this.remains(w, s.deadFor)
    else if (w.status === 'play' && !w.invisible) this.player(w)
    for (const l of w.letters) this.text(l.ch, l.x + l.w / 2, l.y + l.h / 2 + 4, 74, RED, SCRAWL)
    for (const t of w.tools) {
      const k = (w.t - t.at) / t.dur
      if (k > 1) continue
      const x = t.x0 + (t.x1 - t.x0) * k
      if (t.kind === 'pencil') this.pencil(x, t.y + Math.sin(k * 40) * 9, 16, 0.5)
      else this.eraser(x, t.y + Math.sin(k * 30) * 8)
    }
  }

  /** The page in four pieces, glued back in the wrong places. */
  private shuffled(s: Scene, slots: number[]) {
    const { c } = this
    const width = W / slots.length
    const colors = ['#f7c9cf', '#cfe3f5', '#d3ecc9', '#f8e7ae']
    slots.forEach((slot, i) => {
      c.save()
      c.translate((slot - i) * width, 0)
      c.beginPath()
      c.rect(i * width, -PAD, width, H + PAD * 2)
      c.clip()
      this.page(s)
      c.globalAlpha = 0.3
      c.fillStyle = colors[i]!
      c.fillRect(i * width, -PAD, width, H + PAD * 2)
      c.globalAlpha = 1
      this.crayon(String(i + 1), i * width + width / 2, 205, 74, 1, CRAYONS[i])
      c.restore()
    })
    for (let k = 1; k < slots.length; k++) {
      const x = k * width
      this.line(x, -PAD, x, H + PAD, INK, 2, 2.5)
      c.fillStyle = 'rgba(240, 225, 170, .85)'
      for (const y of [150, 330]) c.fillRect(x - 24, y, 48, 17)
    }
  }

  /** Lights out: only the torch around the player, plus whatever Yvette lights up. */
  private night(w: World) {
    const { c } = this
    const x = w.player.x + 10 - w.camera
    const y = w.player.y + 20
    const light = c.createRadialGradient(x, y, 45, x, y, 95)
    light.addColorStop(0, 'rgba(18, 22, 44, 0)')
    light.addColorStop(1, `rgba(18, 22, 44, ${0.97 * w.dark})`)
    c.fillStyle = light
    c.fillRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2)
  }

  /** Big wobbly letters, every one in another colour unless told otherwise. */
  private crayon(text: string, x: number, y: number, size: number, squeeze = 1, color?: string) {
    const { c } = this
    c.font = `${size}px ${LABEL}`
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    let at = -c.measureText(text).width / 2
    ;[...text].forEach((ch, i) => {
      const width = c.measureText(ch).width
      c.save()
      c.translate(x + (at + width / 2) * squeeze, y + this.rnd(i * 7.3) * 1.2 + Math.sin(i * 2.1) * size * 0.05)
      c.scale(squeeze, 1)
      c.rotate(Math.sin(i * 3.7) * 0.12)
      c.strokeStyle = c.fillStyle = color ?? CRAYONS[i % CRAYONS.length]!
      c.lineWidth = size * 0.09
      c.strokeText(ch, -width / 2, 0)
      c.fillText(ch, -width / 2, 0)
      c.restore()
      at += width
    })
  }

  private shout(q: NonNullable<World['shouted']>, age: number) {
    if (!q.text) return
    if (q.quiet) { this.crayon(q.text, W / 2, 120, 30, 1, '#9fb0dc'); return }
    const { c } = this
    const pop = this.calm.matches ? 1 : 1 + 0.5 * Math.max(0, 1 - age * 6)
    c.save()
    c.globalAlpha = age < 2.6 ? 1 : Math.max(0.25, 1 - (age - 2.6))
    this.crayon(q.text, q.x, 112, Math.min(58, 1150 / q.text.length) * pop)
    c.restore()
  }

  private word(r: { x: number; y: number; w: number; h: number }, text: string) {
    const { c } = this
    const size = r.h * 1.15
    c.font = `${size}px ${LABEL}`
    this.crayon(text, r.x + r.w / 2, r.y + r.h / 2 + 3, size, r.w / (c.measureText(text).width + 6))
  }

  private flower(x: number) {
    const { c } = this
    this.line(x, FLOOR, x, FLOOR - 16, '#3f9a4d', 4)
    for (let i = 0; i < 6; i++) {
      c.fillStyle = CRAYONS[i % 2 ? 0 : 4]!
      c.beginPath()
      c.arc(x + Math.cos(i * 1.047) * 9, FLOOR - 24 + Math.sin(i * 1.047) * 9, 6.5, 0, 7)
      c.fill()
    }
    c.fillStyle = '#f0b93a'
    c.beginPath()
    c.arc(x, FLOOR - 24, 6, 0, 7)
    c.fill()
  }

  private sunShape(x: number, y: number, r: number, face: boolean) {
    const { c } = this
    c.fillStyle = '#f6c324'
    c.beginPath()
    c.arc(x, y, r * 0.72, 0, 7)
    c.fill()
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236
      this.line(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82, x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15, '#ee8d22', 4)
    }
    if (!face) return
    c.fillStyle = INK
    for (const side of [-1, 1]) { c.beginPath(); c.arc(x + side * r * 0.25, y - r * 0.1, 3, 0, 7); c.fill() }
    c.strokeStyle = INK
    c.lineWidth = 2.5
    c.beginPath()
    c.arc(x, y + r * 0.05, r * 0.3, 0.3, 2.84)
    c.stroke()
  }

  private rainbow(x: number) {
    const { c } = this
    CRAYONS.slice(0, 5).forEach((color, i) => {
      c.strokeStyle = color
      c.lineWidth = 5
      c.beginPath()
      c.arc(x + 14, FLOOR, 44 - i * 5, Math.PI, 0)
      c.stroke()
    })
  }

  private pet(p: Pose) {
    const { c } = this
    const x = p.x + 10
    const y = p.y + 33
    const s = p.grounded && Math.abs(p.vx) > 20 ? Math.sin(p.stride * 0.12) * 5 : 0
    this.line(x - 6, y + 6, x - 6 + s, y + 13, INK, 2.4, 0.4)
    this.line(x + 6, y + 6, x + 6 - s, y + 13, INK, 2.4, 0.4)
    c.fillStyle = '#e58bb8'
    for (let i = 0; i < 9; i++) {
      c.beginPath()
      c.arc(x + Math.cos(i * 0.7) * 9, y - 2 + Math.sin(i * 0.7) * 8, 5.5, 0, 7)
      c.fill()
    }
    c.beginPath(); c.arc(x, y - 2, 9, 0, 7); c.fill()
    for (const side of [-1, 1]) {
      this.line(x + side * 6, y - 12, x + side * 9, y - 21, '#c7629a', 5, 0.5)
      c.fillStyle = INK
      c.beginPath(); c.arc(x + p.face * 3 + side * 3.5, y - 4, 1.7, 0, 7); c.fill()
    }
  }

  private dressed(p: Pose, outfit: World['outfit']) {
    const { c } = this
    const x = p.x + 10
    if (outfit === 'dress') {
      c.fillStyle = '#a77bd0'
      c.beginPath(); c.moveTo(x - 4, p.y + 17); c.lineTo(x + 4, p.y + 17); c.lineTo(x + 25, p.y + 45); c.lineTo(x - 25, p.y + 45); c.fill()
    }
    this.figure(p)
    if (outfit === 'dress') {
      c.fillStyle = '#f0b93a'
      c.beginPath(); c.moveTo(x - 8, p.y + 1); c.lineTo(x - 8, p.y - 9); c.lineTo(x - 3, p.y - 4); c.lineTo(x, p.y - 11); c.lineTo(x + 3, p.y - 4); c.lineTo(x + 8, p.y - 9); c.lineTo(x + 8, p.y + 1); c.fill()
    }
    if (outfit === 'tutu') {
      c.fillStyle = '#f29ac0'
      c.beginPath(); c.moveTo(x - 4, p.y + 24); c.lineTo(x + 4, p.y + 24); c.lineTo(x + 19, p.y + 33); c.lineTo(x - 19, p.y + 33); c.fill()
    }
    if (outfit === 'clown') {
      c.fillStyle = RED
      for (const side of [-1, 1]) { c.beginPath(); c.ellipse(x + side * 7 + p.face * 5, p.y + 43, 10, 4.5, 0, 0, 7); c.fill() }
      c.beginPath(); c.arc(x + p.face * 8, p.y + 9, 3.6, 0, 7); c.fill()
    }
  }

  // ---- hand-drawn primitives ----
  private rnd(n: number) {
    const v = Math.sin(n * 127.1 + this.boil * 311.7) * 43758.5453
    return (v - Math.floor(v)) * 2 - 1
  }

  private line(x1: number, y1: number, x2: number, y2: number, color = INK, width = 2.4, amp = 1.1) {
    const { c } = this
    const seed = x1 * 0.37 + y1 * 0.73 + x2 * 0.11 + y2 * 0.19
    const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 45))
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(x1 + this.rnd(seed) * amp, y1 + this.rnd(seed + 1) * amp)
    for (let i = 1; i <= n; i++) {
      const k = i / n
      c.lineTo(x1 + (x2 - x1) * k + this.rnd(seed + i * 2) * amp, y1 + (y2 - y1) * k + this.rnd(seed + i * 2 + 1) * amp)
    }
    c.stroke()
  }

  private box(x: number, y: number, w: number, h: number, color = INK, fill?: string) {
    if (fill) { this.c.fillStyle = fill; this.c.fillRect(x, y, w, h) }
    this.line(x, y, x + w, y, color)
    this.line(x + w, y, x + w, y + h, color)
    this.line(x + w, y + h, x, y + h, color)
    this.line(x, y + h, x, y, color)
  }

  private text(s: string, x: number, y: number, size: number, color = INK, font = LABEL) {
    const { c } = this
    c.fillStyle = this.tint ?? color
    c.font = `${size}px ${font}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(s, x, y)
  }

  // ---- things on the page ----
  private sheet() {
    const { c } = this
    c.save()
    c.shadowColor = 'rgba(15,30,25,.4)'
    c.shadowBlur = 24
    c.shadowOffsetY = 8
    c.fillStyle = PAPER
    c.fillRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2)
    c.restore()
  }

  private paper(w: World) {
    const { c } = this
    const kind = w.level.paper ?? 'grid'
    if (kind === 'grid') this.grid(w.camera, 30, GRID)
    if (kind === 'squared') {
      this.grid(w.camera, 20, '#c9d3e6')
      c.fillStyle = '#e59aa2'
      c.fillRect(32, -PAD, 2, H + PAD * 2)
    }
    if (kind === 'staves') {
      c.fillStyle = '#b9b4a6'
      for (const top of [150, 275]) for (let i = 0; i < 5; i++) c.fillRect(-PAD, top + i * 14, W + PAD * 2, 1.5)
    }
    if (kind === 'contract') {
      c.fillStyle = '#e4dfd0'
      for (let y = 75; y < FLOOR - 10; y += 15) {
        for (let x = 60, i = y; x < W - 80; i++) {
          const len = 24 + ((i * 37) % 60)
          c.fillRect(x, y, Math.min(len, W - 60 - x), 3)
          x += len + 9
        }
      }
    }
    if (kind === 'crayon') {
      // Doodles of clouds and hearts, pale enough not to be mistaken for traps.
      c.lineWidth = 5
      for (let x = Math.floor(w.camera / 240) * 240; x < w.camera + W + 240; x += 240) {
        const y = 215 + ((x / 240) % 3) * 38
        c.strokeStyle = '#d5e6f4'
        c.beginPath()
        c.arc(x + 60, y, 16, Math.PI, 0); c.arc(x + 88, y - 4, 20, Math.PI, 0); c.arc(x + 118, y, 14, Math.PI, 0)
        c.closePath()
        c.stroke()
        c.strokeStyle = '#f6d6dd'
        c.beginPath()
        c.moveTo(x + 190, y + 40); c.lineTo(x + 176, y + 26); c.lineTo(x + 183, y + 17); c.lineTo(x + 190, y + 24); c.lineTo(x + 197, y + 17); c.lineTo(x + 204, y + 26)
        c.closePath()
        c.stroke()
      }
    }
    if (kind === 'comic') {
      c.fillStyle = '#fbeec2'
      c.fillRect(480, 70, 240, FLOOR - 70)
      c.fillStyle = '#dcebf5'
      c.fillRect(240, 70, 240, FLOOR - 70)
      for (const x of [240, 480, 720]) this.line(x, 70, x, FLOOR, INK, 4)
      this.line(-PAD, 70, W + PAD, 70, INK, 4)
      for (let i = 0; i < 4; i++) this.text(String(i + 1), 22 + i * 240, 92, 24)
    }
  }

  private grid(camera: number, size: number, color: string) {
    const { c } = this
    c.strokeStyle = color
    c.lineWidth = 1
    c.beginPath()
    for (let x = Math.floor(camera / size) * size; x <= camera + W + PAD; x += size) { c.moveTo(x, -PAD); c.lineTo(x, H + PAD) }
    for (let y = 0; y <= H; y += size) { c.moveTo(camera - PAD, y); c.lineTo(camera + W + PAD, y) }
    c.stroke()
  }

  private hud(s: Scene) {
    const w = s.world
    if (w.hud.deaths) {
      this.text(`Deaths: ${s.deaths}`, 100, 40, 24 + (this.calm.matches ? 0 : 16 * s.pulse), s.pulse > 0.05 ? RED : INK)
    }
    if (w.hud.title) this.text(`LEVEL ${s.levelNumber}`, 820, 42, 24)
    this.text(w.level.name, W / 2, 40, 24)
  }

  private plates(s: Scene) {
    for (const b of s.world.solids) {
      if (b.kind === 'counter') this.plate(b, `Deaths: ${s.deaths}`, INK)
      if (b.kind === 'tile') this.plate(b, b.label ?? '', INK)
      if (b.kind === 'clause') {
        this.c.fillStyle = PAPER
        this.c.fillRect(b.x, b.y, b.w, b.h)
        this.line(b.x, b.y, b.x + b.w, b.y, INK, 3)
        this.text(b.label ?? '', b.x + b.w / 2, b.y + 11, 14)
      }
      if (b.kind === 'title') this.plate(b, `LEVEL ${s.levelNumber}`, INK)
    }
  }

  private plate(r: { x: number; y: number; w: number; h: number }, label: string, color: string) {
    this.box(r.x, r.y, r.w, r.h, color, PAPER)
    this.text(label, r.x + r.w / 2, r.y + r.h / 2 + 1, 24, color)
  }

  private ground(w: World) {
    const { c } = this
    const crayon = w.level.paper === 'crayon'
    for (const s of w.solids) {
      if (s.w < 1) continue
      if (s.kind === 'box') {
        this.box(s.x, s.y, s.w, s.h, INK, PAPER)
        this.line(s.x, s.y, s.x + s.w, s.y + s.h, INK, 1.6)
        this.line(s.x + s.w, s.y, s.x, s.y + s.h, INK, 1.6)
      }
      if (s.kind === 'word') this.word(s, s.label ?? '')
      if (s.kind === 'sketch') {
        this.line(s.x, s.y, s.x + s.w, s.y, RED, 3.5, 2)
        this.line(s.x + 6, s.y + 7, s.x + s.w - 6, s.y + 7, RED, 2, 2.5)
      }
      if (s.kind === 'ledge') this.box(s.x, s.y, s.w + PAD, s.h, INK, PAPER)
      if (s.kind === 'body') this.figure({ x: s.x + BODY_MARGIN, y: s.y, vx: 0, face: 1, stride: 0, grounded: false }, RED)
      if (s.kind !== 'ground') continue
      const pit = s.y > FLOOR
      const bottom = H + PAD
      // Paper edges of the sheet need no outline, holes do.
      const x0 = s.x <= 0 ? -PAD : s.x
      const toEdge = s.x + s.w > w.width - 0.5
      const x1 = toEdge ? w.width + PAD : s.x + s.w
      if (x1 < w.camera - PAD || x0 > w.camera + W + PAD) continue
      c.save()
      c.beginPath()
      c.rect(x0, s.y, x1 - x0, bottom - s.y)
      c.clip()
      for (let x = Math.floor((x0 - 140) / 16) * 16; x < x1; x += 16) {
        if (crayon) this.line(x, bottom, x + 138, FLOOR, '#93c98a', 4.5, 3)
        else this.line(x, bottom, x + 138, FLOOR, '#8d9ab5', 1.3, 1.4)
      }
      c.restore()
      this.line(x0, s.y, x1, s.y, INK, 3)
      if (pit) continue
      if (s.x > 0) this.line(x0, FLOOR, x0, bottom, INK, 2.4)
      if (!toEdge) this.line(x1, FLOOR, x1, bottom, INK, 2.4)
    }
  }

  private spikes(x: number, base: number, w: number, h: number) {
    if (h < 1) return
    const n = Math.max(1, Math.round(w / 20))
    const step = w / n
    for (let i = 0; i < n; i++) {
      const a = x + i * step
      this.line(a, base, a + step / 2, base - h, RED, 2.8)
      this.line(a + step / 2, base - h, a + step, base, RED, 2.8)
    }
  }

  private sign(x: number, text: string) {
    this.line(x, FLOOR, x, FLOOR - 62)
    this.box(x - 38, FLOOR - 92, 76, 32, INK, PAPER)
    this.text(text, x, FLOOR - 75, 24)
  }

  private flag(x: number, on: boolean) {
    const { c } = this
    this.line(x, FLOOR, x, FLOOR - 60)
    c.fillStyle = on ? '#3f9a63' : PAPER
    c.beginPath()
    c.moveTo(x, FLOOR - 60)
    c.lineTo(x + 32, FLOOR - 48)
    c.lineTo(x, FLOOR - 36)
    c.fill()
    this.line(x, FLOOR - 60, x + 32, FLOOR - 48)
    this.line(x + 32, FLOOR - 48, x, FLOOR - 36)
    this.text('checkpoint', x + 6, FLOOR - 76, 19)
  }

  private door(d: Door, w: World) {
    const { c } = this
    const eating = d.bites && w.status === 'dead' && w.cause === 'door'
    const color = eating ? RED : INK
    c.save()
    c.translate(d.x, FLOOR - d.lift)
    c.rotate((-Math.PI / 2) * d.fall)
    if (d.running) {
      const k = Math.sin(d.x * 0.12) * 9
      c.translate(0, -12)
      this.line(12, 0, 12 + k, 12, color)
      this.line(28, 0, 28 - k, 12, color)
    }
    this.box(0, -DOOR_H, DOOR_W, DOOR_H, color, eating ? RED : '#f2d9a8')
    if (eating || (d.bites && d.lift > 0)) {
      c.fillStyle = PAPER
      for (const [y, dir] of [[-DOOR_H, 1], [0, -1]] as const) {
        c.beginPath()
        for (let i = 0; i < 4; i++) {
          c.moveTo(i * 10, y)
          c.lineTo(i * 10 + 5, y + dir * 15)
          c.lineTo(i * 10 + 10, y)
        }
        c.fill()
        c.strokeStyle = color
        c.lineWidth = 1.5
        c.stroke()
      }
    } else {
      this.line(7, -DOOR_H + 8, 33, -DOOR_H + 8, color, 1.5)
      this.line(7, -DOOR_H + 28, 33, -DOOR_H + 28, color, 1.5)
      c.fillStyle = color
      c.beginPath()
      c.arc(32, -26, 3, 0, 7)
      c.fill()
    }
    c.restore()
    if (d.label) this.text(d.label, Math.min(d.x + DOOR_W / 2, w.width - 32), FLOOR - DOOR_H - 18 - d.lift, 22)
  }

  private figure(p: Pose, ink = INK) {
    const { c } = this
    const x = p.x + 10
    const y = p.y
    const f = p.face
    const running = p.grounded && Math.abs(p.vx) > 20
    const s = running ? Math.sin(p.stride * 0.09) : 0
    const hip = y + 29
    const shoulder = y + 18
    c.lineWidth = 2.6
    c.strokeStyle = ink
    c.fillStyle = PAPER
    c.beginPath()
    c.arc(x + f * (running ? 2 : 0), y + 8, 7.5, 0, 7)
    c.fill()
    c.stroke()
    c.fillStyle = ink
    c.beginPath()
    c.arc(x + f * 4, y + 7, 1.3, 0, 7)
    c.fill()
    this.line(x, y + 16, x, hip, ink, 2.6, 0.5)
    if (p.grounded) {
      this.line(x, hip, x + 8 * s + (running ? 0 : 5), y + 46, ink, 2.6, 0.5)
      this.line(x, hip, x - 8 * s - (running ? 0 : 5), y + 46, ink, 2.6, 0.5)
      this.line(x, shoulder, x + 9 * s + (running ? 0 : 6), shoulder + 11, ink, 2.6, 0.5)
      this.line(x, shoulder, x - 9 * s - (running ? 0 : 6), shoulder + 11, ink, 2.6, 0.5)
    } else {
      this.line(x, hip, x + f * 9, hip + 10, ink, 2.6, 0.5)
      this.line(x, hip, x - f * 8, hip + 15, ink, 2.6, 0.5)
      this.line(x, shoulder, x + 11, shoulder - 9, ink, 2.6, 0.5)
      this.line(x, shoulder, x - 11, shoulder - 9, ink, 2.6, 0.5)
    }
  }

  private player(w: World) {
    const { c } = this
    if (w.sliding) {
      c.save()
      c.translate(w.player.x + 10, w.player.y + 38)
      c.rotate(-1.35)
      this.figure({ ...w.player, x: -10, y: -23, vx: 0, grounded: false })
      c.restore()
      if (w.prophecy?.umbrella) this.umbrella(w.player.x - 14, FLOOR - 34)
      return
    }
    if (w.prophecy?.umbrella) this.umbrella(w.player.x + 18 * w.player.face + 10, w.player.y + 4)
    if (w.ink === undefined) { this.dressed(w.player, w.outfit); return }
    c.save()
    c.globalAlpha = 0.25 + 0.15 * w.ink
    this.figure(w.player)
    c.restore()
    for (let i = 0; i < 5; i++) {
      c.beginPath()
      c.arc(w.player.x + 10 + (i - 2) * 10, w.player.y - 14, 3.5, 0, 7)
      c.fillStyle = INK
      c.strokeStyle = INK
      c.lineWidth = 1.2
      if (i < w.ink) c.fill()
      c.stroke()
    }
  }

  private musicNote(x: number, tip: number) {
    const { c } = this
    this.line(x + 15, tip - 12, x + 15, tip - 110, RED, 5, 0.6)
    this.line(x + 15, tip - 110, x + 32, tip - 86, RED, 5, 0.6)
    c.fillStyle = RED
    c.beginPath()
    c.ellipse(x, tip - 13, 19, 13, -0.35, 0, 7)
    c.fill()
  }

  private checkbox(b: World['boxes'][0]) {
    this.box(b.x, b.y, b.w, b.h, INK, PAPER)
    const big = b.w > 20
    this.text(b.label, b.x + b.w + (big ? 48 : 30), b.y + b.h / 2, big ? 26 : 13)
    if (!b.checked) return
    this.line(b.x + 6, b.y + 15, b.x + 13, b.y + 24, RED, 4)
    this.line(b.x + 13, b.y + 24, b.x + 32, b.y - 6, RED, 4)
  }

  private umbrella(x: number, y: number) {
    const { c } = this
    c.fillStyle = '#4a78b0'
    c.beginPath()
    c.arc(x, y, 18, Math.PI, 0)
    c.fill()
    this.line(x - 18, y, x + 18, y)
    this.line(x, y, x, y + 20)
    this.line(x, y + 20, x + 6, y + 17)
  }

  private bananaPeel(x: number, y: number) {
    this.line(x, y - 10, x - 12, y - 1, '#d9a400', 5, 0.6)
    this.line(x, y - 10, x + 12, y - 1, '#d9a400', 5, 0.6)
    this.line(x, y - 12, x + 1, y - 1, '#f0b93a', 5, 0.6)
  }

  private anvilShape(x: number, y: number, size: number) {
    const { c } = this
    c.save()
    c.translate(x, y)
    c.scale(size, size)
    c.fillStyle = '#5b6478'
    c.beginPath()
    for (const [a, b] of [[0, 0], [56, 0], [56, 13], [38, 18], [38, 28], [48, 40], [8, 40], [18, 28], [18, 18], [0, 13]] as const) c.lineTo(a, b)
    c.fill()
    c.restore()
  }

  /** The last panel shows what is going to happen, given what you picked up so far. */
  private prophecy(f: NonNullable<World['prophecy']>) {
    const { c } = this
    const [x, y, w, h] = [742, 168, 196, 118]
    const base = y + h - 14
    const saved = f.banana && !f.umbrella
    this.box(x, y, w, h, RED, PAPER)
    this.text('How this ends:', x + w / 2, y - 14, 21, RED)
    this.line(x + 6, base, x + w - 6, base)
    this.box(x + w - 42, base - 46, 28, 46, INK, '#f2d9a8')
    const ax = saved ? x + 22 : x + 66
    if (!saved) {
      // Only arms and legs stick out.
      this.line(ax - 14, base - 4, ax + 4, base - 6)
      this.line(ax + 50, base - 6, ax + 66, base - 4)
      this.line(ax + 50, base - 3, ax + 62, base - 12)
      if (f.umbrella) this.umbrella(ax + 28, base - 62)
      if (f.banana) this.bananaPeel(x + 24, base)
    } else {
      c.save()
      c.translate(x + 116, base - 7)
      c.rotate(-1.35)
      this.figure({ x: -10, y: -23, vx: 0, face: 1, stride: 0, grounded: false })
      c.restore()
      this.line(x + 76, base - 16, x + 92, base - 16, INK, 1.6)
      this.line(x + 72, base - 8, x + 88, base - 8, INK, 1.6)
    }
    this.anvilShape(ax, base - 40, 1)
  }

  /** Dashed outline of the hole that the player is about to erase. */
  private aim(e: NonNullable<World['eraser']>) {
    if (e.used) return
    const { c } = this
    c.setLineDash([7, 6])
    c.strokeStyle = GREEN
    c.lineWidth = 3
    c.strokeRect(e.x - e.w / 2, FLOOR + 5, e.w, 60)
    c.setLineDash([])
    this.eraser(e.x, FLOOR + 34)
  }

  private mug(x: number) {
    this.box(x, FLOOR - 22, 16, 22, INK, '#9a6a43')
    this.line(x + 16, FLOOR - 17, x + 23, FLOOR - 14)
    this.line(x + 23, FLOOR - 14, x + 16, FLOOR - 6)
    this.line(x + 5, FLOOR - 28, x + 7, FLOOR - 36, INK, 1.6)
    this.line(x + 11, FLOOR - 28, x + 13, FLOOR - 36, INK, 1.6)
  }

  private sketch(x: number, strokes: number) {
    const r = x + DOOR_W
    const top = FLOOR - DOOR_H
    const lines = [[x, FLOOR, x, top], [x, top, r, top], [r, top, r, FLOOR], [x + 7, top + 28, r - 7, top + 28], [r - 9, FLOOR - 26, r - 6, FLOOR - 26]] as const
    lines.slice(0, strokes).forEach(([a, b, d, e]) => this.line(a, b, d, e))
  }

  private tearPath(x: number) {
    const { c } = this
    c.beginPath()
    c.moveTo(x - 2000, -PAD - 2)
    for (let y = -PAD - 2, i = 0; y <= H + PAD + 22; y += 22, i++) {
      c.lineTo(x + Math.sin(i * 12.9) * 9 + (i % 2) * 9 - 6, y)
    }
    c.lineTo(x - 2000, H + PAD + 2)
    c.closePath()
  }

  private confetti(t: number) {
    const { c } = this
    const colors = [RED, '#f0b93a', GREEN, '#4a78b0']
    const now = this.calm.matches ? 0 : t
    for (let i = 0; i < 70; i++) {
      c.save()
      c.translate((i * 137.5) % W, (i * 71 + now * (70 + (i % 5) * 18)) % (FLOOR - 10))
      c.rotate(i + now * (1 + (i % 3)))
      c.fillStyle = colors[i % 4]!
      c.fillRect(-4, -2.5, 8, 5)
      c.restore()
    }
  }

  /** "+10" flies from the coin to the counter, which then counts up. */
  private floater(f: NonNullable<World['floater']>, w: World) {
    const age = w.t - f.at
    if (age > 0.75) return
    const k = Math.max(0, age - 0.2) / 0.55
    this.text(f.text, f.x + (110 - f.x) * k * k, f.y - 30 + (45 - f.y + 30) * k * k, 46 - 14 * k, RED)
  }

  private chain(x: number, d: Door) {
    const { c } = this
    this.box(x - 7, FLOOR - 16, 14, 16, INK, PAPER)
    c.setLineDash([9, 6])
    this.line(x, FLOOR - 16, d.x + DOOR_W / 2, FLOOR - DOOR_H - d.lift, INK, 3.4, 0.6)
    c.setLineDash([])
  }

  private pauseButton(x: number, y: number, pressed: boolean) {
    this.box(x, y, 36, 36, INK, pressed ? '#f0b93a' : PAPER)
    this.line(x + 13, y + 9, x + 13, y + 27, INK, 5, 0.5)
    this.line(x + 23, y + 9, x + 23, y + 27, INK, 5, 0.5)
  }

  private bar(b: NonNullable<World['bar']>) {
    this.c.fillStyle = '#8fb4d6'
    this.c.fillRect(b.x, b.y, b.w * b.progress, b.h)
    this.box(b.x, b.y, b.w, b.h)
    this.text(`${b.label}: ${Math.floor(b.progress * 100)}%`, b.x + b.w / 2, b.y + b.h + 20, 24)
  }

  private coin(x: number, y: number) {
    const { c } = this
    c.fillStyle = '#f0b93a'
    c.strokeStyle = INK
    c.lineWidth = 2.4
    c.beginPath()
    c.arc(x, y, 13, 0, 7)
    c.fill()
    c.stroke()
    this.line(x, y - 6, x, y + 6)
  }

  private print(x: number, y: number, age: number, dust: boolean) {
    const { c } = this
    const life = dust ? 0.5 : 1.8
    if (age > life) return
    c.save()
    c.globalAlpha = 1 - age / life
    c.fillStyle = c.strokeStyle = INK
    c.lineWidth = 2
    c.beginPath()
    if (dust) {
      for (const side of [-1, 1]) {
        c.moveTo(x + side * (16 + age * 40), y - 7)
        c.arc(x + side * (10 + age * 40), y - 7, 6, 0, 7)
      }
      c.stroke()
    } else {
      c.ellipse(x, y - 4, 6, 2.6, 0, 0, 7)
      c.fill()
    }
    c.restore()
  }

  private boulder(b: NonNullable<World['boulder']>) {
    const { c } = this
    c.save()
    c.translate(b.x, b.y)
    c.rotate(b.x / b.r)
    c.fillStyle = '#c9cdd6'
    c.strokeStyle = RED
    c.lineWidth = 3
    c.beginPath()
    c.arc(0, 0, b.r, 0, 7)
    c.fill()
    c.stroke()
    this.line(-14, -10, 2, -4, RED)
    this.line(2, -4, 6, 14, RED)
    c.restore()
  }

  /** The figure falls apart into its strokes. */
  private remains(w: World, t: number) {
    const { c } = this
    const x = w.player.x + w.player.w / 2
    const y = Math.min(w.player.y + 20, H - 20)
    for (let i = 0; i < 6; i++) {
      c.save()
      c.translate(x + (i - 2.5) * 75 * t, y - (260 + (i % 3) * 90) * t + 800 * t * t)
      c.rotate((i - 2.5) * 5 * t)
      if (i === 2) {
        c.strokeStyle = INK
        c.lineWidth = 2.6
        c.beginPath()
        c.arc(0, 0, 7.5, 0, 7)
        c.stroke()
      } else this.line(-7, 0, 7, 0, INK, 2.6, 0.4)
      c.restore()
    }
  }

  private cross(x: number, y: number) {
    this.c.globalAlpha = 0.4
    this.line(x - 6, y - 6, x + 6, y + 6, RED, 2)
    this.line(x + 6, y - 6, x - 6, y + 6, RED, 2)
    this.c.globalAlpha = 1
  }

  private note(text: string, x: number, y: number, size: number, age: number, flipped: boolean) {
    const { c } = this
    c.save()
    c.translate(x, y)
    c.rotate((flipped ? Math.PI : 0) - 0.025)
    c.font = `${size}px ${SCRAWL}`
    const full = c.measureText(text).width
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillStyle = this.tint ?? RED
    const written = this.calm.matches ? text : text.slice(0, Math.floor(age * 60))
    if (!this.tint || this.isNight) {
      // A rim of paper keeps the handwriting readable on top of drawings.
      c.strokeStyle = this.isNight ? '#12162c' : PAPER
      c.lineWidth = 7
      c.strokeText(written, -full / 2, 0)
    }
    c.fillText(written, -full / 2, 0)
    c.restore()
  }

  private pencil(x: number, tip: number, width: number, tilt: number, pen = false) {
    const { c } = this
    const r = width / 2
    c.save()
    c.translate(x, tip)
    c.rotate(tilt)
    c.fillStyle = pen ? '#26324f' : '#f0b93a'
    c.fillRect(-r, -600, width, 600 - width)
    c.fillStyle = pen ? '#3f5488' : '#d99c1f'
    c.fillRect(r / 3, -600, r * 0.67, 600 - width)
    c.fillStyle = pen ? '#b9bfcc' : '#f1d9b0'
    c.beginPath(); c.moveTo(-r, -width); c.lineTo(r, -width); c.lineTo(0, 0); c.fill()
    c.fillStyle = pen ? INK : RED
    c.beginPath(); c.moveTo(-r * 0.35, -width * 0.35); c.lineTo(r * 0.35, -width * 0.35); c.lineTo(0, 0); c.fill()
    c.restore()
  }

  private eraser(x: number, y: number) {
    const { c } = this
    c.save()
    c.translate(x, y)
    c.rotate(-0.25)
    c.fillStyle = '#e88b93'
    c.fillRect(-32, -18, 34, 36)
    c.fillStyle = '#4a78b0'
    c.fillRect(2, -18, 34, 36)
    c.restore()
  }
}
