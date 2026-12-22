import { BODY_MARGIN, FLOOR, H, PENCIL_W, STEP, W, hits, type Level, type Pose, type World } from './world'

// The artist's rules: every trap is deterministic, and anything he changes
// between attempts (w.mem) is announced by a note in the margin.

const warmUp: Level = {
  name: 'A simple warm-up',
  taunts: [
    'One hurdle, one door. Even you can do this.',
    'Oh no. Was that hole there before?',
    'Maybe look before you land.',
    'I could draw you a ladder. I won’t.',
  ],
  setup(w) {
    w.ground(0, W)
    w.solids.push({ kind: 'box', x: 300, y: FLOOR - 40, w: 40, h: 40 })
    w.door(850)
  },
  update(w) {
    w.once('hole', w.airborne && w.right > 300, () => w.erase(340, 490))
    w.once('run', w.right > 760, () => {
      const door = w.doors[0]!
      door.running = true
      w.sounds.push('run')
      w.note('It’s shy.', 480, 130)
      w.tween(0.9, (k) => { door.x = 850 - 800 * k; door.running = k < 1 })
    })
  },
}

const signs: Level = {
  name: 'Follow the signs',
  taunts: [
    'I put up signs. I’m very helpful.',
    'The sign said jump. It didn’t say where to land.',
    'Trust is important.',
  ],
  setup(w) {
    w.ground(0, W)
    w.spikes.push({ x: 330, y: FLOOR, w: 60, h: 32, grow: 1 })
    w.signs.push({ x: 235, text: 'JUMP!' })
    w.door(870)
    w.flag = { x: 600, touched: w.mem.spawnX !== undefined }
    if (w.mem.flags.has('flagDied')) {
      w.after(0, () => w.note(w.flag!.touched
        ? 'See? A real checkpoint. I keep my word.'
        : 'New checkpoint. This one is real. Honest.', W / 2, 130))
    } else if (w.mem.flags.has('slideBeaten')) {
      w.after(0, () => w.note('You think I’ll move the spikes again. I won’t.', W / 2, 130))
    }
  },
  update(w) {
    const { player: p, mem } = w
    const flag = w.flag!

    // The spikes dodge to where you'd land, until you have outsmarted them once.
    if (!mem.flags.has('slideBeaten')) {
      w.once('slide', w.airborne && w.right > 210, () => {
        const s = w.spikes[0]!
        w.sounds.push('scribble')
        w.tween(0.2, (k) => { s.x = 330 + 110 * k })
      })
      if (w.has('slide') && p.x > 505 && p.grounded) mem.flags.add('slideBeaten')
    }

    // First the checkpoint kills. Then it is real, and distrusting it kills.
    const atFlag = !flag.touched && hits(p, { x: flag.x, y: FLOOR - 50, w: 24, h: 50 })
    if (atFlag && mem.flags.has('flagDied')) {
      flag.touched = true
      mem.spawnX = flag.x
      w.sounds.push('flag')
      w.note('Told you.', flag.x, 200)
    } else if (atFlag) {
      flag.touched = true
      w.drawSpikes(flag.x - 25, 80, 0.06)
      mem.flags.add('flagDied')
    }
    if (mem.flags.has('flagDied') && !flag.touched) {
      w.once('distrust', w.airborne && w.right > 560, () => w.drawSpikes(650, 120))
    }

    w.once('topple', w.right > 745, () => {
      const door = w.doors[0]!
      w.tween(0.35, (k) => { door.fall = Math.max(0.01, k * k) })
      w.after(0.35, () => { w.sounds.push('thud'); w.note('Timber!', 780, 200) })
    })
  },
}

const readCarefully: Level = {
  name: 'Read carefully',
  taunts: [
    'Two doors. I labelled them for you.',
    'It was hungry. You were food.',
    'Reading is hard, I know.',
  ],
  setup(w) {
    w.ground(0, W)
    w.door(400, { bites: true, label: 'EXIT' })
    w.door(860, { label: 'NOT THE EXIT' })
    if (w.mem.flags.has('doorJumped')) {
      w.after(0, () => w.note('You jumped over my door. It has been practising.', W / 2, 130))
    }
  },
  update(w) {
    const { player: p, mem } = w
    const mouth = w.doors[0]!
    if (!w.has('learned') && mem.flags.has('doorJumped') && mouth.lift === 0 && w.airborne && w.right > 250 && w.right < 408) {
      w.sounds.push('jump')
      w.tween(0.15, (k) => { mouth.lift = Math.max(1, 120 * k) })
      w.tween(0.12, (k) => { mouth.lift = 120 * (1 - k * k) }, 1.6)
      w.after(1.72, () => w.sounds.push('thud'))
    }
    // 'learned' marks the first clean pass: the door only jumps from the next attempt on.
    if (!mem.flags.has('doorJumped')) {
      w.once('learned', p.x > 450, () => mem.flags.add('doorJumped'))
    }
    w.once('stab', w.right > 540, () => {
      w.stab(590)
      w.stab(505, 1.4)
      w.after(0.9, () => w.note('Don’t just stand there.', 530, 200))
    })
  },
}

const mindTheGap: Level = {
  name: 'Mind the gap',
  taunts: [
    'Too wide to jump. Shame. The end.',
    'At least your deaths are useful for something.',
    'Heads up. Literally.',
  ],
  setup(w) {
    w.ground(0, 380)
    w.ground(720, W)
    w.door(905)
  },
  update(w) {
    const { player: p } = w
    w.once('counter', w.right > 300, () => {
      w.hud.deaths = false
      const c = { kind: 'counter' as const, x: 40, y: 24, w: 120, h: 32, oneWay: true }
      w.solids.push(c)
      w.sounds.push('run')
      w.tween(0.35, (k) => { c.x = 40 + 450 * k; c.y = 24 + 376 * k * k })
      w.after(0.35, () => w.sounds.push('thud'))
    })
    const counter = w.solids.find((s) => s.kind === 'counter')
    if (counter && w.has('counter')) {
      const standing = p.grounded && Math.abs(p.y + p.h - counter.y) < 1 && counter.x > 480
      w.once('sink', standing, () => {
        w.note('That is NOT a platform.', 480, 200)
        w.tween(0.5, (k) => { counter.y = 400 + 220 * k * k }, 0.5)
      })
    }
    w.once('title', w.right > 745, () => {
      w.hud.title = false
      const r = { x: 770, y: 24, w: 100, h: 36 }
      w.fallingTitle = r
      w.tween(0.3, (k) => { r.y = 24 + (FLOOR - 36 - 24) * k * k })
      w.after(0.3, () => {
        w.fallingTitle = undefined
        // Landing on somebody is a kill, handled while it was still falling.
        w.solids.push({ kind: 'title', ...r, y: FLOOR - 36 })
        w.sounds.push('thud')
      })
    })
  },
}

