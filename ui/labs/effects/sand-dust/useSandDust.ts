import type { MaybeRefOrGetter, Ref } from 'vue'
import {
  AGE, CELL, crumble, drop, DRY, dueOf, FLIGHT, FLYING, grind, HOMING, HX, HY, LIFE, LOOSE, outline, OWN, pack, SEED, SETTLED, SIZE, STATE, TINT, TONE,
  turn, VX, VY, WAITING, WHEN, X, Y, type Crumbs,
} from './crumbs'
import { createSheet, type Sheet } from './sheet'
import { FALL, noise, noiseRow, rand, smooth, useSandStage, type Engine, type Frame, type Pour, type Rgb, type SandEvents, type SandOptions } from './stage'
import { Wind } from './wind'

export type { SandBurst, SandEvents, SandOptions, SandOrigin, SandPreset } from './stage'

const MAX_LOOSE = 7000
const AIR = 7
/** Seconds between two looks at the air, the light and the outline of what stands. The sand itself moves in every frame */
const SLOW = 0.028
const LIGHT_SLOW = 0.06
/** Loose grains of the full version that one of the lighter version stands for */
const LIGHT_LOOSE = 2.2
/** Cells a frame grinds at most, so that a big element does not hold up the first one */
const FEED = 6000

const SINE = Float32Array.from({ length: 1024 }, (_, i) => Math.sin(i / 1024 * Math.PI * 2))
const TURN = 1024 / Math.PI / 2
/** Grit of the pile: a tile of random numbers, 256 wide and 128 high */
let grits: Float32Array | undefined

/** Sand that belongs to no element: puffs, the trickle and what the wind takes off the pile */
interface Loose {
  n: number
  x: Float32Array
  y: Float32Array
  vx: Float32Array
  vy: Float32Array
  age: Float32Array
  life: Float32Array
  seed: Float32Array
  /** 1 while falling towards the pile */
  heavy: Uint8Array
}

interface Pile {
  h: Float32Array
  flow: Float32Array
  /** How uneven the slope is at each place */
  lean: Float32Array
  volume: number
  spill: number
  floor: number
  /** How far below the element the floor lies */
  fall: number
  ending: boolean
}

function looseSand(): Loose {
  const f = () => new Float32Array(MAX_LOOSE)
  return { n: 0, x: f(), y: f(), vx: f(), vy: f(), age: f(), life: f(), seed: f(), heavy: new Uint8Array(MAX_LOOSE) }
}

