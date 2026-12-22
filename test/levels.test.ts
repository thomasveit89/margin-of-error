import { describe, expect, it } from 'vitest'
import { LEVELS } from '../src/levels'
import { World, newMemory, type Input, type Memory } from '../src/world'

type Bot = Generator<Partial<Input>, void>
const play = (level: number, bot: (w: World) => Bot, mem: Memory = newMemory()) => {
  const w = new World(LEVELS[level]!, mem)
  const g = bot(w)
  for (let i = 0; i < 120 * 40 && w.status === 'play'; i++) {
    const r = g.next()
    w.step({ left: false, right: false, jump: false, ...(r.value ?? {}) })
  }
  return w
}
const result = (w: World) => (w.status === 'dead' ? w.cause : w.status)

function* right(w: World, x: number): Bot { while (w.player.x < x) yield { right: true } }
function* left(w: World, x: number): Bot { while (w.player.x > x) yield { left: true } }
function* wait(s: number): Bot { for (let i = 0; i < s * 120; i++) yield {} }
function* jump(w: World, dir: Partial<Input>): Bot {
  yield { ...dir }
  yield { ...dir, jump: true }
  while (!w.player.grounded) yield { ...dir, jump: true }
}
function* hop(w: World): Bot {
  yield {}
  yield { jump: true }
  while (!w.player.grounded) yield {}
}
const R = { right: true }
const L = { left: true }

describe('level 1', () => {
  it('punishes the obvious jump', () => {
    expect(result(play(0, function* (w) { yield* right(w, 250); yield* jump(w, R); yield* wait(2) }))).toBe('fall')
  })
  it('is beatable', () => {
    expect(result(play(0, function* (w) {
      yield* right(w, 170); yield* jump(w, R)
      yield* right(w, 325); yield* jump(w, R)
      yield* right(w, 750); yield* wait(1)
      yield* left(w, 490); yield* jump(w, L)
      yield* left(w, 0)
    }))).toBe('won')
  })
})

describe('level 2', () => {
  const pastSpikes = function* (w: World): Bot {
    yield* right(w, 200); yield* hop(w); yield* wait(0.3)
    yield* right(w, w.spikes[0]!.x - 45); yield* jump(w, R)
  }
  const finish = function* (w: World): Bot { yield* right(w, 735); yield* wait(0.6); yield* right(w, 900) }

  it('punishes the obvious jump', () => {
    expect(result(play(1, function* (w) { yield* right(w, 290); yield* jump(w, R) }))).toBe('spikes')
  })
  it('can be beaten without dying', () => {
    expect(result(play(1, function* (w) {
      yield* pastSpikes(w); yield* right(w, 560); yield* jump(w, R); yield* finish(w)
    }))).toBe('won')
  })
  it('turns the checkpoint honest after it killed you', () => {
    const mem = newMemory()
    expect(result(play(1, function* (w) { yield* pastSpikes(w); yield* right(w, 700) }, mem))).toBe('spikes')
    // jumping over it is now the mistake
    expect(result(play(1, function* (w) { yield* pastSpikes(w); yield* right(w, 560); yield* jump(w, R) }, mem))).toBe('spikes')
    // walking into it saves, then the door squashes anyone who rushes
    expect(result(play(1, function* (w) { yield* pastSpikes(w); yield* right(w, 900) }, mem))).toBe('squashed')
    expect(mem.spawnX).toBe(600)
    expect(result(play(1, finish, mem))).toBe('won')
  })
})

describe('level 3', () => {
  const finish = function* (w: World): Bot { yield* right(w, 520); yield* wait(0.8); yield* right(w, 900) }
  const over = function* (w: World): Bot { yield* right(w, 345); yield* jump(w, R) }

  it('eats people who trust labels', () => {
    expect(result(play(2, (w) => right(w, 900)))).toBe('door')
  })
  it('stabs people who rush and people who dawdle', () => {
    expect(result(play(2, function* (w) { yield* over(w); yield* right(w, 900) }))).toBe('pencil')
    expect(result(play(2, function* (w) { yield* over(w); yield* right(w, 520); yield* wait(3) }))).toBe('pencil')
  })
  it('is beatable, also once the door has learned to jump', () => {
    const mem = newMemory()
    expect(result(play(2, function* (w) { yield* over(w); yield* finish(w) }, mem))).toBe('won')
    expect(mem.flags.has('doorJumped')).toBe(true)
    expect(result(play(2, function* (w) { yield* over(w) }, mem))).toBe('door')
    expect(result(play(2, function* (w) { yield* right(w, 270); yield* hop(w); yield* finish(w) }, mem))).toBe('won')
  })
})