const giveUp: Level = {
  name: 'I give up',
  taunts: [
    'You win. No traps here. Just walk to the door.',
    'Okay, that was the last trap. Probably.',
    'Try turning your head. Or the monitor.',
  ],
  setup(w) {
    w.ground(0, W)
    w.door(890)
  },
  update(w) {
    w.once('flip', w.right > 430, () => {
      w.flipped = true
      w.sounds.push('flip')
      w.note('You actually believed me?!', 480, 170, 42)
      w.after(0.6, () => w.erase(0, 200))
    })
    if (w.has('flip')) {
      const g = w.solids[0]
      if (g && g.x > 0 && g.w > 0) {
        const d = Math.min(g.w, 190 * STEP)
        g.x += d
        g.w -= d
      }
    }
    w.once('spikes1', w.right > 480, () => w.drawSpikes(560, 32))
    w.once('spikes2', w.right > 600, () => w.drawSpikes(700, 40))
  },
}

const takeABreak: Level = {
  name: 'Take a break',
  noteX: 330,
  taunts: [
    'You look tired. There’s a pause button.',
    'I paused YOU. Not the spikes.',
    'The other button works. Would I lie to you?',
  ],
  setup(w) {
    w.ground(0, W)
    w.buttons.push({ x: 250, y: FLOOR - 42, pressed: false }, { x: 545, y: FLOOR - 150, pressed: false })
    w.spikes.push({ x: 440, y: FLOOR, w: 40, h: 32, grow: 1 })
    for (let i = 0; i < 4; i++) w.pencils.push({ x: 640 + i * 50, tip: 0 })
    w.door(895, { locked: true, label: 'OCCUPIED' })
    w.vars.phase = 0
    w.vars.frozen = 0
  },
  update(w) {
    const { player: p, vars: v } = w
    const [bad, good] = w.buttons as [World['buttons'][0], World['buttons'][0]]
    const touching = (b: { x: number; y: number }) => hits(p, { x: b.x, y: b.y, w: 36, h: 36 })

    w.once('paused', touching(bad), () => {
      bad.pressed = w.held = true
      w.overlay = 'PAUSED'
      w.sounds.push('flag')
      const s = w.spikes[0]!
      w.tween(0.5, (k) => { s.x = 440 + (p.x - 10 - 440) * k * k; s.y = FLOOR + (p.y + p.h - FLOOR) * k }, 0.7)
    })

    // The second button really pauses the pencils, in whatever position they are.
    v.frozen = Math.max(0, v.frozen! - STEP)
    if (touching(good) && v.frozen === 0) {
      v.frozen = 2.4
      w.sounds.push('flag')
    }
    good.pressed = v.frozen > 0
    if (!w.held) w.overlay = good.pressed ? 'PAUSED' : ''
    if (v.frozen === 0) v.phase! += STEP
    for (const c of w.pencils) c.tip = FLOOR - 230 * Math.max(0, Math.sin((v.phase! / 1.1) * Math.PI * 2))

    const door = w.doors[0]!
    w.once('knock', w.right > door.x + 5, () => {
      w.sounds.push('thud')
      w.note('Knock first! Have you no manners?', 330, 130)
      w.after(1.4, () => { door.locked = false; door.label = 'FREE'; w.sounds.push('flag') })
    })
  },
}

const PIT = { x0: 440, x1: 700, y: 500 }
/** Far enough into the pit that a jump from its head reaches the other side. */
const isUseful = (trace?: Pose[]) => {
  const end = trace?.at(-1)
  return end !== undefined && end.y > FLOOR && end.x > 520
}
/** Skip any waiting or wandering left, so the copy never walks into someone waiting at the wall. */
const fromStart = (trace: Pose[]) => trace.slice(Math.max(0, trace.findLastIndex((q) => q.x <= 70 && q.grounded)))

const biggestFan: Level = {
  name: 'Your biggest fan',
  taunts: ['This pit is too wide for you. I measured.'],
  setup(w) {
    w.ground(0, PIT.x0)
    w.ground(PIT.x1, W)
    w.solids.push({ kind: 'ground', x: PIT.x0, y: PIT.y, w: PIT.x1 - PIT.x0, h: H - PIT.y })
    w.spikes.push({ x: PIT.x0, y: PIT.y, w: PIT.x1 - PIT.x0, h: 32, grow: 1 })
    w.door(870)
    const { mem } = w
    if (!mem.trace?.length) return
    // A body worth standing on is kept for good. Otherwise the copy repeats the latest attempt.
    if (!isUseful(mem.fan)) mem.fan = fromStart(mem.trace)
    const text = mem.cause === 'ghost' ? 'Let him go first. He’s shy.'
      : isUseful(mem.fan) ? 'I traced you! Don’t you dare step on his head!'
      : 'I traced you! But he landed badly. Jump further.'
    w.after(0, () => w.note(text, W / 2, 130))
  },
  update(w) {
    const { player: p, mem, vars: v } = w
    if (!mem.fan || !w.moved || w.has('body')) return
    v.clock = (v.clock ?? 0) + STEP
    const i = Math.floor((v.clock - 0.6) / STEP)
    if (i < 0) return
    const last = mem.fan.at(-1)!
    if (i < mem.fan.length) { w.ghost = mem.fan[i]; return }
    // The copy ends where you ended, and stays there as something to stand on.
    const body = { x: last.x, y: last.y, w: p.w, h: p.h }
    if (hits(p, body)) return
    w.once('body', true, () => {
      w.ghost = undefined
      // Wider than he looks: landing on a head should not take pixel precision.
      w.solids.push({ kind: 'body', ...body, x: body.x - BODY_MARGIN, w: p.w + BODY_MARGIN * 2, oneWay: true })
      w.sounds.push('thud')
      if (isUseful(mem.fan)) w.note('Don’t you dare step on his head!', W / 2, 130)
    })
  },
}

const nothingToSee: Level = {
  name: 'Nothing to see here',
  taunts: [
    'I’m tired of looking at you.',
    'Follow the footprints. The ones that are yours.',
    'The other footprints? What other footprints?',
  ],
  setup(w) {
    w.ground(0, 330)
    w.ground(410, W)
    w.door(890)
  },
  update(w) {
    const { player: p, vars: v } = w
    w.once('vanish', w.right > 150, () => {
      w.tools.push({ kind: 'eraser', x0: p.x - 10, x1: p.x + 60, y: FLOOR - 24, at: w.t, dur: 0.3 })
      w.sounds.push('erase')
      w.invisible = true
      v.last = p.x
    })
    if (w.invisible) {
      if (p.grounded && Math.abs(p.x - v.last!) > 18) {
        v.last = p.x
        w.prints.push({ x: p.x + 10, y: p.y + p.h, at: w.t, dust: false })
      }
      if (p.grounded && v.air) w.prints.push({ x: p.x + 10, y: p.y + p.h, at: w.t, dust: true })
      v.air = Number(!p.grounded)
    }
    w.once('stranger', w.right > 470, () => {
      w.walker = { x: 850, dir: -1 }
      v.step = 850
      w.note('Wait. Whose footprints are those?', 640, 200)
    })
    const s = w.walker
    if (!s) return
    s.x = Math.max(415, s.x + s.dir * (s.dir < 0 ? 170 : 215) * STEP)
    if (Math.abs(s.x - v.step!) > 18) {
      v.step = s.x
      w.prints.push({ x: s.x + 10, y: FLOOR, at: w.t, dust: false })
    }
    w.once('turn', p.x > s.x + 50, () => { s.dir = 1; w.note('He likes you!', 640, 200) })
  },
}