function createGale(): Engine {
  const crumbs = new Map<HTMLElement, Crumbs>()
  let loose: Loose | undefined
  let pile: Pile | undefined
  let wind: Wind | undefined
  let sheet: Sheet | undefined
  let dens = new Float32Array(0)
  let lit = new Float32Array(0)
  let haze: HTMLCanvasElement | undefined
  let hazeImg: ImageData | undefined
  /** Part of the haze with sand in it, in cells: left, top, right and bottom */
  let misty: [number, number, number, number] | undefined
  const puffs: { x: number, y: number, age: number, power: number }[] = []
  /** Share of its speed the air gives a grain in this step, by how fine it is: 32 to the unit */
  const drag = new Float32Array(16 * 32 + 2)
  let waited = SLOW
  /** Whether this step counts the sand per cell, for the light and the haze */
  let weighing = false
  let blow = 0
  let blind = false
  let light = false
  let slow = SLOW
  /** What one loose grain weighs */
  let load = 1
  let sand: Rgb = { r: 214, g: 180, b: 122 }
  let dark = true
  let scale = 2
  let cw = 0
  let view = { l: 0, t: 0, r: 0, b: 0 }

  /** Grains of all elements, those still to come included */
  const flying = () => [...crumbs.values()].reduce((sum, c) => sum + c.gx * c.gy, 0)

  function prepare(f: Frame) {
    scale = f.dpr
    light = f.light
    slow = light ? LIGHT_SLOW : SLOW
    load = light ? LIGHT_LOOSE : 1
    view = f.view
    cw = f.canvas.width
    sheet ??= createSheet()
    sheet.coarse = light
    if (!f.blind) sheet.open(cw, f.canvas.height, scale)
    // An element that shrinks under the sand does not still the air: the grid only grows
    const w = Math.max(wind?.w ?? 0, Math.ceil(f.w / AIR))
    const h = Math.max(wind?.h ?? 0, Math.ceil(f.h / AIR))
    if (!wind || wind.w !== w || wind.h !== h) {
      const next = new Wind(w, h, AIR)
      if (wind) next.inherit(wind)
      wind = next
      dens = new Float32Array(w * h)
      lit = new Float32Array(w * h).fill(1)
      haze ??= document.createElement('canvas')
      haze.width = w
      haze.height = h
      hazeImg = new ImageData(w, h)
      misty = undefined
    }
  }

  /** Fades sand out before the canvas or the stage would cut it off */
  function room(x: number, y: number) {
    let d = x - view.l
    if (view.r - x < d) d = view.r - x
    if (y - view.t < d) d = y - view.t
    if (view.b - y < d) d = view.b - y
    return d <= 0 ? 0 : d >= 34 ? 1 : d / 34
  }

  function weigh(x: number, y: number, amount: number) {
    const gx = x / AIR | 0
    const gy = y / AIR | 0
    if (gx < 0 || gy < 0 || gx >= wind!.w || gy >= wind!.h) return
    dens[gy * wind!.w + gx] = dens[gy * wind!.w + gx]! + amount
  }

  const lightAt = (x: number, y: number) => {
    const { w, h } = wind!
    let gx = x / AIR - 0.5
    let gy = y / AIR - 0.5
    gx = gx < 0 ? 0 : gx > w - 1.001 ? w - 1.001 : gx
    gy = gy < 0 ? 0 : gy > h - 1.001 ? h - 1.001 : gy
    const xi = gx | 0
    const yi = gy | 0
    const fx = gx - xi
    const fy = gy - yi
    const j = yi * w + xi
    return (dark ? 0.54 : 0.76) + (dark ? 0.56 : 0.28) * ((lit[j]! * (1 - fx) + lit[j + 1]! * fx) * (1 - fy) + (lit[j + w]! * (1 - fx) + lit[j + w + 1]! * fx) * fy)
  }

  /** Light comes in from the top left and thins out behind dense sand, so a cloud has a lit and a shaded side */
  function shine() {
    const { w, h } = wind!
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const a = x ? lit[i - 1]! : 1
        const b = y ? lit[i - w]! : 1
        const c = x && y ? lit[i - w - 1]! : 1
        const from = a * 0.25 + b * 0.35 + c * 0.4
        const through = from + (1 - from) * 0.14
        lit[i] = Math.min(1, dens[i] ? through * Math.exp(-dens[i]! * 0.009) : through)
      }
    }
  }

  function stepCells(c: Crumbs) {
    const { order, solid, back, clock } = c
    const count = order.length
    const at = (k: number) => order[back ? count - 1 - k : k]!
    const early = back ? FLIGHT + 0.18 : DRY
    for (let left = FEED; left > 0 && c.fed < count; left--, c.fed++) {
      const cell = at(c.fed)
      if (dueOf(c, cell) - early > clock) break
      if (back !== !!solid[cell]) grind(c, cell)
    }
    // The lighter version clips all elements in one frame, together with the wind
    if (light ? !weighing : clock - c.shown < SLOW) return
    const before = c.standing
    for (; c.turned < count; c.turned++) {
      const cell = at(c.turned)
      if (dueOf(c, cell) > clock) break
      if (back === !!solid[cell]) continue
      solid[cell] = back ? 1 : 0
      c.standing += back ? 1 : -1
    }
    if (c.standing === before) return
    c.shown = clock
    if (c.standing && c.standing < count) c.body.veil.clip(outline(c))
  }

  function block() {
    const { w, h, block } = wind!
    block.fill(0)
    for (const { cell, cols, rows, solid, standing, body } of crumbs.values()) {
      if (!standing) continue
      const share = cell * cell / (AIR * AIR)
      for (let y = 0; y < rows; y++) {
        const gy = (body.y + (y + 0.5) * cell) / AIR | 0
        if (gy < 0 || gy >= h) continue
        for (let x = 0, i = y * cols; x < cols; x++, i++) {
          if (!solid[i]) continue
          const gx = (body.x + (x + 0.5) * cell) / AIR | 0
          if (gx >= 0 && gx < w) block[gy * w + gx] = Math.min(1, block[gy * w + gx]! + share)
        }
      }
    }
  }

  function stepCrumbs(c: Crumbs, dt: number) {
    c.clock += dt
    stepCells(c)
    if (c.back) gather(c, dt)
    else scatter(c, dt)
  }

  /** Grains that dry on the surface or are in the air. The busiest loop there is, so the air is read in place */
  function scatter(c: Crumbs, dt: number) {
    const { body, grains: g, clock } = c
    const { u, fall, w: aw, h: ah } = wind!
    const out = sheet!
    const base = dark ? 0.54 : 0.76
    const gain = dark ? 0.56 : 0.28
    const dim = dark ? 0.86 : 0.98
    const shimmer = dark ? 0.2 : 0.08
    const right = aw - 1.001
    const bottom = ah - 1.001
    const [l, t, r, b] = [view.l + 34, view.t + 34, view.r - 34, view.b - 34]
    for (let k = (c.n - 1) * SIZE; k >= 0; k -= SIZE) {
      const seed = g[k + SEED]!
      let x = g[k + X]!
      let y = g[k + Y]!
      let age = g[k + AGE]!
      if (g[k + STATE] !== FLYING) {
        const left = g[k + WHEN]! - clock
        x = body.x + g[k + HX]!
        y = body.y + g[k + HY]!
        if (left > 0) {
          // Just before it goes, the surface dries into loose grains
          if (blind || seed < left / DRY) continue
          const m = g[k + TINT]! * (1 - left / DRY)
          out.dot(x, y, 0, 0, stained(g, k, m), lightAt(x, y), 1, m > 0.5 && seed < 0.09 ? 1 : 0)
          continue
        }
        g[k + STATE] = FLYING
        age = 0
      }
      age += dt
      let gx = x / AIR - 0.5
      let gy = y / AIR - 0.5
      gx = gx < 0 ? 0 : gx > right ? right : gx
      gy = gy < 0 ? 0 : gy > bottom ? bottom : gy
      const xi = gx | 0
      const yi = gy | 0
      const fx = gx - xi
      const fy = gy - yi
      const j = yi * aw + xi
      const i = j + aw
      const br = fx * fy
      const bl = fy - br
      const tr = fx - br
      const tl = 1 - fx - bl
      // Fine grains ride the wind at once, coarse ones drag behind it and sink
      const fine = seed * seed
      let caught = 1
      if (age < 0.35) {
        const part = age / 0.35
        caught = part * part * (3 - 2 * part)
      }
      const pull = drag[(3 + 13 * fine) * (0.12 + 0.88 * caught) * 32 + 0.5 | 0]!
      let vx = g[k + VX]!
      let vy = g[k + VY]!
      vx += ((u[j]! * tl + u[j + 1]! * tr + u[i]! * bl + u[i + 1]! * br) * (0.72 + 0.4 * fine) - vx) * pull
      vy += (fall[j]! * tl + fall[j + 1]! * tr + fall[i]! * bl + fall[i + 1]! * br - vy) * pull + (1 - fine) * 190 * dt * caught
      x += vx * dt
      y += vy * dt
      const life = g[k + LIFE]!
      let alpha = x > l && x < r && y > t && y < b ? 1 : room(x, y)
      if (age > life * 0.6) alpha *= 1 - smooth(life * 0.6, life, age)
      if (alpha <= 0.01 && age > 0.1) {
        drop(c, k / SIZE)
        continue
      }
      g[k + X] = x
      g[k + Y] = y
      g[k + VX] = vx
      g[k + VY] = vy
      g[k + AGE] = age
      if (weighing) weigh(x, y, alpha * c.mass)
      if (blind) continue
      const glint = SINE[(seed * 400 + age * (7 + seed * 16)) * TURN & 1023]!
      let light = (base + gain * (lit[j]! * tl + lit[j + 1]! * tr + lit[i]! * bl + lit[i + 1]! * br)) * (dim + shimmer * glint)
      if (glint > 0.965) light *= 1.7
      out.dot(x, y, vx, vy, g[k + LOOSE]!, light, alpha, seed < 0.09 && g[k + TINT]! > 0.5 ? 1 : 0)
    }
  }

  /** Grains on their way back to their place in the element */
  function gather(c: Crumbs, dt: number) {
    const { body, grains: g, clock, solid } = c
    const air = wind!
    const out = sheet!
    const dim = dark ? 0.86 : 0.98
    const shimmer = dark ? 0.2 : 0.08
    const [l, t, r, b] = [view.l + 34, view.t + 34, view.r - 34, view.b - 34]
    for (let k = (c.n - 1) * SIZE; k >= 0; k -= SIZE) {
      const state = g[k + STATE]!
      const hx = body.x + g[k + HX]!
      const hy = body.y + g[k + HY]!
      if (state === SETTLED) {
        if (solid[g[k + CELL]!]) drop(c, k / SIZE)
        else if (!blind) out.dot(hx, hy, 0, 0, g[k + OWN]!, 1, 1, 0)
        continue
      }
      const seed = g[k + SEED]!
      const left = g[k + WHEN]! - clock
      const spread = seed * 5.1
      const flight = 0.62 + 0.5 * (spread - Math.floor(spread))
      if (state === WAITING) {
        if (left > flight) continue
        launch(c, k, hx, hy)
      }
      const age = g[k + AGE] = g[k + AGE]! + dt
      if (left <= dt * 1.2) {
        g[k + STATE] = SETTLED
        if (!blind) out.dot(hx, hy, 0, 0, g[k + OWN]!, 1, 1, 0)
        continue
      }
      // Smoothest path that ends at home, standing still, right on time; the wind bends it while there is time left
      const far = left < flight ? left / flight : 1
      const bend = 5 * far * far
      const haste = 6 / (left * left)
      const brake = 4 / left
      let x = g[k + X]!
      let y = g[k + Y]!
      let vx = g[k + VX]!
      let vy = g[k + VY]!
      air.sample(x, y)
      vx += (haste * (hx - x) - brake * vx + (air.x - vx) * bend) * dt
      vy += (haste * (hy - y) - brake * vy + (air.y * 1.6 - vy) * bend) * dt
      x += vx * dt
      y += vy * dt
      g[k + X] = x
      g[k + Y] = y
      g[k + VX] = vx
      g[k + VY] = vy
      let alpha = x > l && x < r && y > t && y < b ? 1 : room(x, y)
      if (age < 0.22) alpha *= smooth(0, 0.22, age)
      if (weighing) weigh(x, y, alpha * c.mass)
      if (blind) continue
      const glint = SINE[(seed * 400 + age * (7 + seed * 16)) * TURN & 1023]!
      let light = lightAt(x, y) * (dim + shimmer * glint)
      let colour = g[k + LOOSE]!
      let m = g[k + TINT]!
      if (left > 0.45) {
        if (glint > 0.965) light *= 1.7
      }
      else {
        const sandy = smooth(0.04, 0.45, left)
        if (glint > 0.965 && sandy > 0.4) light *= 1.7
        m *= sandy
        light += (1 - sandy) * (1 - light)
        colour = stained(g, k, m)
      }
      out.dot(x, y, vx, vy, colour, light, alpha, m > 0.5 && seed < 0.09 ? 1 : 0)
    }
  }

  /** A grain comes back in along the way it left */
  function launch(c: Crumbs, k: number, hx: number, hy: number) {
    const { grains: g } = c
    const fold = noise(g[k + HX]! * 0.017 + 5, g[k + HY]! * 0.03 + c.fold)
    const from = hx + 110 + 90 * noise(g[k + HY]! * 0.035, g[k + HX]! * 0.012 + c.fold) + rand(-18, 26)
    // Where the room ends their paths fold back, so they don't line up along the edge
    const edge = view.r - 6
    g[k + STATE] = HOMING
    g[k + X] = from < edge ? from : edge - (from - edge) * 0.6
    g[k + Y] = Math.max(view.t + 6, Math.min(view.b - 6, hy - 18 + fold * 78 + rand(-9, 9)))
    g[k + VX] = rand(-170, -80)
    g[k + VY] = fold * 90 + rand(-12, 12)
  }

  /** Colour of a grain that has turned to sand for a part `m` */
  function stained(g: Float32Array, k: number, m: number) {
    const own = g[k + OWN]!
    const r = own >> 16
    const green = own >> 8 & 255
    const b = own & 255
    const tone = 1 + g[k + TONE]! * m
    return pack(r + (sand.r * tone - r) * m, green + (sand.g * tone - green) * m, b + (sand.b * tone - b) * m)
  }

  function spawn(x: number, y: number, vx: number, vy: number, life: number, heavy: 0 | 1) {
    const l = loose ??= looseSand()
    if (l.n >= MAX_LOOSE) return
    const i = l.n++
    l.x[i] = x
    l.y[i] = y
    l.vx[i] = vx
    l.vy[i] = vy
    l.age[i] = 0
    l.life[i] = life
    l.seed[i] = Math.random()
    l.heavy[i] = heavy
  }

  function stepLoose(dt: number) {
    const l = loose
    if (!l) return
    const air = wind!
    const heavy = 1 - Math.exp(-dt * 1.1)
    for (let i = l.n - 1; i >= 0; i--) {
      const age = l.age[i] = l.age[i]! + dt
      if (age < 0) continue
      const seed = l.seed[i]!
      air.sample(l.x[i]!, l.y[i]!)
      let alpha = room(l.x[i]!, l.y[i]!)
      let done = false
      if (l.heavy[i]) {
        l.vx[i] = l.vx[i]! + (air.x * 0.9 - l.vx[i]!) * heavy
        l.vy[i] = l.vy[i]! + 640 * dt
      }
      else {
        const k = drag[(2.4 + 9 * seed) * 32 + 0.5 | 0]!
        l.vx[i] = l.vx[i]! + (air.x - l.vx[i]!) * k
        l.vy[i] = l.vy[i]! + (air.y - l.vy[i]!) * k + (1 - seed) * 130 * dt
        alpha *= 1 - smooth(l.life[i]! * 0.35, l.life[i]!, age)
        done = age > l.life[i]!
      }
      l.x[i] = l.x[i]! + l.vx[i]! * dt
      l.y[i] = l.y[i]! + l.vy[i]! * dt
      // Once the pour has stopped, what the wind picks up does not settle again
      if (pile && (l.heavy[i] || (l.vy[i]! > 0 && !pile.ending))) {
        const col = l.x[i]! | 0
        if (col >= 1 && col < pile.h.length - 1 && l.y[i]! >= pile.floor - pile.h[col]!) {
          if (l.heavy[i] && seed < 0.16 && l.vy[i]! > 90) {
            l.y[i] = pile.floor - pile.h[col]! - 1
            l.vx[i] = rand(-70, 70)
            l.vy[i] = -rand(30, 90)
            l.seed[i] = 0.5
          }
          else {
            pile.h[col] = pile.h[col]! + 0.7 * load
            pile.h[col - 1] = pile.h[col - 1]! + 0.35 * load
            pile.h[col + 1] = pile.h[col + 1]! + 0.35 * load
            pile.flow[col] = 1
            done = true
          }
        }
      }
      if (done || (alpha <= 0 && age > 0.05)) {
        const e = --l.n
        l.x[i] = l.x[e]!
        l.y[i] = l.y[e]!
        l.vx[i] = l.vx[e]!
        l.vy[i] = l.vy[e]!
        l.age[i] = l.age[e]!
        l.life[i] = l.life[e]!
        l.seed[i] = l.seed[e]!
        l.heavy[i] = l.heavy[e]!
        continue
      }
      if (weighing && !l.heavy[i]) weigh(l.x[i]!, l.y[i]!, alpha * 1.3 * load)
      if (blind) continue
      const glint = SINE[(seed * 400 + age * (7 + seed * 16)) * TURN & 1023]!
      const tone = 1 + (seed * 3.7 % 1 - 0.55) * 0.5
      const light = lightAt(l.x[i]!, l.y[i]!) * (dark ? 0.88 + 0.2 * glint : 0.98 + 0.08 * glint) * (glint > 0.95 ? 1.6 : 1)
      sheet!.dot(l.x[i]!, l.y[i]!, l.vx[i]!, l.vy[i]!, pack(sand.r * tone, sand.g * tone, sand.b * tone), light, alpha, seed < 0.1 ? 1 : 0)
    }
  }

  function stepPuffs(dt: number, blows: boolean) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]!
      p.age += dt
      if (blows && p.age < 0.16) wind!.puff(p.x, p.y, 16, 130 * p.power * (1 - p.age / 0.2))
      if (p.age > 0.45) puffs.splice(i, 1)
    }
  }

  function stepPile(f: Frame, pour?: Pour) {
    const { dt, time } = f
    const body = pour?.body
    const level = pour?.level ?? 0
    if (!pile) {
      if (!body || !level) return
      pile = { h: new Float32Array(Math.ceil(f.w)), flow: new Float32Array(Math.ceil(f.w)), lean: new Float32Array(Math.ceil(f.w)), volume: 0, spill: 0, floor: 0, fall: 0, ending: false }
    }
    const base = body ? body.y + body.h : pile.floor - pile.fall
    if (pour) pile.fall = pour.fall
    pile.ending = !level
    pile.floor = Math.min(base + pile.fall, view.b - 12)
    const drop = pile.floor - base
    const { h, flow } = pile
    const n = h.length
    if (body && level > 0) {
      // The neck runs a little unevenly, like any real trickle
      const x = body.x + body.w / 2
      pile.spill += dt * (120 + 1150 * level) * (0.85 + 0.3 * noise(time * 5, 3)) / load
      const wide = 0.8 + 1.7 * level
      while (pile.spill > 1) {
        pile.spill--
        spawn(x + (Math.random() + Math.random() - 1) * wide * 1.6, base + rand(0, 3), rand(-5, 5), rand(40, 85), 9, 1)
        if (!light) continue
        // With fewer pictures a second, grains that leave together would fall in clumps
        const ago = Math.random() * dt
        const i = loose!.n - 1
        loose!.y[i] = loose!.y[i]! + loose!.vy[i]! * ago
        loose!.vy[i] = loose!.vy[i]! + 640 * ago
      }
    }
    const peak = Math.min(drop * 0.6, 45 + drop * 0.12, (view.r - view.l) * 0.26) * (0.45 + 0.55 * level)
    const most = level > 0 ? peak * peak / 0.8 : 0
    let volume = 0
    const settle = Math.exp(-dt * 7)
    let first = n
    let end = 0
    for (let i = 0; i < n; i++) {
      volume += h[i]!
      if (h[i]) {
        if (first === n) first = i
        end = i
      }
      flow[i] = flow[i]! * settle
    }
    pile.volume = volume
    // What comes in on top of a full pile, the wind takes off again: first where it stands out most
    let take = Math.max(0, volume - most) * (level > 0 ? 2.2 * Math.max(1, FALL / (drop + 1)) : 2.8) * dt + (level > 0 ? 0.25 : 1.4)
    for (let tries = 0; take > 0 && tries < 260; tries++) {
      const i = 2 + Math.random() * (n - 4) | 0
      const up = h[i]!
      if (up < 0.4 || Math.random() > 0.12 + up / (peak + 1)) continue
      const bite = Math.min(up, 1.4 * load)
      h[i] = up - bite
      take -= bite
      wind!.sample(i, pile.floor - up - 6)
      spawn(i, pile.floor - up - 0.5, wind!.x * 0.4 + rand(0, 30), rand(-55, -8), rand(0.5, 1.2), 0)
    }
    // Slopes hold up to one angle and, once sliding, run on to a lower one: small avalanches
    noiseRow(pile.lean, n, 0, 0.11, time * 0.35)
    const { lean: uneven } = pile
    // Fewer pictures a second leave more sliding to do in each
    const passes = light ? 20 : 10
    for (let pass = 0; pass < passes; pass++) {
      const flip = pass & 1
      // The foot moves out by a place in every pass at most
      const from = Math.max(1, first - 1 - pass)
      const to = Math.min(n - 2, end + 1 + pass)
      for (let k = from; k <= to; k++) {
        const i = flip ? from + to - k : k
        const d = h[i]! - h[i + 1]!
        // Sand banks up less steeply towards the foot, and nowhere quite evenly
        const up = Math.min(1, Math.min(h[i]!, h[i + 1]!) / (peak * 0.55 + 6))
        const lean = (0.3 + 0.38 * up) * (1 + 0.16 * uneven[i]!)
        const lim = Math.max(flow[i]!, flow[i + 1]!) > 0.25 ? lean : lean * 1.3
        if (d < lim && d > -lim) continue
        const move = (Math.abs(d) - lean * 0.96) * 0.45 * Math.sign(d)
        h[i] = h[i]! - move
        h[i + 1] = h[i + 1]! + move
        flow[i] = flow[i + 1] = Math.max(flow[i]!, Math.min(1, Math.abs(move) * 3))
      }
    }
    if (!level && volume < 24) pile = undefined
  }

  /** The pile, cut open: every pixel its own grain, bedded in thin layers and lit along its slope */
  function drawPile(time: number) {
    if (!pile) return
    const { h, flow, floor } = pile
    const left = Math.max(1, Math.ceil(view.l * scale))
    const right = Math.min(cw - 1, Math.floor(Math.min(view.r, h.length - 3) * scale))
    const grit = scale > 1.4 ? 2 : 1
    const last = h.length - 1
    const roll = (time * 24 | 0) * 89
    grits ??= Float32Array.from({ length: 256 * 128 }, Math.random)
    const { fades, skins } = sheet!.depths(scale)
    const { px, stride } = sheet!
    for (let X = left; X < right; X++) {
      const x = X / scale
      const i = x | 0
      const t = x - i
      const top = h[i]! + (h[i + 1]! - h[i]!) * t
      if (top < 0.35) continue
      const slope = (h[Math.min(last, i + 4)]! - h[Math.max(0, i - 4)]! + h[Math.min(last, i + 10)]! - h[Math.max(0, i - 10)]!) / 28
      const face = (dark ? 0.86 : 0.96) + slope * (dark ? 0.34 : 0.24) + 0.06 * noise(x * 0.09, top * 0.1)
      const gx = X / grit | 0
      const seedTop = Math.sin(gx * 12.9898) * 43758.5
      const bump = (seedTop - Math.floor(seedTop)) * 1.1
      const from = Math.max(0, Math.round((floor - top + bump) * scale))
      const to = Math.round((floor - 1.8 * (1 - bump) * noise(x * 0.4, 4) - 2.4 * smooth(7, 0, top)) * scale)
      const slides = flow[i]! > 0.12
      const full = 255 * room(x, floor - 30)
      if (to > from) sheet!.mark(X, from, X, to)
      for (let Y = from; Y < to; Y++) {
        const deep = Math.min(Y - from, fades.length - 1)
        const gy = Y / grit | 0
        // Sliding sand on the surface is new every moment, what lies under it stays put
        const g = grits[((gy + (slides && deep < 3 * scale ? roll : 0)) & 127) << 8 | (gx & 255)]!
        const bed = 0.5 + 0.5 * SINE[((floor - Y / scale) * 0.9 + top * 0.32) * TURN & 1023]!
        let l = face * (0.66 + 0.42 * g) * fades[deep]! + skins[deep]! + bed * 0.05
        if (g > 0.985) l *= 1.45
        const inGrain = (X % grit) + (Y % grit)
        l *= inGrain === 0 ? 1.08 : inGrain === grit ? 0.82 : 1
        const under = (to - Y) / 2 + 0.4
        px[Y * stride + X] = (full * (under < 1 ? under : 1) | 0) << 24 | Math.min(255, sand.b * l) << 16 | Math.min(255, sand.g * l) << 8 | Math.min(255, sand.r * l)
      }
    }
  }

  /** The finest dust, as a blurred cloud under the grains */
  function layHaze() {
    const { w, h } = wind!
    const out = hazeImg!.data
    let any = 0
    let [l, t, r, b] = [w, h, 0, 0]
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const near = dens[i]! * 0.4 + ((x ? dens[i - 1]! : 0) + (x < w - 1 ? dens[i + 1]! : 0) + (y ? dens[i - w]! : 0) + (y < h - 1 ? dens[i + w]! : 0)) * 0.15
        if (!near) {
          out[i * 4 + 3] = 0
          continue
        }
        if (near > any) any = near
        if (x < l) l = x
        if (x > r) r = x
        if (y < t) t = y
        b = y
        const shade = 0.55 + 0.5 * lit[i]!
        out[i * 4] = sand.r * shade
        out[i * 4 + 1] = sand.g * shade
        out[i * 4 + 2] = sand.b * shade
        out[i * 4 + 3] = 255 * (1 - Math.exp(-near * 0.022)) * (dark ? 0.5 : 0.42)
      }
    }
    misty = any < 0.2 ? undefined : [Math.max(0, l - 3), Math.max(0, t - 3), Math.min(w, r + 4), Math.min(h, b + 4)]
    if (misty) haze!.getContext('2d')!.putImageData(hazeImg!, 0, 0)
  }

  function drawHaze(ctx: CanvasRenderingContext2D) {
    if (!misty) return
    const [l, t, r, b] = misty
    const size = AIR * scale
    ctx.globalCompositeOperation = 'destination-over'
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(haze!, l, t, r - l, b - t, l * size, t * size, (r - l) * size, (b - t) * size)
    ctx.globalCompositeOperation = 'source-over'
  }

  return {
    dissolve(body, act) {
      let c = crumbs.get(body.el)
      if (!c) crumbs.set(body.el, c = crumble(body, act, false, flying()))
      turn(c, false, 0.3, (0.85 + Math.min(0.9, body.w / 420)) / (0.7 + 0.3 * act.power))
    },
    restore(body, act) {
      let c = crumbs.get(body.el)
      if (!c) crumbs.set(body.el, c = crumble(body, act, true, flying()))
      turn(c, true, 0.78, 0.75 + Math.min(0.7, body.w / 480))
      // Nothing of it shows yet, but it can take the focus again
      if (!c.standing) body.veil.clip('')
    },
    gust(body, act) {
      const { power } = act
      const x = body.x + act.x
      const y = body.y + act.y
      if (puffs.length > 3) puffs.shift()
      puffs.push({ x, y, age: 0, power })
      const n = 3600 * power / (act.light ? LIGHT_LOOSE : 1)
      const reach = Math.min(body.w, 130)
      for (let i = 0; i < n; i++) {
        // Dust that lay on the element: the puff picks it up from the press outwards and throws it off downwind
        const d = Math.random() ** 1.5 * reach
        const gx = x + (Math.random() < 0.62 ? d : -d * 0.8)
        if (gx < body.x || gx > body.x + body.w) continue
        // On a tall element only what lies near the press comes off, with a frayed edge
        const top = Math.max(body.y, y - reach)
        const gy = top + Math.random() ** 1.6 * (Math.min(body.y + body.h, y + reach) - top)
        const far = Math.hypot(gx - x, Math.max(0, Math.abs(gy - y) - 16))
        if (far > reach * rand(0.5, 1.05)) continue
        const away = Math.atan2(gy - y - 5, gx - x) + rand(-0.5, 0.5)
        const v = (60 + 420 * Math.random() ** 2.2) * power * Math.exp(-d / 90)
        spawn(gx, gy, Math.cos(away) * v + 50, Math.sin(away) * v * 0.7 - rand(20, 130) * power, rand(0.35, 1.5), 0)
        loose!.age[loose!.n - 1] = -far / 520
      }
      sand = body.ink.sand
    },
    draw(f, pour) {
      const { dt, time } = f
      blind = f.blind
      prepare(f)
      let gale = 0
      for (const c of crumbs.values()) {
        sand = c.body.ink.sand
        dark = c.body.ink.dark
        gale = c.back ? -120 : 235 * smooth(0, 0.35, c.clock) * (1 - 0.35 * smooth(c.sweep + 0.4, c.sweep + 1.6, c.clock))
      }
      if (pour) {
        sand = pour.body.ink.sand
        dark = pour.body.ink.dark
      }
      sheet!.dark = dark
      const breeze = pour || pile ? (pour?.level ? 16 + 26 * (0.5 + 0.5 * noise(time * 0.45, 9)) ** 2 * 2 : 150) : puffs.length ? 190 : 95
      blow += ((gale || breeze) - blow) * (1 - Math.exp(-dt * 5))
      waited += dt
      weighing = waited >= slow
      stepPuffs(dt, weighing)
      if (weighing) {
        block()
        wind!.step(Math.min(waited, light ? 0.07 : 0.05), time, blow, gale > 0 ? 0.24 : 0.16, light)
        waited = 0
        dens.fill(0)
      }
      for (let i = 0; i < drag.length; i++) drag[i] = 1 - Math.exp(-dt * i / 32)

      stepPile(f, pour)
      if (!blind) drawPile(time)
      let busy = !!pile
      for (const [el, c] of crumbs) {
        stepCrumbs(c, dt)
        if (c.back && c.standing === c.solid.length) {
          crumbs.delete(el)
          c.body.whole()
        }
        else if (!c.back && !c.standing) {
          c.body.gone()
          if (!c.n) {
            c.body.state = 'gone'
            crumbs.delete(el)
          }
        }
        busy = true
      }
      stepLoose(dt)
      if (loose?.n || puffs.length) busy = true
      if (weighing) {
        shine()
        layHaze()
      }

      if (blind) return busy
      const ctx = f.canvas.getContext('2d')
      if (!ctx) return false
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cw, f.canvas.height)
      sheet!.print(ctx)
      drawHaze(ctx)
      return busy
    },
    finish() {
      const all = [...crumbs.values()]
      crumbs.clear()
      for (const { body, back } of all) {
        if (back) {
          body.whole()
        }
        else {
          body.state = 'gone'
          body.gone()
        }
      }
      puffs.length = 0
      if (loose) loose.n = 0
    },
    clear() {
      crumbs.clear()
      puffs.length = 0
      loose = pile = wind = sheet = haze = hazeImg = misty = undefined
      waited = SLOW
      dens = lit = new Float32Array(0)
      blow = 0
    },
  }
}

/** Sand on the wind: the element is ground into its own pixels and a small wind simulation carries every grain off */
export function useSandDust(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SandOptions> = {},
  events: SandEvents = {},
) {
  return useSandStage(canvas, target, options, createGale(), events)
}