describe('level 4', () => {
  const across = function* (w: World): Bot {
    yield* right(w, 360); yield* jump(w, R); yield* right(w, 545); yield* jump(w, R)
  }
  it('drops the title on people who rush', () => {
    expect(result(play(3, function* (w) { yield* across(w); yield* right(w, 940) }))).toBe('title')
  })
  it('is beatable', () => {
    expect(result(play(3, function* (w) {
      yield* across(w); yield* wait(0.1); yield* right(w, 728); yield* wait(0.6); yield* jump(w, R); yield* right(w, 940)
    }))).toBe('won')
  })
})

describe('level 5', () => {
  it('punishes trust', () => {
    expect(result(play(4, (w) => right(w, 940)))).toBe('spikes')
  })
  it('erases people who freeze', () => {
    expect(result(play(4, function* (w) { yield* right(w, 420); yield* wait(6) }))).toBe('fall')
  })
  it('is beatable, with time to hesitate', () => {
    expect(result(play(4, function* (w) {
      yield* right(w, 420); yield* wait(0.8)
      yield* right(w, 490); yield* jump(w, R); yield* right(w, 660); yield* jump(w, R); yield* right(w, 940)
    }))).toBe('won')
  })
})

describe('level 6', () => {
  const toPencils = function* (w: World): Bot {
    yield* right(w, 195); yield* jump(w, R); yield* right(w, 410); yield* jump(w, R)
    while (w.player.x > 555) yield L
  }
  it('pauses the player, not the spikes', () => {
    expect(result(play(5, (w) => right(w, 940)))).toBe('spikes')
  })
  it('cannot be rushed at any moment', () => {
    for (let d = 0; d < 1.1; d += 0.1) {
      expect(result(play(5, function* (w) { yield* toPencils(w); yield* wait(3 + d); yield* right(w, 940) }))).toBe('pencil')
    }
  })
  it('is beatable by pausing while the pencils are up', () => {
    expect(result(play(5, function* (w) {
      yield* toPencils(w); yield* wait(3)
      // the head reaches the button about 0.23s after take-off
      const phase = () => (w.vars.phase! / 1.1) % 1
      while (Math.abs(phase() - 0.04) > 0.02) yield {}
      yield* jump(w, {}); yield* right(w, 910); yield* wait(3)
    }))).toBe('won')
  })
})

describe('level 7', () => {
  const leap = function* (w: World): Bot { yield* right(w, 432); yield* jump(w, R) }
  it('has a pit nobody can jump', () => {
    for (let x = 400; x <= 438; x += 2) {
      expect(result(play(6, function* (w) { yield* right(w, x); yield* jump(w, R) }))).toBe('spikes')
    }
  })
  it('lets you cross on your own remains', () => {
    const mem = newMemory()
    expect(result(play(6, leap, mem))).toBe('spikes')
    expect(result(play(6, function* (w) {
      yield* left(w, 5); yield* wait(3)
      yield* leap(w); yield* jump(w, R); yield* right(w, 940)
    }, mem))).toBe('won')
  })
  const cross = function* (w: World): Bot {
    yield* left(w, 5); yield* wait(3)
    yield* leap(w); yield* jump(w, R); yield* right(w, 940)
  }
  it('keeps a good body, whatever kills you afterwards', () => {
    const mem = newMemory()
    play(6, leap, mem)
    const body = mem.fan ?? mem.trace!
    expect(result(play(6, function* (w) { yield* right(w, 200); yield* wait(3) }, mem))).toBe('ghost')
    // wait at the wall, then miss the body
    expect(result(play(6, function* (w) { yield* left(w, 5); yield* wait(3); yield* right(w, 900) }, mem))).toBe('spikes')
    const w = play(6, cross, mem)
    expect(result(w)).toBe('won')
    expect(mem.fan!.at(-1)!.x).toBe(body.at(-1)!.x)
  })
  it('replaces a bad body, and never sends the copy to the wall', () => {
    const mem = newMemory()
    expect(result(play(6, (w) => right(w, 900), mem))).toBe('spikes')
    expect(result(play(6, function* (w) { yield* left(w, 5); yield* wait(3); yield* leap(w) }, mem))).toBe('spikes')
    expect(result(play(6, cross, mem))).toBe('won')
  })
  it('can be crossed from every body that counts as good', () => {
    let tried = 0
    for (let x = 330; x <= 438; x += 6) {
      const mem = newMemory()
      play(6, function* (w) { yield* right(w, x); yield* jump(w, R) }, mem)
      if (mem.trace!.at(-1)!.x <= 520) continue
      tried++
      const wins = Array.from({ length: 56 }, (_, i) => 330 + i * 2).filter((from) =>
        result(play(6, function* (w) {
          yield* left(w, 5); yield* wait(3); yield* right(w, from); yield* jump(w, R)
          yield* jump(w, R); yield* right(w, 940)
        }, { ...mem, flags: new Set() })) === 'won')
      expect(wins.length, `body from a jump at ${x}`).toBeGreaterThan(9) // 20 px of leeway
    }
    expect(tried).toBeGreaterThan(5)
  })
  it('kills you when the copy catches you', () => {
    const mem = newMemory()
    play(6, leap, mem)
    expect(result(play(6, function* (w) { yield* right(w, 200); yield* wait(3) }, mem))).toBe('ghost')
  })
})

