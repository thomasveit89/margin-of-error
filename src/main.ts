import '@fontsource/patrick-hand/latin-400.css'
import '@fontsource/covered-by-your-grace/latin-400.css'
import './style.css'
import { muted, playSound, setMuted, unlock } from './audio'
import { LEVELS } from './levels'
import { Renderer } from './render'
import { STEP, World, newMemory, type Input } from './world'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const SAVE = 'margin-of-error'

const renderer = new Renderer($<HTMLCanvasElement>('game'))
const input: Input = { left: false, right: false, jump: false }

let level = 0
let deaths = 0
let mode: 'title' | 'play' | 'end' | 'menu' = 'title'
let behindMenu: 'title' | 'play' | 'end' = 'title'
const done = new Set<number>()
/** The last level of each notebook, and what the card after it says. */
const ENDINGS: Record<number, { title: string; twist?: string; open: string }> = {
  14: { title: 'You drew the way out.', twist: '...I bought a new notebook.', open: 'Open it' },
  19: { title: 'You’re the artist now.', twist: 'HI!!! WHOSE NOTEBOOK IS THIS?! I HAVE CRAYONS!!!', open: 'Oh no' },
  24: { title: 'Good night.', open: 'Play again' },
}
let mem = newMemory()
let world = new World(LEVELS[0]!, mem)
let marks: { x: number; y: number }[] = []
let slide = 0
// The counter on screen counts up to `deaths`, so that you notice it.
let shown = 0
let tick = 0
let pulse = 0
let over = 0 // seconds since the attempt ended

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE) ?? '{}') as { level?: unknown; deaths?: unknown; done?: unknown }
    if (Number.isInteger(s.level) && LEVELS[s.level as number]) level = s.level as number
    if (Number.isInteger(s.deaths)) deaths = s.deaths as number
    if (Array.isArray(s.done)) for (const n of s.done) if (LEVELS[n]) done.add(n)
  } catch { /* no usable save: start fresh */ }
  // ?level=3 jumps straight to a level, handy while designing traps
  const n = Number(new URLSearchParams(location.search).get('level'))
  if (LEVELS[n - 1]) level = n - 1
}
function save(progress = { level, deaths }) {
  try { localStorage.setItem(SAVE, JSON.stringify({ ...progress, done: [...done] })) } catch { /* private mode */ }
}

function attempt() {
  world = new World(LEVELS[level]!, mem)
  over = 0
}
function openLevel(n: number) {
  level = n
  mem = newMemory()
  marks = []
  slide = 1
  attempt()
  save()
}

function finish() {
  mode = 'end'
  const { title, twist, open } = ENDINGS[level]!
  $('ending').textContent = title
  $('twist').hidden = true
  $('again').hidden = twist !== undefined
  $('again').textContent = open
  $('verdict').textContent = deaths === 0
    ? 'Zero deaths. You read the source code, didn’t you?'
    : `It took you ${deaths} ${deaths === 1 ? 'death' : 'deaths'}. ${deaths < 15 ? 'I’ll draw harder next time.' : 'I enjoyed every single one.'}`
  $('end').hidden = false
  if (twist) {
    const ended = level
    setTimeout(() => {
      if (level !== ended || mode === 'play') return
      $('twist').textContent = twist
      $('twist').hidden = $('again').hidden = false
      if (mode === 'end') { $('again').focus(); playSound(ended === 19 ? 'shout' : 'scribble') }
    }, 2600)
  } else $('again').focus()
  save(level + 1 < LEVELS.length ? { level: level + 1, deaths } : { level: 0, deaths: 0 })
}

// ---- level select ----
const BOOKS = [['Notebook one', 0, 15], ['Notebook two', 15, 20], ['PROPERTY OF TURBO YVETTE!!! (6)', 20, 25]] as const
function openMenu() {
  if (mode === 'menu') return
  behindMenu = mode
  mode = 'menu'
  $('title').hidden = $('end').hidden = true
  $('books').replaceChildren(...BOOKS.flatMap(([name, from, to]) => {
    const heading = document.createElement('h2')
    heading.textContent = name
    const list = document.createElement('ol')
    for (let n = from; n < to; n++) {
      const button = document.createElement('button')
      button.type = 'button'
      const number = document.createElement('b')
      number.textContent = `${n + 1}${done.has(n) ? ' ✓' : ''}`
      button.append(number, LEVELS[n]!.name)
      button.classList.toggle('done', done.has(n))
      if (n === level) button.setAttribute('aria-current', 'true')
      button.onclick = () => { $('menu').hidden = true; openLevel(n); start() }
      const item = document.createElement('li')
      item.append(button)
      list.append(item)
    }
    return [heading, list]
  }))
  $('menu').hidden = false
  $('menu').querySelector<HTMLElement>('[aria-current]')?.focus()
}
function closeMenu() {
  $('menu').hidden = true
  mode = behindMenu
  $('title').hidden = mode !== 'title'
  $('end').hidden = mode !== 'end'
  if (mode === 'title') $('start').focus()
  if (mode === 'play') (document.activeElement as HTMLElement | null)?.blur()
}