const LEDGE = { x: 760, y: 240, w: 200, h: 18 }
const bePatient: Level = {
  name: 'Please be patient',
  taunts: [
    'Your exit is loading. Please wait.',
    'Good things come to those who wait. Also boulders.',
    'It’s only a loading bar. Don’t climb on it.',
  ],
  setup(w) {
    w.ground(0, W)
    w.door(890, { lift: FLOOR - 240 })
    w.coin = { x: 175, y: 330 }
    w.bar = { x: 250, y: 330, w: 400, h: 26, progress: 0, label: 'Loading exit' }
    w.solids.push({ kind: 'bar', x: 250, y: 330, w: 0, h: 26, oneWay: true })
    Object.assign(w.vars, { clock: 0, loss: 0, ledge: 0, vy: 0, roll: 0 })
    if (w.mem.flags.has('dropped')) {
      w.loadingLedge = { ...LEDGE, progress: 0, label: 'Ledge' }
      w.after(0, () => w.note('I fixed the bar. The ledge needs an update, though.', W / 2, 130))
    } else w.solids.push({ kind: 'ledge', ...LEDGE })
  },
  update(w) {
    const { player: p, vars: v, bar, mem } = w
    if (w.coin && hits(p, { x: w.coin.x - 12, y: w.coin.y - 12, w: 24, h: 24 })) {
      w.charge(10, w.coin.x, w.coin.y)
      w.coin = undefined
      w.sounds.push('flag')
      w.note('A coin! It costs 10 deaths.', W / 2, 130)
    }
    if (!w.moved) return
    v.clock! += STEP
    const fill = w.solids.find((s) => s.kind === 'bar')
    if (bar && fill) {
      bar.progress = Math.max(0, Math.min(0.99, v.clock! / 3) - v.loss!)
      fill.w = bar.w * bar.progress
      const standing = p.grounded && Math.abs(p.y + p.h - fill.y) < 1

      // First time: the bar vanishes right before the point where the ledge is in reach.
      if (!mem.flags.has('dropped')) {
        w.once('drop', w.right > 588 && p.y + p.h <= fill.y + 1, () => {
          mem.flags.add('dropped')
          w.sounds.push('erase')
          w.tween(0.08, (k) => { v.loss = 0.6 * k })
          w.tween(0.8, (k) => { v.loss = 0.6 * (1 - k) }, 1.2)
          w.after(0.5, () => {
            w.note('Oops. Connection lost. Loading the ledge again...', 450, 190)
            w.solids = w.solids.filter((s) => s.kind !== 'ledge')
            w.loadingLedge = { ...LEDGE, progress: 0, label: 'Ledge' }
          })
          v.clock = 3
        })
      } else if (w.loadingLedge && v.loss === 0) {
        // From then on: hold out on the bar while the ledge loads.
        w.once('ledge', standing && w.right > 540 && v.clock! > 3, () => {
          v.ledge = STEP
          w.after(1.2, () => {
            w.boulder = { x: 285, y: -40, r: 30 }
            v.roll = 290
            w.note('Here’s something to pass the time.', 450, 190)
          })
        })
      }
      w.once('loaded', v.clock! > 9 && !w.has('ledge'), () => {
        w.bar = undefined
        w.solids = w.solids.filter((s) => s !== fill)
        w.note('Done! Your boulder is ready.', W / 2, 190)
        w.boulder = { x: -40, y: FLOOR - 30, r: 30 }
        v.roll = 330
        w.sounds.push('thud')
      })
    }
    if (v.ledge && w.loadingLedge) {
      v.ledge += STEP
      w.loadingLedge.progress = Math.min(1, v.ledge / 4)
      if (v.ledge > 4) {
        w.loadingLedge = undefined
        w.solids.push({ kind: 'ledge', ...LEDGE })
        w.sounds.push('flag')
      }
    }
    const b = w.boulder
    if (b) {
      const onBar = fill && b.x > fill.x && b.x < fill.x + fill.w && b.y <= fill.y - b.r + 1
      const floor = (onBar ? fill.y : FLOOR) - b.r
      v.vy! += 2000 * STEP
      b.y += v.vy! * STEP
      if (b.y >= floor) {
        if (v.vy! > 300) w.sounds.push('thud')
        b.y = floor
        v.vy = 0
      }
      b.x += (b.y < 200 ? 0 : v.roll!) * STEP
      if (b.x > W - b.r) v.roll = -330
      if (b.x < b.r && v.roll! < 0) v.roll = 330
    }
  },
}

/** Boss phases: 0 track the player, 1 take aim, 2 stab, 3 stuck, 4 pull out, 5 enter. */
const HOVER = 150
const bossFight: Level = {
  name: 'Boss fight',
  taunts: [
    'Enough. I’ll do this myself.',
    'Those chains hold up your door. Please don’t let me hit them.',
    'I never miss. That’s the problem with pegs.',
  ],
  setup(w) {
    w.ground(0, W)
    w.door(860, { lift: 200 })
    w.chains = [230, 450, 670].map((x) => ({ x, broken: false }))
    w.pencils.push({ x: 400, tip: -80 })
    Object.assign(w.vars, { phase: 5, clock: 0, hits: 0 })
  },
  update(w) {
    const { player: p, vars: v } = w
    const c = w.pencils[0]
    if (!c || !w.moved || v.phase === 9) return
    v.clock! += STEP
    const pen = Boolean(c.pen)
    const next = (phase: number) => { v.phase = phase; v.clock = 0 }
    const k = (dur: number) => Math.min(1, v.clock! / dur)
    c.shaking = v.phase === 1

    const land = () => {
      const x = c.x + PENCIL_W / 2
      w.sounds.push('thud')
      // The landing spot of the door stays intact.
      if (x < 790) w.cut(x - 24, x + 24)
      const chain = w.chains.find((q) => !q.broken && Math.abs(q.x - x) < 36)
      if (!chain) return
      chain.broken = true
      v.hits!++
      w.sounds.push('scribble')
      if (v.hits! < 3) {
        w.note(v.hits === 1 ? 'You made me do that!' : 'Stop standing next to things!', W / 2, 130)
        return
      }
      next(9)
      w.note('SNAP. My favourite pencil.', W / 2, 130)
      const door = w.doors[0]!
      w.tween(0.4, (q) => { door.lift = 200 * (1 - q * q) })
      w.after(0.4, () => w.sounds.push('thud'))
      // From here on the pencil is only scenery.
      w.pencils = []
      const broken = { x: c.x, tip: FLOOR, tilt: 0 }
      w.debris = broken
      w.tween(0.9, (q) => { broken.tilt = q * 1.2; broken.tip = FLOOR + 700 * q * q })
      w.after(1.2, () => {
        w.note('Fine. I also own a PEN.', W / 2, 130)
        w.pencils = [{ x: 200, tip: -80, pen: true }]
        next(5)
      })
    }

    if (v.phase === 5) {
      const dur = pen ? 3 : 0.6
      c.tip = -80 + (HOVER + 80) * k(dur)
      if (v.clock! > dur) next(0)
    } else if (v.phase === 0) {
      const target = Math.max(0, Math.min(W - PENCIL_W, p.x + p.w / 2 - PENCIL_W / 2))
      const move = 420 * STEP
      c.x += Math.max(-move, Math.min(move, target - c.x))
      if (v.clock! > (pen ? 0.35 : 1.1 - v.hits! * 0.15)) next(1)
    } else if (v.phase === 1) {
      if (v.clock! > (pen ? 0.3 : 0.4)) next(2)
    } else if (v.phase === 2) {
      c.tip = HOVER + (FLOOR - HOVER) * k(0.14)
      if (v.clock! > 0.14) { next(3); land() }
    } else if (v.phase === 3) {
      if (v.clock! > 0.3) next(4)
    } else if (v.phase === 4) {
      c.tip = FLOOR + (HOVER - FLOOR) * k(0.25)
      if (v.clock! > 0.25) next(0)
    }
  },
}