describe('level 8', () => {
  const overGap = function* (w: World): Bot { yield* right(w, 285); yield* jump(w, R) }
  it('has a stranger in the way', () => {
    expect(result(play(7, function* (w) { yield* overGap(w); yield* right(w, 940) }))).toBe('stranger')
  })
  it('is beatable', () => {
    expect(result(play(7, function* (w) {
      yield* overGap(w); yield* right(w, 480)
      while (w.walker!.x - w.player.x > 110) yield {}
      yield* jump(w, R); yield* right(w, 940)
    }))).toBe('won')
  })
})

describe('level 9', () => {
  const climb = function* (w: World): Bot { yield* right(w, 270); yield* wait(0.2); yield* jump(w, {}) }
  it('sends a boulder to people who wait, on the floor and on the bar', () => {
    expect(result(play(8, function* (w) { yield* right(w, 100); yield* wait(15) }))).toBe('boulder')
    expect(result(play(8, function* (w) { yield* right(w, 100); yield* wait(1); yield* climb(w); yield* wait(15) }))).toBe('boulder')
  })
  const jumpBoulder = function* (w: World): Bot {
    while (!w.boulder || w.boulder.y < 299 || w.player.x - w.boulder.x > 90) yield {}
    yield* jump(w, {})
    while (w.loadingLedge) yield {}
    yield* right(w, 625); yield* jump(w, R); yield* right(w, 940)
  }
  it('drops the bar under everyone the first time, however they jump', () => {
    for (let x = 500; x <= 640; x += 5) {
      const w = play(8, function* (w) { yield* climb(w); yield* wait(2.5); yield* right(w, x); yield* jump(w, R); yield* right(w, 700) })
      expect(result(w)).not.toBe('won')
      expect(w.mem.flags.has('dropped')).toBe(true)
    }
  })
  it('is beatable in one go, and the coin costs ten deaths', () => {
    const w = play(8, function* (w) {
      yield* right(w, 160); yield* jump(w, {}); yield* climb(w); yield* wait(2.5)
      yield* right(w, 590); yield* wait(2.2); yield* jump(w, {}); yield* jumpBoulder(w)
    })
    expect(result(w)).toBe('won')
    expect(w.fine).toBe(10)
  })
  it('is beatable on a later attempt, but not without dodging the boulder', () => {
    const mem = () => ({ ...newMemory(), flags: new Set(['dropped']) })
    expect(result(play(8, function* (w) { yield* climb(w); yield* wait(2.5); yield* right(w, 560); yield* jumpBoulder(w) }, mem()))).toBe('won')
    expect(result(play(8, function* (w) { yield* climb(w); yield* wait(2.5); yield* right(w, 560); yield* wait(8) }, mem()))).toBe('boulder')
  })
})

describe('level 10', () => {
  const bait = function* (w: World, x: number): Bot {
    yield* right(w, x - 10)
    while (w.vars.phase !== 1) yield {}
    yield* right(w, x + 45)
    while (w.vars.phase === 1 || w.vars.phase === 2 || w.vars.phase === 3) yield {}
  }
  it('kills people who stand still', () => {
    expect(result(play(9, function* (w) { yield* right(w, 100); yield* wait(5) }))).toBe('pencil')
  })
  it('is beatable by baiting the pencil', () => {
    expect(result(play(9, function* (w) {
      for (const c of w.chains) yield* bait(w, c.x)
      yield* wait(1); yield* right(w, 940)
    }))).toBe('won')
  })
  it('punishes gloating with a pen', () => {
    expect(result(play(9, function* (w) {
      for (const c of w.chains) yield* bait(w, c.x)
      yield* wait(8)
    }))).toBe('pencil')
  })
})