function start() {
  unlock()
  mode = 'play'
  $('title').hidden = $('end').hidden = true
  ;(document.activeElement as HTMLElement | null)?.blur()
}

// ---- input ----
const KEYS: Record<string, keyof Input> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) { if (mode === 'menu') closeMenu(); else openMenu(); return }
  if (mode !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.code === 'KeyR' && !e.repeat) attempt()
  const k = KEYS[e.code]
  if (!k) return
  if (!fingers.size) showTouch(false)
  e.preventDefault()
  input[k] = true
})
addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) input[k] = false })
addEventListener('blur', () => { input.left = input.right = input.jump = false })
addEventListener('contextmenu', (e) => e.preventDefault())

const touchKeys = [...document.querySelectorAll<HTMLElement>('#touch [data-key]')]
const fingers = new Map<number, string>()
function press(e: PointerEvent) {
  // Look up by position, so a thumb can slide from left to right.
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-key]')
  if (el) fingers.set(e.pointerId, el.dataset.key!)
  else fingers.delete(e.pointerId)
  syncTouch()
}
function syncTouch() {
  const held = new Set(fingers.values())
  for (const el of touchKeys) {
    const k = el.dataset.key as keyof Input
    input[k] = held.has(k)
    el.classList.toggle('down', held.has(k))
  }
}
$('touch').addEventListener('pointerdown', (e) => {
  e.preventDefault()
  ;(e.target as HTMLElement).releasePointerCapture(e.pointerId)
  press(e)
})
addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) press(e) })
for (const type of ['pointerup', 'pointercancel'] as const) {
  addEventListener(type, (e) => { if (fingers.delete(e.pointerId)) syncTouch() })
}
function showTouch(on: boolean) {
  $('touch').hidden = !on
  document.body.classList.toggle('touch', on)
}
showTouch(matchMedia('(pointer: coarse)').matches)
// Tablets with a keyboard, laptops with a touchscreen: follow whatever is being used.
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') showTouch(true) }, true)

$('start').onclick = start
$('again').onclick = () => {
  if (level + 1 < LEVELS.length) openLevel(level + 1)
  else { deaths = 0; openLevel(0) }
  start()
}
$('levels').onclick = openMenu
$('choose').onclick = openMenu
$('close').onclick = closeMenu
$('restart').onclick = (e) => { if (mode === 'play') attempt(); (e.currentTarget as HTMLElement).blur() }
$('mute').onclick = (e) => {
  setMuted(!muted)
  const b = e.currentTarget as HTMLElement
  b.textContent = muted ? 'Sound off' : 'Sound on'
  b.setAttribute('aria-pressed', String(muted))
  b.blur()
}

// ---- loop ----
let last = performance.now()
let owed = 0
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  slide = Math.max(0, slide - dt * 3)
  owed += dt
  pulse = Math.max(0, pulse - dt * 2.5)
  tick -= dt
  if (shown > deaths) shown = deaths
  if (shown < deaths && tick <= 0) {
    // A single death ticks at once, a fine rattles through its numbers.
    if (deaths - shown > 1) playSound('tick')
    shown++
    tick = 0.09
    pulse = 1
  }
  while (owed >= STEP) {
    owed -= STEP
    if (mode !== 'play' || slide > 0) continue
    const before = world.status
    world.step(input)
    for (const s of world.sounds.splice(0)) playSound(s)
    if (world.fine) { deaths += world.fine; world.fine = 0; tick = 0.7; save() }
    if (world.status === 'play') continue
    if (before === 'play') {
      if (world.status === 'won') { done.add(level); save() }
      // Letting the artist escape is embarrassing, but not a death.
      if (world.status === 'dead' && world.cause !== 'escaped') {
        deaths++
        marks.push({ x: world.player.x + 10, y: world.player.y + 23 })
        save()
      }
    }
    over += STEP
    if (world.status === 'dead' && over > 0.6) attempt()
    else if (world.status === 'won' && over > 0.7) {
      if (!ENDINGS[level]) openLevel(level + 1)
      else finish()
    }
  }
  renderer.draw({ world, deaths: shown, pulse, levelNumber: level + 1, marks, slide: slide ** 2, deadFor: over }, dt)
  requestAnimationFrame(frame)
}

load()
shown = deaths
attempt()
$('start').focus()
if (level > 0) $('start').textContent = `Continue level ${level + 1}`
if (import.meta.env.DEV) Object.assign(window, { game: { get world() { return world } } })
requestAnimationFrame(frame)