const congratulations: Level = {
  name: 'Congratulations!',
  freshKeys: true,
  taunts: [
    'You did it! Enjoy the moment.',
    'Why did you move? You had already won.',
    'Some people just can’t enjoy a moment.',
  ],
  setup(w) {
    w.ground(0, W)
    w.confetti = true
    w.door(700, { label: 'NEXT LEVEL' })
    ;[...'CONGRATULATIONS!'].forEach((ch, i) => w.letters.push({ ch, x: i * 60, y: 180, w: 60, h: 64 }))
  },
  update(w) {
    w.once('collapse', w.moved, () => {
      w.confetti = false
      w.sounds.push('erase')
      w.letters.forEach((l, i) => {
        w.tween(0.45, (k) => { l.y = 180 + (FLOOR - 64 - 180) * k * k }, 0.15 + (i % 4) * 0.06)
      })
    })
    if (w.has('collapse')) return
    w.once('waiting', w.t > 3, () => w.note('...you’re still standing there?', W / 2, 130))
    if (w.t > 5) w.win()
  },
}

const dejaVu: Level = {
  name: 'A simple warm-up, again',
  taunts: [
    'One hurdle, one door. You know this one.',
    'You were so careful. That was the mistake.',
    'What would you have done before you met me?',
  ],
  setup(w) {
    w.ground(0, W)
    w.solids.push({ kind: 'box', x: 300, y: FLOOR - 40, w: 40, h: 40 })
    w.door(850)
    w.vars.still = 0
  },
  update(w) {
    // Only clever behaviour is punished: hesitating, climbing the box, jumping over imaginary holes.
    const { player: p, vars: v } = w
    v.still = p.grounded && Math.abs(p.vx) < 40 ? v.still! + STEP : 0
    w.once('climb', p.grounded && p.y + p.h < FLOOR - 30, () => {
      w.drawSpikes(300, 40, 0.06)
      w.spikes[0]!.y = FLOOR - 40
      w.note('Why would you stand on it?', W / 2, 130)
    })
    w.once('hesitate', v.still > 0.45 && p.x > 150, () => {
      w.note(p.x > 700 ? 'It wasn’t going to run away.' : 'What are you waiting for?', W / 2, 130)
      w.erase(p.x - 25, p.x + 45)
    })
    w.once('paranoid', w.airborne && p.vy < -300 && p.x > 345, () => {
      w.note('There was no hole. Yet.', W / 2, 130)
      w.stab(p.x + p.vx * 0.18 - 12)
    })
  },
}

const outOfInk: Level = {
  name: 'Out of ink',
  taunts: [
    'Ink is expensive. You get five jumps.',
    'Five jumps. Six obstacles. I did the maths.',
    'Have some coffee. You look pale.',
  ],
  setup(w) {
    w.ground(0, 170)
    w.ground(230, 262)
    w.ground(322, 540)
    w.ground(600, 632)
    w.ground(692, W)
    w.spikes.push({ x: 410, y: FLOOR, w: 40, h: 32, grow: 1 })
    w.solids.push({ kind: 'box', x: 780, y: FLOOR - 50, w: 36, h: 50 })
    w.door(890)
    w.coffee = { x: 482 }
    w.ink = 5
    w.vars.dry = 0
  },
  update(w) {
    const { player: p, vars: v } = w
    if (w.coffee && hits(p, { x: w.coffee.x, y: FLOOR - 24, w: 20, h: 24 })) {
      w.coffee = undefined
      w.speed = 420
      w.sounds.push('run')
      w.note('That wasn’t ink. That was COFFEE.', W / 2, 130)
    }
    v.dry = w.ink === 0 && p.grounded ? v.dry! + STEP : 0
    w.once('dry', v.dry > 0.6, () => w.note('Empty. What a shame.', W / 2, 130))
    if (v.dry > 2.5) w.kill('ink')
  },
}

const BUDDY_STOPS = [190, 400, 600, 785, 918]
const peerReview: Level = {
  name: 'Peer review',
  taunts: [
    'I drew you a friend. He knows the way.',
    'He was only trying to help.',
    'Listen to him. Or don’t. I’m only the artist.',
  ],
  setup(w) {
    w.ground(0, W)
    // Right at the edge, so that the last jump cannot carry you past it.
    w.door(918)
    w.buddy = { x: 190, y: FLOOR - 46, vx: 0, vy: 0, face: 1, stride: 0, grounded: true, stop: 0, say: 'This way!' }
    w.vars.lie = Number(!w.mem.flags.has('burned'))
    if (!w.vars.lie) w.after(0, () => w.note('He says he’s sorry. Can you forgive him?', W / 2, 130))
  },
  update(w) {
    const { player: p, vars: v, mem } = w
    const lie = v.lie === 1
    const mid = p.x + p.w / 2
    const b = w.buddy
    if (b) {
      const goal = BUDDY_STOPS[b.stop]!
      if (b.grounded && b.x >= goal && p.x > goal - (b.stop === 0 ? 105 : 125)) {
        const jumps = b.stop !== 2 || lie
        b.stop++
        b.say = b.stop === 3 ? (lie ? 'Jump! Trust me!' : 'Just walk. Sorry!') : b.stop === 4 && !lie ? 'Jump! Really!' : 'Jump!'
        if (jumps) { b.vy = -680; b.grounded = false }
      }
      b.vx = !b.grounded || b.x < BUDDY_STOPS[b.stop]! ? 260 : 0
      b.x += b.vx * STEP
      if (b.grounded) b.stride += b.vx * STEP
      else {
        b.vy += 2000 * STEP
        b.y += b.vy * STEP
        if (b.y >= FLOOR - 46) { b.y = FLOOR - 46; b.grounded = true }
      }
      if (b.x >= 918) w.buddy = undefined
    }

    // Three of his four jumps are good advice.
    w.once('hole1', p.grounded && mid > 230 && mid < 290, () => w.erase(215, 305))
    w.once('spikes', p.grounded && w.right > 440 && p.x < 490, () => w.drawSpikes(425, 80, 0.05))
    w.once('hole2', p.grounded && mid > 815 && mid < 865, () => w.erase(805, 875))
    w.once('burned', w.airborne && p.vy < -300 && p.x > 585 && p.x < 740, () => {
      mem.flags.add('burned')
      w.stab(p.x + p.vx * 0.18 - 12)
      w.note('Peer pressure!', W / 2, 130)
    })

    // Seeing through the lie hurts his feelings: he locks the door from inside.
    w.once('betrayed', lie && !w.has('burned') && p.grounded && p.x > 745, () => {
      const door = w.doors[0]!
      door.locked = true
      door.label = 'OCCUPIED'
      if (w.buddy) w.buddy.say = 'You didn’t trust me?!'
      w.note('Now you’ve hurt his feelings.', W / 2, 130)
      w.tear = 480
      w.sounds.push('erase')
      w.after(2.4, () => { door.locked = false; door.label = 'fine.'; w.sounds.push('flag') })
    })
    if (w.tear !== undefined) w.tear += 150 * STEP
  },
}