describe('level 11', () => {
  it('collapses on anyone who moves, in any way', () => {
    for (const move of [R, L, { jump: true }]) {
      expect(result(play(10, function* () { yield* wait(1); for (;;) yield move }))).toBe('letter')
    }
  })
  it('is won by doing nothing, even with a key still held from before', () => {
    expect(result(play(10, function* () { yield* wait(6) }))).toBe('won')
    expect(result(play(10, function* () { for (let i = 0; i < 60; i++) yield R; yield* wait(6) }))).toBe('won')
  })
})

describe('level 12', () => {
  it('lets the naive player through', () => {
    for (let x = 180; x <= 270; x += 10) {
      const w = play(11, function* (w) { yield* right(w, x); yield* jump(w, R); yield* right(w, 940) })
      if (x >= 200) expect(result(w), `jump at ${x}`).toBe('won')
    }
  })
  it('punishes everything learned in level 1', () => {
    expect(result(play(11, function* (w) { yield* right(w, 150); yield* jump(w, R); yield* wait(1) }))).toBe('spikes')
    expect(result(play(11, function* (w) { yield* right(w, 220); yield* wait(2) }))).toBe('fall')
    expect(result(play(11, function* (w) { yield* right(w, 230); yield* jump(w, R); yield* right(w, 450); yield* jump(w, R) }))).toBe('pencil')
    expect(result(play(11, function* (w) { yield* right(w, 230); yield* jump(w, R); yield* right(w, 760); yield* wait(2) }))).toBe('fall')
  })
})

describe('level 13', () => {
  const hopTo = function* (w: World, x: number): Bot { yield* right(w, x); yield* jump(w, R) }
  it('runs dry on the obvious route', () => {
    const w = play(12, function* (w) {
      // two short hops per double gap: jump early, land on the island
      const short = function* (x: number, land: number): Bot {
        yield* right(w, x); yield { ...R, jump: true }
        while (!w.player.grounded || w.player.vy < 0) yield { right: w.player.x < land, jump: true }
        yield* wait(0.1)
      }
      yield* short(145, 225); yield* short(235, 330)
      yield* hopTo(w, 345); yield* wait(0.1)
      yield* short(w.player.x, 595); yield* short(605, 700)
      yield* right(w, 755); yield* jump(w, R); yield* wait(4)
    })
    expect(result(w)).toBe('ink')
  })
  it('sends coffee drinkers into the gap', () => {
    expect(result(play(12, function* (w) { yield* hopTo(w, 155); yield* hopTo(w, 360 - 35); yield* right(w, 700) }))).toBe('fall')
  })
  it('is beatable with and without coffee', () => {
    expect(result(play(12, function* (w) {
      yield* hopTo(w, 155); yield* hopTo(w, 350); yield* hopTo(w, 530); yield* hopTo(w, 725); yield* right(w, 940)
    }))).toBe('won')
    expect(result(play(12, function* (w) {
      yield* hopTo(w, 155); yield* right(w, 340); yield* jump(w, R)
      while (w.player.x > 455 && w.coffee) yield L
      yield* wait(0.2)
      while (w.coffee) yield R
      yield* wait(0.3)
      yield* right(w, 500); yield* jump(w, R); yield* wait(0.2)
      if (w.player.x < 816) { yield* left(w, 715); yield* wait(0.2); yield* jump(w, R) }
      yield* right(w, 940)
    }))).toBe('won')
  })
})