const lastPage: Level = {
  name: 'The last page',
  taunts: [
    'I’m running out of paper. This is YOUR fault.',
    'These are all my old drawings. Mind the teeth.',
    'Run! I’m not even angry anymore. Just run!',
  ],
  setup(w) {
    w.width = 2600
    const land = [[0, 340], [480, 800], [1120, 1260], [1520, 1640], [2030, 2600]] as const
    for (const [a, b] of land) w.ground(a, b)
    w.solids.push({ kind: 'box', x: 300, y: FLOOR - 40, w: 40, h: 40 })
    w.door(640, { bites: true, label: 'EXIT' })
    w.hud.deaths = false
    w.solids.push({ kind: 'counter', x: 900, y: 400, w: 120, h: 32, oneWay: true })
    w.solids.push({ kind: 'ground', x: 1260, y: PIT.y, w: 260, h: H - PIT.y })
    w.spikes.push({ x: 1260, y: PIT.y, w: 260, h: 32, grow: 1 })
    w.solids.push({ kind: 'body', x: 1400 - BODY_MARGIN, y: 430, w: 20 + BODY_MARGIN * 2, h: 46, oneWay: true })
    w.bar = { x: 1640, y: FLOOR, w: 320, h: 26, progress: 0, label: 'Loading floor' }
    w.solids.push({ kind: 'bar', x: 1640, y: FLOOR, w: 0, h: 26, oneWay: true })
    w.tear = -260
    w.vars.wasUp = 0
  },
  update(w) {
    const { player: p, vars: v } = w
    const bar = w.bar!
    w.once('load', w.right > 1490, () => w.tween(1, (k) => {
      bar.progress = k
      w.solids.find((s) => s.kind === 'bar')!.w = bar.w * k
    }))
    if (w.moved && !w.has('stop')) w.tear! += 200 * STEP
    w.once('stop', p.x > 2060 && p.grounded, () => {
      w.note('Stop. That’s it. No more paper.', W / 2, 130)
      w.after(2.2, () => {
        w.gift = { x: 2330, tip: -60 }
        w.note('Here. You draw it.', W / 2, 130)
        w.tween(1.6, (k) => { w.gift!.tip = -60 + (FLOOR + 60) * k })
      })
    })
    const gift = w.gift
    w.once('take', gift !== undefined && gift.tip >= FLOOR && Math.abs(p.x + 10 - gift.x) < 40, () => {
      w.gift = undefined
      w.sketch = { x: 2470, strokes: 0 }
      w.sounds.push('flag')
      w.note('Jump to draw a line.', W / 2, 130)
      v.wasUp = 1
    })
    const sketch = w.sketch
    if (sketch && w.airborne && !v.wasUp) {
      sketch.strokes++
      w.sounds.push('scribble')
      if (sketch.strokes === 3) w.note('Your lines are wobbly. ...It’s nice.', W / 2, 130)
      if (sketch.strokes === 5) {
        w.sketch = undefined
        w.door(sketch.x)
        w.note('No tricks this time. Go on.', W / 2, 130)
      }
    }
    v.wasUp = Number(w.airborne)
  },
}

// ---- Notebook two: every level is another kind of paper ----

const mathsHomework: Level = {
  name: 'Maths homework',
  paper: 'squared',
  taunts: [
    'Example: 2 + 2 = 22. Easy.',
    'No, no. Look at my example again.',
    'Plus means: put them next to each other!',
  ],
  setup(w) {
    w.width = 1660
    const land = [[0, 200], [460, 640], [900, 1080], [1340, 1660]] as const
    for (const [a, b] of land) w.ground(a, b)
    const sums = [['3 + 4 = ?', '7', '34'], ['1 + 9 = ?', '19', '10'], ['5 + 5 = ?', '10', '55']] as const
    sums.forEach(([sum, near, far], i) => {
      const x = land[i]![1]
      w.captions.push({ text: sum, x: x + 130, y: 270, size: 40 })
      for (const [label, dx] of [[near, 50], [far, 140]] as const) {
        w.solids.push({ kind: 'tile', x: x + dx, y: 400, w: 70, h: 36, oneWay: true, label })
      }
    })
    w.door(1560)
  },
  update(w) {
    const { player: p } = w
    // For the third sum he has looked it up, and says so before you jump.
    w.once('learned', p.x > 880, () => w.note('Wait. I looked it up. Plus works differently!', W / 2, 130))
    const on = w.solids.find((s) => s.kind === 'tile' && p.grounded && Math.abs(p.y + p.h - s.y) < 1 && w.right > s.x && p.x < s.x + s.w)
    if (!on || ['34', '19'].includes(on.label!) || (on.label === '10' && on.x > 900)) return
    w.solids = w.solids.filter((s) => s !== on)
    w.drop()
    w.sounds.push('erase')
    w.note(on.x > 900 ? '55? Don’t be silly.' : `${on.label}?! Wrong!`, W / 2, 130)
  },
}

const NOTE_X = Array.from({ length: 7 }, (_, i) => 200 + i * 90)
const sheetMusic: Level = {
  name: 'Sheet music',
  paper: 'staves',
  noteY: 96,
  taunts: [
    'Listen to the beat. It’s all about timing.',
    'You have no rhythm. None.',
    'Every other note falls. One, two, one, two...',
  ],
  setup(w) {
    w.ground(0, W)
    w.door(880)
    for (const x of NOTE_X) w.pencils.push({ x, tip: 250, note: true })
    Object.assign(w.vars, { since: 0, beat: 0, length: 0.62, hold: -1, step: 0 })
  },
  update(w) {
    const { player: p, vars: v } = w
    if (p.grounded && Math.floor(p.stride / 42) !== v.step) {
      v.step = Math.floor(p.stride / 42)
      w.sounds.push(`note${4 + Math.floor(p.x / 100)}`)
    }
    w.once('faster', p.x > 420, () => w.note('Accelerando! That means: run.', W / 2, 96))

    if (v.hold! < 0) {
      v.since! += STEP
      if (v.since! >= v.length!) {
        v.since = 0
        v.beat!++
        v.length = w.has('faster') ? 0.5 : 0.62
        w.sounds.push(`note${v.beat! % 2 ? 0 : 2}`)
      }
      const s = v.since!
      const down = s < 0.08 ? (s / 0.08) ** 2 : s < 0.25 ? 1 : Math.max(0, 1 - (s - 0.25) / 0.12)
      w.pencils.forEach((c, i) => { c.tip = 250 + (FLOOR - 250) * (i % 2 === v.beat! % 2 ? down : 0) })
      w.once('fermata', p.x > 606 && p.grounded, () => {
        v.hold = 0
        w.note('Fermata! Nobody. Moves.', W / 2, 96)
      })
      return
    }
    // The long rest: hold still until he lets you go.
    v.hold! += STEP
    if (v.hold! < 2) {
      for (const c of w.pencils) c.tip = Math.max(250, c.tip - 1500 * STEP)
      w.once('fidget', v.hold! > 0.4 && (Math.abs(p.vx) > 30 || w.airborne), () => {
        const c = { x: p.x - 12 + p.vx * 0.08, tip: 250, note: true }
        w.pencils.push(c)
        w.tween(0.08, (k) => { c.tip = 250 + (FLOOR - 250) * k })
        w.sounds.push('note0', 'thud')
      })
      return
    }
    w.once('bow', !w.has('fidget'), () => { w.note('...and bow. Thank you.', W / 2, 96); w.sounds.push('note7') })
  },
}