describe('level 14', () => {
  const begin = function* (w: World): Bot { yield* right(w, 200); yield* jump(w, R); yield* right(w, 410); yield* jump(w, R) }
  const end = function* (w: World): Bot { yield* right(w, 785); yield* jump(w, R); yield* right(w, 940); yield* wait(4) }
  it('punishes ignoring the good advice', () => {
    expect(result(play(13, (w) => right(w, 940)))).toBe('fall')
    expect(result(play(13, function* (w) { yield* right(w, 200); yield* jump(w, R); yield* right(w, 940) }))).toBe('spikes')
    expect(result(play(13, function* (w) { yield* begin(w); yield* right(w, 940) }))).toBe('fall')
  })
  it('lies once, then tells the truth', () => {
    const mem = newMemory()
    expect(result(play(13, function* (w) { yield* begin(w); yield* right(w, 640); yield* jump(w, R); yield* end(w) }, mem))).toBe('pencil')
    const w = play(13, function* (w) { yield* begin(w); yield* end(w) }, mem)
    expect(result(w)).toBe('won')
    expect(w.tear).toBeUndefined()
  })
  it('locks you out, but not for too long, if you see through him', () => {
    const w = play(13, function* (w) { yield* begin(w); yield* end(w) })
    expect(w.tear).toBeGreaterThan(700)
    expect(result(w)).toBe('won')
  })
})

describe('level 15', () => {
  const run = function* (w: World, pause = 0): Bot {
    yield* right(w, 170); yield* jump(w, R); yield* right(w, 322); yield* jump(w, R); yield* wait(pause)
    yield* right(w, 585); yield* jump(w, R)
    yield* right(w, 785); yield* jump(w, R); yield* right(w, 990); yield* jump(w, R)
    yield* right(w, 1215); yield* jump(w, R); yield* right(w, 1400); yield* jump(w, R)
    yield* right(w, 1935); yield* jump(w, R); yield* right(w, 2200)
  }
  const draw = function* (w: World): Bot {
    yield* wait(4); yield* right(w, 2300)
    for (let i = 0; i < 5; i++) yield* jump(w, {})
    yield* right(w, 2560)
  }
  it('tears the page from under people who stand around', () => {
    expect(result(play(14, function* (w) { yield* right(w, 200); yield* wait(6) }))).toBe('torn')
  })
  it('is beatable, with a second to spare', () => {
    expect(result(play(14, function* (w) { yield* run(w); yield* draw(w) }))).toBe('won')
    expect(result(play(14, function* (w) { yield* run(w, 1); yield* draw(w) }))).toBe('won')
  })
})

describe('level 16', () => {
  const hopTo = function* (w: World, x: number): Bot { yield* right(w, x); yield* jump(w, R); yield* wait(0.1) }
  const firstTwo = function* (w: World): Bot {
    yield* hopTo(w, 190); yield* hopTo(w, 370); yield* hopTo(w, 575); yield* hopTo(w, 745)
  }
  it('punishes knowing maths', () => {
    expect(result(play(15, function* (w) { yield* hopTo(w, 125); yield* right(w, 1600) }))).toBe('fall')
    expect(result(play(15, function* (w) { yield* hopTo(w, 190); yield* hopTo(w, 370); yield* hopTo(w, 635); yield* right(w, 1600) }))).toBe('fall')
  })
  it('is beatable his way, until he changes his mind', () => {
    expect(result(play(15, function* (w) { yield* firstTwo(w); yield* hopTo(w, 1015); yield* hopTo(w, 1185); yield* right(w, 1600) }))).toBe('won')
    expect(result(play(15, function* (w) { yield* firstTwo(w); yield* hopTo(w, 1075); yield* right(w, 1600) }))).toBe('fall')
  })
})

describe('level 17', () => {
  it('cannot be rushed, whenever you start', () => {
    for (let d = 0; d < 1.3; d += 0.05) {
      expect(result(play(16, function* (w) { yield* wait(d); yield* right(w, 940) })), `start ${d}`).toBe('pencil')
    }
  })
  // Walk under a note right after it has gone up again.
  const dance = function* (w: World): Bot {
    for (let i = 0; i < 5; i++) {
      yield* right(w, 172 + i * 90)
      while (!(w.vars.beat! % 2 === i % 2 && w.vars.since! > 0.3)) yield {}
      yield* right(w, i === 4 ? 607 : 246 + i * 90)
    }
  }
  it('is beatable on the beat', () => {
    expect(result(play(16, function* (w) { yield* dance(w); yield* wait(2.2); yield* right(w, 940) }))).toBe('won')
  })
  it('means it when it says nobody moves', () => {
    expect(result(play(16, function* (w) { yield* dance(w); yield* wait(0.6); yield* right(w, 940) }))).toBe('pencil')
  })
})