const terms: Level = {
  name: 'Terms and conditions',
  paper: 'contract',
  noteX: 575,
  taunts: [
    'Just accept the terms. Everybody does.',
    'It was all in paragraph 3.',
    'Nobody ever reads it. I love that.',
  ],
  setup(w) {
    w.ground(0, W)
    const clause = (x: number, y: number, width: number, label: string) =>
      w.solids.push({ kind: 'clause', x, y, w: width, h: 20, oneWay: true, label })
    clause(200, 340, 230, '§1 This line is perfectly safe to stand on.')
    clause(490, 260, 220, '§2 This line is only valid for one second.')
    clause(180, 180, 250, '§3 Whoever agrees gives up any right to a floor.')
    clause(750, 180, 120, '§4 Doors do not fall.')
    w.boxes.push(
      { x: 215, y: 84, w: 30, h: 30, label: 'I agree', checked: false },
      { x: 815, y: 140, w: 14, h: 14, label: 'no, thanks', checked: false },
    )
    // At the very edge, so that anyone dropping from paragraph 4 lands in it.
    w.door(918, { locked: true, label: 'SIGN FIRST' })
    w.vars.stood = 0
  },
  update(w) {
    const { player: p, vars: v } = w
    const [agree, decline] = w.boxes as [World['boxes'][0], World['boxes'][0]]
    const door = w.doors[0]!
    w.once('unsigned', w.right > 900 && p.y > 300 && !agree.checked, () => w.note('Please accept the terms first.', 575, 130))

    const line = w.solids.find((s) => s.label?.startsWith('§2'))
    if (line && p.grounded && Math.abs(p.y + p.h - line.y) < 1 && p.x > 460) {
      v.stood! += STEP
      if (v.stood! > 1) {
        w.solids = w.solids.filter((s) => s !== line)
        w.drop()
        w.sounds.push('erase')
        w.after(1.5, () => { v.stood = 0; w.solids.push(line) })
      }
    } else v.stood = 0

    if (!agree.checked && hits(p, agree)) {
      agree.checked = true
      door.locked = false
      door.label = 'OPEN'
      w.sounds.push('flag')
      w.note('Thank you! Paragraph 3 applies.', 575, 130)
      w.after(0.5, () => w.erase(0, W))
    }
    // Every cookie banner ever: the small button does not want to be clicked.
    const near = Math.hypot(p.x + 10 - decline.x - 7, p.y + 23 - decline.y - 7) < 85
    if (near) {
      const spots = [[815, 140], [600, 90], [900, 110], [700, 330]] as const
      v.spot = ((v.spot ?? 0) + 1) % spots.length
      ;[decline.x, decline.y] = spots[v.spot]!
      w.sounds.push('run')
      w.once('decline', true, () => { if (!agree.checked) w.note('Are you sure? Are you REALLY sure?', 575, 130) })
    }
  },
}

const comicStrip: Level = {
  name: 'Comic strip',
  paper: 'comic',
  taunts: [
    'Sorry, the last panel is a bit of a spoiler.',
    'Told you. It’s right there in the picture.',
    'What happens in panel 2 matters in panel 4.',
    'Keep an eye on the last panel while you play.',
  ],
  setup(w) {
    w.ground(0, W)
    w.spikes.push({ x: 345, y: FLOOR, w: 40, h: 32, grow: 1 })
    w.umbrella = { x: 365, y: 265 }
    w.banana = { x: 600 }
    w.door(900)
    w.prophecy = { umbrella: false, banana: false }
  },
  update(w) {
    const { player: p } = w
    const future = w.prophecy!
    if (w.umbrella && hits(p, { x: w.umbrella.x - 15, y: w.umbrella.y - 15, w: 30, h: 30 })) {
      w.umbrella = undefined
      future.umbrella = true
      w.sounds.push('flag')
      w.note('An umbrella! Very safe. Very slow.', 360, 130)
    }
    if (w.banana && hits(p, { x: w.banana.x - 8, y: FLOOR - 10, w: 16, h: 10 })) {
      w.banana = undefined
      future.banana = true
      w.sliding = true
      w.speed = future.umbrella ? 230 : 560
      w.sounds.push('run')
    }
    // Only the undignified way is fast enough.
    const doomed = future.umbrella || !future.banana
    w.once('anvil', w.right > 775, () => {
      const a = { x: 760, y: -50, w: 56, h: 40 }
      w.anvil = a
      w.tween(0.26, (k) => {
        if (doomed) a.x = p.x - 18
        a.y = -50 + (FLOOR - 40 + 50) * k * k
      })
      w.after(0.26, () => { w.sounds.push('thud'); if (doomed) w.kill('anvil') })
    })
  },
}

const HURDLE = { x: 300, y: FLOOR - 40, w: 40, h: 40 }
const myTurn: Level = {
  name: 'My turn',
  paper: 'blank',
  freshKeys: true,
  taunts: [''],
  setup(w) {
    w.held = w.invisible = true
    w.player.x = 0
    w.hud.deaths = false
    w.solids.push({ kind: 'box', ...HURDLE })
    w.door(850)
    w.captions.push({ text: '', x: W / 2, y: 84, size: 23 }, { text: '', x: 110, y: 40, size: 24 })
    w.vars.pen = 480
    startRound(w)
  },
  update(w) {
    const { vars: v, mem } = w
    const round = mem.round ?? 0
    const r = w.runner
    const e = w.eraser
    if (e) {
      e.x = Math.max(e.w / 2, Math.min(W - e.w / 2, e.x + (Number(w.input.right) - Number(w.input.left)) * 520 * STEP))
      v.pen = e.x
      if (w.pressed && !e.used && r) {
        e.used = true
        w.erase(e.x - e.w / 2, e.x + e.w / 2)
      }
    }
    if (!r) return
    v.clock! += STEP
    if (v.clock! < 0.9) return

    const mid = r.x + 10
    const solid = (x: number) => w.solids.some((s) => s.kind === 'ground' && x > s.x && x < s.x + s.w)
    const jump = (speed: number) => { r.vy = -680; r.vx = speed; r.grounded = false; w.sounds.push('jump') }
    if (r.grounded) {
      const onBox = r.y + 46 < FLOOR - 20
      const base = v.speed!
      if (onBox) {
        v.rest! += STEP
        r.vx = 0
        if (v.rest! > 0.25) jump(base)
      } else if (!solid(mid)) {
        jump(base)
        if (e?.used) w.note('Ha! Too slow!', W / 2, 130)
      } else if (mid < HURDLE.x && round < 3) {
        // He picks the first plan whose landing spot still exists.
        const plans = [
          { from: 245, speed: base, land: 245 + base * 0.68 },
          { from: 320 - 0.615 * base, speed: base, land: 320 + base * 0.735 },
          { from: 245, speed: 260, land: 422 },
        ]
        if (round === 1) plans.unshift(plans.splice(1, 1)[0]!)
        const plan = plans.find((q) => solid(q.land - 14) && solid(q.land + 14)) ?? plans[0]!
        const d = plan.from - mid
        if (Math.abs(d) < base * STEP * 1.5) jump(plan.speed)
        else r.vx = Math.sign(d) * base
      } else {
        r.vx = base
        if (!solid(mid + 22)) jump(base)
      }
    }
    if (r.vx) r.face = Math.sign(r.vx)
    r.x += r.vx * STEP
    if (r.grounded) r.stride += Math.abs(r.vx) * STEP
    else {
      const feet = r.y + 46
      r.vy = Math.min(1100, r.vy + 2000 * STEP)
      r.y += r.vy * STEP
      const now = r.y + 46
      const center = r.x + 10
      const lands = (top: number, ok: boolean) => {
        if (!ok || r.vy < 0 || feet > top + 1 || now < top) return
        r.y = top - 46
        r.vy = v.rest = 0
        r.grounded = true
        w.sounds.push('land')
      }
      lands(HURDLE.y, round < 3 && r.x + 20 > HURDLE.x && r.x < HURDLE.x + HURDLE.w)
      lands(FLOOR, solid(center))
    }

    if (r.y > H + 40) {
      w.runner = undefined
      mem.round = round + 1
      w.sounds.push('die')
      w.note(['Hey!! There was no hole there!', 'That’s not FUNNY!', 'Okay! Okay. I get it now.'][round]!, W / 2, 130)
      w.after(1.6, () => startRound(w))
    } else if (r.x > 850) {
      if (round >= 3) w.win()
      else {
        w.runner = undefined
        w.note('See? Easy. Told you.', W / 2, 130)
        w.after(1.3, () => w.retry('escaped'))
      }
    }
  },
}
function startRound(w: World) {
  const round = w.mem.round ?? 0
  w.solids = w.solids.filter((s) => s.kind !== 'ground' && (round < 3 || s.kind !== 'box'))
  w.ground(0, W)
  w.runner = { x: 40, y: FLOOR - 46, vx: 0, vy: 0, face: 1, stride: 0, grounded: true }
  Object.assign(w.vars, { clock: 0, rest: 0, speed: [260, 260, 380, 110][round]! })
  w.eraser = round < 3 ? { x: w.vars.pen!, w: 90, used: false } : undefined
  w.captions[0]!.text = round < 3 ? 'You have the eraser. Left and right to aim, jump to erase. One hole per run!' : 'No eraser this time. Let him go.'
  w.captions[1]!.text = `His deaths: ${round}`
  w.note([
    'Pathetic. Watch how a PROFESSIONAL does it.',
    'I’ll climb the box this time. I’m not stupid.',
    'Then I’ll just be FASTER.',
    'May I... leave now, please?',
  ][round]!, W / 2, 130)
}

// ---- Notebook three: property of Turbo Yvette ----
// She shouts in crayon. The artist whispers in the bottom margin.

const HERS = { paper: 'crayon', noteY: 492, noteSize: 28 } as const
const aside = (w: World, text: string) => w.note(text, W / 2, HERS.noteY, HERS.noteSize)

const pretty: Level = {
  ...HERS,
  name: 'I MADE IT PRETTY!',
  taunts: [
    'That’s my little sister. I’m so sorry. She had cola.',
    'Not everything she draws is good for you.',
    'Don’t tell her the horse looks like a potato.',
  ],
  setup(w) {
    w.width = 1720
    w.ground(0, 900)
    w.ground(1120, 1720)
    w.door(1400)
    w.shout('HELLO! I’M YVETTE!')
  },
  update(w) {
    const { player: p } = w
    const mid = p.x + p.w / 2
    w.once('flower', w.right > 190, () => { w.shout('FLOWER!'); w.flowers.push({ x: 320 }) })
    w.once('horse', w.right > 600, () => { w.shout(''); w.dropWord('HORSE!', 640, 180, 0.32) })
    // The second flower is the only way across.
    w.once('flower2', w.right > 780, () => { w.shout('FLOWER AGAIN!'); w.flowers.push({ x: 882 }) })
    w.once('rainbow', p.x > 1130, () => {
      w.shout('RAINBOW! CACTUS!')
      w.rainbow = { x: 1275 }
      w.drawSpikes(1590, 130)
    })
    const flower = p.grounded && w.flowers.find((f) => Math.abs(f.x - mid) < 17)
    if (flower) {
      w.bounce(1000)
      if (flower.x < 400) w.once('sun', true, () => { w.shout('SUN!', false, 720); w.sun = { x: 455, y: 120, r: 48 } })
    }
    if (w.rainbow && p.grounded && Math.abs(w.rainbow.x - mid) < 24) {
      w.sliding = true
      w.speed = 480
      w.bounce(720)
      w.shout('WHEEEE!')
    }
  },
}

const OUTFITS = ['tutu', 'clown', 'dress'] as const
const dressUp: Level = {
  ...HERS,
  name: 'DRESS-UP!',
  taunts: [
    'She changes your clothes every time you jump. Don’t ask me.',
    'It’s always the same order. I’ve been through this.',
    'You look... no. I’m not saying anything.',
  ],
  setup(w) {
    w.width = 1230
    w.ground(0, 260)
    w.ground(500, 860)
    w.ground(930, 1230)
    w.spikes.push({ x: 630, y: FLOOR, w: 40, h: 32, grow: 1 })
    // Against the edge: the tutu must not float past it.
    w.door(1190)
    w.shout('LET’S PLAY DRESS-UP!')
    w.vars.seen = 0
  },
  update(w) {
    const { player: p, vars: v } = w
    const door = w.doors[0]!
    if (w.jumps !== v.seen) {
      v.seen = w.jumps
      w.outfit = OUTFITS[(w.jumps - 1) % 3]
      w.shout({ tutu: 'TUTU!', clown: 'CLOWN SHOES!', dress: 'PRINCESS!' }[w.outfit!])
      w.fallGravity = w.outfit === 'tutu' ? 500 : w.outfit === 'dress' ? 2800 : 2000
      w.fallSpeed = w.outfit === 'tutu' ? 150 : 1100
      w.grip = w.outfit === 'clown' ? 0.07 : 1
      w.speed = w.outfit === 'dress' ? 190 : 260
    }
    door.locked = w.outfit === 'dress'
    w.once('stuck', door.locked && w.right > door.x + 6 && p.grounded, () => {
      w.shout('YOU’RE TOO FLUFFY!')
      aside(w, 'The dress doesn’t fit through. Obviously.')
    })
  },
}