describe('level 18', () => {
  const climb = function* (w: World): Bot {
    yield* right(w, 330); yield* jump(w, {}); yield* right(w, 400); yield* jump(w, R)
    if (w.player.x > 510) yield* left(w, 510)
    yield* left(w, 500); yield* jump(w, L); yield* left(w, 222)
  }
  it('keeps the door shut for people who have not signed', () => {
    expect(result(play(17, function* (w) { yield* right(w, 940); yield* wait(3) }))).toBe('play')
  })
  it('takes the floor from people who sign and walk to the door', () => {
    expect(result(play(17, function* (w) { yield* climb(w); yield* jump(w, {}); yield* right(w, 940) }))).toBe('fall')
  })
  it('is beatable by reading', () => {
    expect(result(play(17, function* (w) {
      yield* climb(w); yield* jump(w, {}); yield* wait(1)
      yield* right(w, 405); yield* jump(w, R)
      yield* right(w, 680); yield* jump(w, R); yield* right(w, 940); yield* wait(1)
    }))).toBe('won')
  })
})

describe('level 19', () => {
  const spikes = (tap: boolean) => function* (w: World): Bot {
    yield* right(w, tap ? 312 : 265)
    for (let i = 0; i < 8; i++) yield { ...R, jump: true }
    while (!w.player.grounded || w.player.vy < 0) yield { ...R, jump: !tap }
  }
  it('comes true in every obvious version', () => {
    // umbrella and careful, umbrella and banana, careful without umbrella
    expect(result(play(18, function* (w) { yield* spikes(false)(w); yield* right(w, 540); yield* jump(w, R); yield* right(w, 940) }))).toBe('anvil')
    expect(result(play(18, function* (w) { yield* spikes(false)(w); yield* right(w, 940) }))).toBe('anvil')
    expect(result(play(18, function* (w) { yield* spikes(true)(w); yield* right(w, 540); yield* jump(w, R); yield* right(w, 940) }))).toBe('anvil')
  })
  it('is beatable by leaving the umbrella and taking the banana', () => {
    for (const hold of [6, 8, 10, 12]) {
    let wins = 0
    for (let x = 270; x <= 330; x += 2) {
      const r = result(play(18, function* (w) {
        yield* right(w, x); yield { ...R, jump: true }
        for (let i = 0; i < hold; i++) yield { ...R, jump: true }
        while (!w.player.grounded) yield R
        yield* right(w, 940)
      }))
      if (r === 'won') wins++
    }
    expect(wins * 2, `tap of ${hold} steps`).toBeGreaterThan(15) // px of leeway
    }
  })
})

describe('level 20', () => {
  const aim = function* (w: World, x: number): Bot {
    while (Math.abs(w.eraser!.x - x) > 4) yield w.eraser!.x < x ? R : L
  }
  const catchAt = function* (w: World, x: number, over: number): Bot {
    while (!w.eraser || w.eraser.used) yield {}
    yield* aim(w, x)
    while (w.runner!.grounded || w.runner!.x < over) yield {}
    yield { jump: true }
    yield {}
  }
  it('lets him escape if you do nothing, or dig too early', () => {
    expect(result(play(19, () => wait(12)))).toBe('escaped')
    for (let x = 60; x < 900; x += 20) {
      for (const round of [0, 1, 2]) {
        const w = play(19, function* (w) { yield {}; yield* aim(w, x); yield { jump: true }; yield* wait(12) }, { ...newMemory(), round })
        // digging ahead of him never kills him: he sees it
        expect(result(w), `round ${round}, hole at ${x}`).toBe('escaped')
      }
    }
  })
  it('gives you your revenge, three times', () => {
    const w = play(19, function* (w) {
      yield {}
      yield* catchAt(w, 422, 240); yield* catchAt(w, 511, 325); yield* catchAt(w, 503, 240)
      yield* wait(20)
    })
    expect(w.mem.round).toBe(3)
    expect(result(w)).toBe('won')
  })
})

const jumpAt = function* (w: World, x: number): Bot { yield* right(w, x); yield* jump(w, R) }

describe('level 21', () => {
  const start = function* (w: World): Bot { yield* jumpAt(w, 250); yield* right(w, 585); yield* wait(0.6); yield* jumpAt(w, 600) }
  it('punishes flowers, words and rainbows', () => {
    expect(result(play(20, (w) => right(w, 1500)))).toBe('sun')
    expect(result(play(20, function* (w) { yield* jumpAt(w, 250); yield* right(w, 1500) }))).toBe('word')
    expect(result(play(20, function* (w) { yield* start(w); yield* right(w, 1700) }))).toBe('spikes')
  })
  it('cannot be crossed without the second flower', () => {
    for (let x = 838; x <= 898; x += 4) {
      const w = play(20, function* (w) { yield* start(w); yield* right(w, 780); w.flowers = []; yield* jumpAt(w, x); yield* right(w, 1250) })
      expect(result(w), `jump at ${x}`).toBe('fall')
    }
  })
  it('is beatable', () => {
    expect(result(play(20, function* (w) { yield* start(w); yield* right(w, 1140); while (w.airborne) yield {}; yield* jumpAt(w, 1210); yield* right(w, 1500) }))).toBe('won')
  })
})

describe('level 22', () => {
  it('has a first gap that only the tutu crosses', () => {
    expect(result(play(21, function* (w) { yield* right(w, 90); yield* jump(w, {}); yield* jumpAt(w, 250); yield* right(w, 600) }))).toBe('fall')
  })
  it('slides careful people into the second gap', () => {
    expect(result(play(21, function* (w) { yield* jumpAt(w, 245); yield* jumpAt(w, 595); yield* wait(3) }))).toBe('fall')
  })
  it('is beatable, once you get rid of the dress', () => {
    const run = function* (w: World): Bot { yield* jumpAt(w, 245); yield* jumpAt(w, 595); yield* jumpAt(w, 845) }
    expect(result(play(21, function* (w) { yield* run(w); yield* right(w, 1230); yield* wait(2) }))).toBe('play')
    expect(result(play(21, function* (w) { yield* run(w); yield* jumpAt(w, 1080); yield* right(w, 1230) }))).toBe('won')
  })
})

describe('level 23', () => {
  const crossPencil = function* (w: World): Bot {
    yield* right(w, 825)
    // both have to pass: now, and again 0.7s later
    while (Math.abs((w.t % 1.4) - 0.36) > 0.01) yield {}
    yield* right(w, 985); yield* jump(w, R); yield* right(w, 1255); yield* wait(3)
  }
  it('is about him, not about you', () => {
    expect(result(play(22, (w) => right(w, 500)))).toBe('fluff')
    expect(result(play(22, function* (w) { yield* jumpAt(w, 235); yield* right(w, 800) }))).toBe('fluff')
  })
  it('is beatable together', () => {
    const w = play(22, function* (w) { yield* jumpAt(w, 235); yield* right(w, 620); yield* wait(1); yield* crossPencil(w) })
    expect(result(w)).toBe('won')
    expect(w.pet!.x).toBeGreaterThan(1200)
  })
})

describe('level 24', () => {
  it('is an ordinary course, if you see through the shuffling', () => {
    expect(result(play(23, (w) => right(w, 900)))).toBe('fall')
    expect(result(play(23, function* (w) {
      yield* jumpAt(w, 190); yield* jumpAt(w, 430); yield* jumpAt(w, 670); yield* right(w, 940)
    }))).toBe('won')
  })
  it('always shows every piece exactly once', () => {
    const w = new World(LEVELS[23]!)
    expect([...w.strips!].sort()).toEqual([0, 1, 2, 3])
  })
})

describe('level 25', () => {
  it('lets people fall who do not jump', () => {
    expect(result(play(24, (w) => right(w, 2250)))).toBe('fall')
  })
  it('catches every honest jump, short or long, from anywhere', () => {
    let drawn = 0
    for (let hold = 1; hold <= 90; hold += 6) for (let x = 150; x <= 279; x += 3) {
      let landed = false
      const w = play(24, function* (w) {
        yield* right(w, x)
        for (let n = 0; n === 0 || w.airborne; n++) yield { ...R, jump: n < hold }
        landed = true
        // caught by a sketch: braking must not carry you off it
        if (w.player.x > 285) { drawn++; yield* wait(0.5); landed = w.player.grounded }
        w.win()
      })
      expect(landed && w.status === 'won', `hold ${hold} at ${x}`).toBe(true)
    }
    expect(drawn).toBeGreaterThan(200)
  })
  it('is beatable', () => {
    expect(result(play(24, function* (w) {
      yield* right(w, 265)
      while (w.player.x < 830) yield* jump(w, R)
      yield* jumpAt(w, 1020); yield* jumpAt(w, 1212); yield* jumpAt(w, 1405)
      while (w.player.x < 2040) yield* jump(w, R)
      yield* right(w, 2250)
    }))).toBe('won')
  })
})