const FLUFF_DELAY = 0.7
const mrFluff: Level = {
  ...HERS,
  name: 'THIS IS MR. FLUFF!',
  taunts: [
    'He does exactly what you do. Just later.',
    'She’s going to cry. Fix it. FIX IT!',
    'He’s slow. Let him catch up before anything scary.',
    'Jump over things that look wobbly. He’ll jump too.',
  ],
  setup(w) {
    w.width = 1360
    w.ground(0, 260)
    w.solids.push({ kind: 'sketch', x: 260, y: FLOOR, w: 100, h: 16 })
    w.ground(360, 1000)
    w.ground(1080, 1360)
    w.pencils.push({ x: 860, tip: 200 })
    w.door(1240, { locked: true, label: 'BOTH OF YOU!' })
    w.pet = { ...w.player, x: 30 }
    w.shout('THIS IS MR. FLUFF! HE LOVES YOU!')
  },
  update(w) {
    const { player: p } = w
    const trace = w.trace
    const behind = trace[trace.length - 1 - Math.round(FLUFF_DELAY / STEP)]
    const pet = w.pet!
    if (behind) w.pet = { ...behind }
    else if (w.moved) pet.x = Math.min(70, pet.x + 80 * STEP)

    const bridge = w.solids.find((s) => s.kind === 'sketch')
    w.once('bridge', bridge !== undefined && p.grounded && w.right > 266 && p.x < 354, () => w.after(0.45, () => {
      w.solids = w.solids.filter((s) => s !== bridge)
      w.sounds.push('erase')
    }))
    w.once('oops', p.x > 660, () => w.dropWord('OOPS!', 480, 105, 0.4))
    const beat = w.t % 1.4
    const c = w.pencils[0]!
    c.tip = beat < 0.1 ? 200 + 220 * (beat / 0.1) ** 2 : beat < 0.22 ? FLOOR : Math.max(200, FLOOR - (beat - 0.22) * 1600)

    const q = w.pet!
    const body = { x: q.x, y: q.y, w: 20, h: 46 }
    const falls = q.grounded && behind && !w.solids.some((s) => Math.abs(s.y - q.y - 46) < 3 && q.x + 20 > s.x && q.x < s.x + s.w)
    const flat = w.words.some((word) => hits(body, word)) || hits(body, { x: c.x + 5, y: -100, w: PENCIL_W - 10, h: c.tip + 100 })
    if (falls || flat) {
      w.shout('MR. FLUFF!!! NOOOO!')
      w.kill('fluff')
    }
    w.once('together', q.x > 1225, () => {
      w.doors[0]!.locked = false
      w.shout('BEST FRIENDS!')
    })
  },
}

const snipSnap: Level = {
  ...HERS,
  name: 'SNIP SNAP!',
  taunts: [
    'WHO gave her scissors?',
    'She numbered the pieces. That’s... actually helpful.',
    'Out of piece 1, into piece 2. Look where 2 is.',
  ],
  setup(w) {
    w.ground(0, 215)
    w.ground(300, 460)
    w.ground(550, W)
    w.spikes.push({ x: 726, y: FLOOR, w: 40, h: 32, grow: 1 })
    w.door(890)
    w.strips = [1, 3, 0, 2]
    w.shout('I FIXED IT!')
  },
  update(w) {
    // Not while the player is between two pieces.
    w.once('again', w.player.x > 570 && w.player.grounded, () => {
      w.strips = [3, 0, 2, 1]
      w.shout('SNIP SNAP! EVEN BETTER!')
      w.sounds.push('erase')
      aside(w, 'Yvette. YVETTE. Put them DOWN.')
    })
  },
}

const notTired: Level = {
  ...HERS,
  name: 'I’m not tired.',
  taunts: [
    'Shh. She’s falling asleep. If there’s no floor: jump. I’ll draw something. Promise.',
    'You have to JUMP. I can’t draw under someone who doesn’t trust me.',
    'When she shouts, there’s light. Remember what you see.',
  ],
  setup(w) {
    w.width = 2290
    // Every landing after a jump in the dark leaves room to stop.
    const land = [[0, 280], [840, 1230], [1290, 1540], [1600, 1720], [2040, 2290]] as const
    for (const [a, b] of land) w.ground(a, b)
    w.spikes.push({ x: 1070, y: FLOOR, w: 40, h: 32, grow: 1 }, { x: 1440, y: FLOOR, w: 40, h: 32, grow: 1 })
    w.door(2190)
    w.dark = 1
    w.shout('i’m not tired.', true)
    Object.assign(w.vars, { used: 0, wake: 1.5 })
  },
  update(w) {
    const { player: p, vars: v } = w
    // She startles awake every few seconds, and for a moment the page is lit.
    const asleep = w.has('last')
    v.wake! -= STEP
    if (v.wake! < 0 && !asleep) {
      v.wake = 3.6
      v.word = ((v.word ?? -1) + 1) % 4
      w.shout(['BANANA!', 'NOT TIRED!', 'DINOSAUR!', 'WHERE’S MR. FLUFF?!'][v.word]!)
      w.tween(0.12, (k) => { w.dark = 1 - 0.55 * k })
      w.tween(0.6, (k) => { w.dark = 0.45 + 0.55 * k }, 0.9)
    }

    // The artist draws under every honest jump, at the last moment.
    const feet = p.y + p.h
    if (w.jumps > v.used! && p.vy > 0 && feet > 325 && feet < FLOOR) {
      const fall = (-p.vy + Math.sqrt(p.vy ** 2 + 4000 * (FLOOR - feet))) / 2000
      const x = p.x + p.vx * fall
      if (!w.solids.some((s) => x + 20 > s.x + 4 && x < s.x + s.w - 4)) {
        v.used = w.jumps
        const s = { kind: 'sketch' as const, x: x - 38, y: FLOOR, w: 96, h: 14, oneWay: true }
        w.solids.push(s)
        w.tools.push({ kind: 'pencil', x0: s.x, x1: s.x + s.w, y: FLOOR, at: w.t, dur: 0.2 })
        w.sounds.push('scribble')
        w.once('thanks', true, () => aside(w, 'See? Now quick, it’s only a sketch!'))
        w.after(1.5, () => { w.solids = w.solids.filter((q) => q !== s) })
      }
    }
    if (p.grounded) v.used = w.jumps
    w.once('last', p.x > 1620, () => {
      w.shout('zzz...', true)
      aside(w, 'She’s asleep. One more big one. I’ve got you.')
    })
    w.once('light', p.x > 2045, () => {
      w.tween(1.2, (k) => { w.dark = Math.min(w.dark, 1 - 0.5 * k) })
      aside(w, 'Good jump. ...Good night, you two.')
    })
  },
}

export const LEVELS: Level[] = [
  warmUp, signs, readCarefully, mindTheGap, giveUp,
  takeABreak, biggestFan, nothingToSee, bePatient, bossFight,
  congratulations, dejaVu, outOfInk, peerReview, lastPage,
  mathsHomework, sheetMusic, terms, comicStrip, myTurn,
  pretty, dressUp, mrFluff, snipSnap, notTired,
]
