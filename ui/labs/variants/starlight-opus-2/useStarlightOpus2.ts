import type { MaybeRefOrGetter, Ref } from 'vue'
import { darkroom, POINT } from './nebula'
import {
  clamp, distanceTo, figureAround, keep, rand, rgba, smooth, TAU, useStarlightStage,
  type Engine, type Figure, type Light, type Point, type Room, type Scene, type Shape, type StarlightOptions,
} from './starlight'

/** A star on its way round the element */
interface Orbit {
  x: Float32Array
  y: Float32Array
  length: number
  age: number
  shed: number
  /** Path length at which it leaves its next whirl behind */
  curl: number
  side: 1 | -1
  power: number
  head: Point
}

/** A tiny spiral galaxy at the press point */
interface Galaxy extends Point { age: number, reach: number, way: 1 | -1, power: number }

/** Dust that contracts into stars and the streams between them */
interface Birth { figure: Figure, age: number, tones: number[], power: number, shape: Shape }

/** A whirl in the air, decaying as it ages */
interface Whirl extends Point { spin: number, radius: number, age: number, life: number }

const MAX_GRAINS = 4600
const MAX_WHIRLS = 26
// Fields of one grain in the flat grain array
const X = 0
const Y = 1
const VX = 2
const VY = 3
const AGE = 4
const LIFE = 5
const SIZE = 6
const WEIGHT = 7
const TONE = 8
const PHASE = 9
/** What moves the grain: the air, a galaxy, a star being born or the stream along a link */
const KIND = 10
const A = 11
const B = 12
/** Share in the haze while the air moves it, otherwise up to its kind */
const C = 13
const STRIDE = 14
const AIR = 0
const SPIRAL = 1
const STAR = 2
const STREAM = 3

const PATH = 120
const FLIGHT = 1.35
const CELL = 9
const SPIN = 0.95
const RELEASE = 2.35
const DYING = 0.5

const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.2

function createEngine(): Engine {
  const self = {}
  const grains = new Float32Array(MAX_GRAINS * STRIDE)
  let count = 0
  const points = new Float32Array((MAX_GRAINS + 64) * POINT)
  let filled = 0
  const orbits: Orbit[] = []
  const galaxies: Galaxy[] = []
  const births: Birth[] = []
  const whirls: Whirl[] = []
  let light: Light | undefined
  let shape: Shape | undefined
  let room: Room | undefined
  /** 1 while something plays in front of the element rather than behind it */
  let front = 0

  // Stream function of the air on a coarse grid; its curl is a flow that never piles up
  let psi = new Float32Array(0)
  let still = new Float32Array(0)
  let cols = 0
  let rows = 0
  let blocked = ''

  function clear() {
    count = filled = 0
    for (const list of [orbits, galaxies, births, whirls]) list.length = 0
    front = 0
    blocked = ''
    psi = still = new Float32Array(0)
    if (light) darkroom()?.leave(self)
    light = undefined
  }

  function grain(x: number, y: number, vx: number, vy: number, life: number, tone: number, weight: number) {
    if (count >= MAX_GRAINS) return -1
    const i = count++ * STRIDE
    grains[i + X] = x
    grains[i + Y] = y
    grains[i + VX] = vx
    grains[i + VY] = vy
    grains[i + AGE] = 0
    grains[i + LIFE] = life
    grains[i + SIZE] = 0.55 + 0.75 * Math.random() ** 3
    grains[i + WEIGHT] = weight
    grains[i + TONE] = tone
    grains[i + PHASE] = rand(0, TAU)
    grains[i + KIND] = AIR
    grains[i + C] = 1
    return i
  }

  function whirl(x: number, y: number, speed: number, radius: number, life: number) {
    if (whirls.length >= MAX_WHIRLS) whirls.shift()
    whirls.push({ x, y, spin: speed * radius / 0.6, radius, age: 0, life })
  }

  /** From the press out over the top edge, once round the element on a tilted orbit and a little beyond */
  function launch(s: Scene) {
    const { shape: g, room, at } = s
    const cx = g.x + g.w / 2
    const cy = g.y + g.h / 2
    const way = at.x <= cx ? 1 : -1
    // Each side as wide as there is room for
    const wideOn = (space: number) => Math.min(g.w / 2 + 40, space - 26)
    const east = wideOn(room.right - cx)
    const west = wideOn(cx - room.left)
    const ry = g.h / 2 + clamp(20 + g.w * 0.14, 30, 46)
    const from = Math.atan2(-g.h / 2 - 12, (at.x - cx) * 0.9)
    const n = 200
    const raw = new Float32Array((n + 1) * 3)
    const o: Orbit = { x: new Float32Array(PATH + 1), y: new Float32Array(PATH + 1), length: 0, age: 0, shed: 0, curl: 0, side: 1, power: s.power, head: { x: at.x, y: at.y } }
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const a = from + way * TAU * 1.12 * t
      const join = smooth(0, 0.16, t)
      const wide = 1 - 0.1 * Math.sin(t * Math.PI * 2)
      const ex = Math.cos(a) * (Math.cos(a) > 0 ? east : west) * wide
      const ey = Math.sin(a) * ry * wide + ex * -0.13 * way
      const x = clamp(at.x + (cx + ex - at.x) * join, room.left + 8, room.right - 8)
      const y = clamp(at.y + (cy + ey - at.y) * join, room.top + 8, room.bottom - 8)
      raw[i * 3] = x
      raw[i * 3 + 1] = y
      if (i) o.length += Math.hypot(x - raw[i * 3 - 3]!, y - raw[i * 3 - 2]!)
      raw[i * 3 + 2] = o.length
    }
    for (let k = 0, i = 0; k <= PATH; k++) {
      const d = (k / PATH) * o.length
      while (i < n - 1 && raw[i * 3 + 5]! < d) i++
      const f = clamp((d - raw[i * 3 + 2]!) / (raw[i * 3 + 5]! - raw[i * 3 + 2]! || 1))
      o.x[k] = raw[i * 3]! + (raw[i * 3 + 3]! - raw[i * 3]!) * f
      o.y[k] = raw[i * 3 + 1]! + (raw[i * 3 + 4]! - raw[i * 3 + 1]!) * f
    }
    if (orbits.length > 2) orbits.shift()
    orbits.push(o)
  }

  function spiral(s: Scene) {
    const g: Galaxy = { x: s.at.x, y: s.at.y, age: 0, reach: 44, way: Math.random() < 0.5 ? 1 : -1, power: s.power }
    if (galaxies.length > 2) galaxies.shift()
    galaxies.push(g)
    front = 1
    for (let i = 0, n = Math.round(720 * s.power); i < n; i++) {
      const r = clamp(-Math.log(1 - Math.random() * 0.96) * 0.46, 0.09, 1.2)
      const arm = Math.random() < 0.82
      const a = arm ? (i % 2) * Math.PI + Math.log(r * 9) * 1.9 + gauss() * 0.34 : rand(0, TAU)
      const k = grain(g.x, g.y, 0, 0, rand(0.95, 1.9), clamp(r * 1.7 + rand(-0.4, 0.3), 0, 2), rand(0.3, 0.8) * (0.6 + r))
      if (k < 0) return
      grains[k + KIND] = SPIRAL
      grains[k + A] = r * g.reach
      grains[k + B] = a
      grains[k + C] = 0.32
    }
  }

  function give(s: Scene) {
    const figure = figureAround(s.shape, s.room, clamp(Math.round((s.shape.w + s.shape.h) / 42) + 1, 7, 10))
    for (let i = 0; i < count * STRIDE; i += STRIDE) {
      if (grains[i + KIND]! < STAR) continue
      grains[i + KIND] = AIR
      grains[i + C] = 1
      grains[i + AGE] = 0.05
      grains[i + LIFE] = rand(0.4, 1.2)
    }
    births.length = 0
    births.push({ figure, age: 0, power: s.power, shape: s.shape, tones: figure.stars.map(() => Math.random() < 0.55 ? 0.1 : rand(0.8, 1.9)) })
    const { stars, links } = figure
    const near = (p: Point, wide: number, kind: number) => {
      const a = rand(0, TAU)
      const d = wide * (0.35 + 0.65 * Math.sqrt(Math.random()))
      const i = grain(clamp(p.x + Math.cos(a) * d * 1.3, s.room.left + 4, s.room.right - 4), clamp(p.y + Math.sin(a) * d, s.room.top + 4, s.room.bottom - 4), 0, 0, 9, Math.random() < 0.4 ? rand(0, 0.35) : rand(0.6, 2), rand(0.3, 0.8))
      if (i >= 0) grains[i + KIND] = kind
      return i
    }
    stars.forEach((p, k) => {
      for (let i = 0; i < 70 * s.power * p.size; i++) {
        const g = near(p, 52, STAR)
        if (g < 0) return
        grains[g + A] = k
        grains[g + B] = rand(1.5, 9) * (0.5 + p.size * 0.5)
        grains[g + C] = rand(0, TAU)
      }
    })
    links.forEach(([a, b], k) => {
      const p = stars[a]!
      const q = stars[b]!
      const len = Math.hypot(p.x - q.x, p.y - q.y)
      for (let i = 0; i < len * 2.1 * s.power; i++) {
        const u = Math.random()
        const g = near({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u }, 34, STREAM)
        if (g < 0) return
        grains[g + A] = k
        grains[g + B] = u
        grains[g + C] = gauss()
      }
    })
    // The collapsing cloud turns as a whole
    for (const p of stars) whirl(p.x, p.y, rand(26, 44) * (Math.random() < 0.5 ? 1 : -1), 24, 1.1)
  }

  function play(s: Scene) {
    if (!light) darkroom()?.join(self)
    light = s.light
    shape = s.shape
    room = s.room
    if (s.preset === 'wish') launch(s)
    else if (s.preset === 'twinkle') spiral(s)
    else give(s)
  }

  function blow(w: number, h: number, time: number, dt: number) {
    const s = shape!
    const c = Math.ceil(w / CELL) + 2
    const r = Math.ceil(h / CELL) + 2
    const key = `${c},${r},${s.x | 0},${s.y | 0},${s.w | 0},${s.h | 0}`
    if (key !== blocked) {
      blocked = key
      cols = c
      rows = r
      psi = new Float32Array(c * r)
      still = new Float32Array(c * r)
      // Nothing flows inside the element, so the air has to go round it
      for (let j = 0, i = 0; j < r; j++) for (let k = 0; k < c; k++, i++) still[i] = smooth(-6, 20, distanceTo(s, k * CELL, j * CELL))
    }
    for (const o of whirls) o.age += dt
    keep(whirls, o => o.age < o.life)
    for (let j = 0, i = 0; j < r; j++) {
      const y = j * CELL
      for (let k = 0; k < c; k++, i++) {
        const x = k * CELL
        let v = 330 * Math.sin(x * 0.031 + time * 0.5) * Math.cos(y * 0.038 - time * 0.42) + 130 * Math.sin(x * 0.071 - y * 0.052 + time * 0.9)
        for (const o of whirls) {
          const d = ((x - o.x) ** 2 + (y - o.y) ** 2) / (2 * o.radius * o.radius)
          if (d < 5) v += o.spin * (1 - o.age / o.life) * Math.exp(-d)
        }
        psi[i] = v * still[i]!
      }
    }
  }

  const WIND = { x: 0, y: 0 }
  function windAt(x: number, y: number) {
    const gx = clamp(x / CELL, 0, cols - 1.001)
    const gy = clamp(y / CELL, 0, rows - 1.001)
    const i = gx | 0
    const j = gy | 0
    const fx = gx - i
    const fy = gy - j
    const k = j * cols + i
    const a = psi[k]!
    const b = psi[k + 1]!
    const c = psi[k + cols]!
    const d = psi[k + cols + 1]!
    WIND.x = ((c - a) * (1 - fx) + (d - b) * fx) / CELL
    WIND.y = -((b - a) * (1 - fy) + (d - c) * fy) / CELL
  }

  function dot(x: number, y: number, size: number, weight: number, tone: number, haze: number) {
    if (filled >= points.length / POINT) return
    const i = filled++ * POINT
    points[i] = x
    points[i + 1] = y
    points[i + 2] = size
    points[i + 3] = weight
    points[i + 4] = tone
    points[i + 5] = haze
  }

  /** A star is a few points on top of each other: a blinding core, a corona and light on the haze */
  function sun(x: number, y: number, size: number, level: number, tone: number) {
    if (level < 0.01) return
    dot(x, y, 1.5 * size, 5.5 * level, tone, 0.16 * level)
    dot(x, y, 4.2 * size, 0.75 * level, tone, 0.12 * level)
    dot(x, y, 11 * size, 0.13 * level, tone + 0.3, 0)
  }

  function flyOrbit(o: Orbit, dt: number) {
    o.age += dt
    const u = clamp(o.age / FLIGHT)
    const d = o.length * (1 - (1 - u) ** 1.55)
    const px = o.head.x
    const py = o.head.y
    const place = (at: number) => {
      const k = at / o.length * PATH
      const i = Math.min(PATH - 1, k | 0)
      o.head.x = o.x[i]! + (o.x[i + 1]! - o.x[i]!) * (k - i)
      o.head.y = o.y[i]! + (o.y[i + 1]! - o.y[i]!) * (k - i)
    }
    const gap = 0.2 / o.power
    const speed = o.length / FLIGHT
    while (o.shed + gap < d && u < 1) {
      o.shed += gap
      place(o.shed)
      const { x, y } = o.head
      if (distanceTo(shape!, x, y) < 1.5) continue
      const a = rand(0, TAU)
      const v = 26 * Math.random() ** 2
      // A dense thread in a wide, sparse coat
      const wide = Math.random() < 0.55 ? 1.1 : 6.5
      grain(x + gauss() * wide, y + gauss() * wide, (x - px) / dt * 0.05 + Math.cos(a) * v, (y - py) / dt * 0.05 + Math.sin(a) * v, rand(1, 3.1), Math.abs(gauss()) * 0.35 + (wide > 2 ? 0.25 : 0), rand(0.3, 1))
    }
    place(d)
    // The wake breaks into whirls that turn alternately left and right
    if (d > o.curl && u < 0.97) {
      const radius = rand(9, 22)
      o.curl = d + radius * rand(1.5, 2.6)
      const len = Math.hypot(o.head.x - px, o.head.y - py) || 1
      const nx = -(o.head.y - py) / len
      const ny = (o.head.x - px) / len
      whirl(o.head.x + nx * radius * 0.28 * o.side, o.head.y + ny * radius * 0.28 * o.side, -o.side * clamp(speed * rand(0.09, 0.17), 30, 84), radius, rand(1.2, 2.2))
      o.side = o.side > 0 ? -1 : 1
    }
    const before = u - dt / FLIGHT
    if (u >= 0.94 && before < 0.94) {
      // It comes apart in a soft burst
      for (let i = 0; i < 260 * o.power; i++) {
        const a = rand(0, TAU)
        const v = 240 * Math.random() ** 0.7
        grain(o.head.x, o.head.y, Math.cos(a) * v, Math.sin(a) * v, rand(0.7, 2.1), rand(0, 0.8), rand(0.3, 1))
      }
      whirl(o.head.x, o.head.y, 60 * o.side, 20, 1.3)
    }
    const level = smooth(0, 0.07, u) * (1 - smooth(0.93, 1, u)) + 1.3 * Math.exp(-(((u - 0.95) / 0.022) ** 2))
    if (o.age < FLIGHT) sun(o.head.x, o.head.y, 1, level, 0)
  }

  function moveGrain(i: number, dt: number) {
    const kind = grains[i + KIND]!
    const age = grains[i + AGE]! += dt
    let x = grains[i + X]!
    let y = grains[i + Y]!
    if (kind === SPIRAL) {
      const g = galaxies[galaxies.length - 1]
      if (!g || g.age > SPIN + grains[i + PHASE]! * 0.03) grains[i + KIND] = AIR
      else {
        // A flat rotation curve, as in real galaxies: the inside laps the outside and winds up the arms
        const r = grains[i + A]!
        const open = 1 - (1 - clamp(g.age / 0.5)) ** 3
        const a = grains[i + B]! += g.way * dt * (76 / (r + 5)) * (1 - 0.45 * smooth(0.3, SPIN, g.age))
        const ex = Math.cos(a * 1) * r * open
        const ey = Math.sin(a) * r * open * 0.62
        const nx = g.x + ex * 0.93 + ey * 0.36
        const ny = g.y - ex * 0.36 + ey * 0.93
        grains[i + VX] = (nx - x) / dt * 0.55
        grains[i + VY] = (ny - y) / dt * 0.55
        grains[i + X] = nx
        grains[i + Y] = ny
        return
      }
    }
    windAt(x, y)
    let tx = WIND.x
    let ty = WIND.y - 3
    let k = 1 - Math.exp(-dt * 4.2)
    if (kind >= STAR) {
      const b = births[0]
      const stars = b?.figure.stars
      if (!b || !stars) grains[i + KIND] = AIR
      else {
        const held = smooth(0.12, 0.75, b.age)
        let gx: number
        let gy: number
        if (kind === STAR) {
          const s = stars[grains[i + A]!]!
          const a = grains[i + C]! += dt * 11 / (grains[i + B]! + 1)
          gx = s.x + Math.cos(a) * grains[i + B]!
          gy = s.y + Math.sin(a) * grains[i + B]! * 0.6
        }
        else {
          const [from, to] = b.figure.links[grains[i + A]!]!
          const p = stars[from]!
          const q = stars[to]!
          let u = grains[i + B]! + dt * 0.16
          if (u > 1) u -= 1
          grains[i + B] = u
          const len = Math.hypot(q.x - p.x, q.y - p.y) || 1
          // Streams are slack ropes of dust, pinched where they meet a star
          const off = grains[i + C]! * (0.6 + 3 * u * (1 - u)) + Math.sin(u * 9 + b.age * 2.2 + grains[i + A]!) * 2.2 * u * (1 - u)
          gx = p.x + (q.x - p.x) * u - (q.y - p.y) / len * off
          gy = p.y + (q.y - p.y) * u + (q.x - p.x) / len * off
          // Grains that jump back to the start of the link do so unseen
          if (Math.abs(gx - x) + Math.abs(gy - y) > 50 && b.age > 1.2) {
            x = gx
            y = gy
          }
        }
        const dx = gx - x
        const dy = gy - y
        tx = tx * (1 - held) + (dx * 7.5 - dy * 3.2 * (1 - held)) * held
        ty = ty * (1 - held) + (dy * 7.5 + dx * 3.2 * (1 - held)) * held
        k = 1 - Math.exp(-dt * (4.2 + 14 * held))
        if (b.age > RELEASE + grains[i + PHASE]! * 0.05) {
          grains[i + KIND] = AIR
          grains[i + C] = 1
          grains[i + AGE] = 0.05
          grains[i + LIFE] = rand(0.7, 2.4)
          const a = rand(0, TAU)
          const v = rand(4, 60)
          grains[i + VX] = Math.cos(a) * v
          grains[i + VY] = Math.sin(a) * v
          return
        }
      }
    }
    const vx = grains[i + VX]! += (tx - grains[i + VX]!) * k
    const vy = grains[i + VY]! += (ty - grains[i + VY]!) * k
    grains[i + X] = x + vx * dt
    grains[i + Y] = y + vy * dt
  }

  function showGrain(i: number, r: Room) {
    const age = grains[i + AGE]!
    const kind = grains[i + KIND]!
    const t = age / grains[i + LIFE]!
    const x = grains[i + X]!
    const y = grains[i + Y]!
    const phase = grains[i + PHASE]!
    const rim = smooth(3, 30, Math.min(x - r.left, r.right - x, y - r.top, r.bottom - y))
    const birth = births[0]
    const fade = (kind >= STAR ? smooth(0, 0.35, age) : smooth(0, 0.05, age) * (1 - t) ** 1.3) * rim
    if (fade < 0.01) return
    // Most grains only shimmer; now and then one flashes
    const flash = Math.max(0, Math.sin(age * (3 + phase * 0.5) + phase * 7)) ** 26
    const level = grains[i + WEIGHT]! * fade * (0.42 + 0.2 * Math.sin(age * 13 + phase) + 2.6 * flash)
    const cooled = kind === AIR ? grains[i + TONE]! + 1.5 * t * t : grains[i + TONE]!
    const thin = kind >= STAR && birth ? 1.4 - 1.02 * smooth(0.4, 1, birth.age) : grains[i + C]! * (0.42 + 0.58 * smooth(0, 0.8, age))
    dot(x, y, grains[i + SIZE]!, level, Math.min(2, cooled), 0.017 * fade * thin)
  }

  function shine(b: Birth, dt: number) {
    const before = b.age
    b.age += dt
    if (before < RELEASE && b.age >= RELEASE) for (const p of b.figure.stars) whirl(p.x, p.y, rand(28, 52) * (Math.random() < 0.5 ? 1 : -1), rand(14, 26), 1.8)
    b.figure.stars.forEach((s, i) => {
      const born = b.age - 0.5 - i * 0.05
      const end = b.age - RELEASE - i * 0.03
      if (born < 0 || end > DYING) return
      const flare = Math.exp(-(((born - 0.12) / 0.1) ** 2))
      const level = smooth(0, 0.16, born) * (0.6 + 0.9 * flare) * (1 - smooth(0, DYING, end)) * (0.93 + 0.07 * Math.sin(b.age * 14 + i * 2))
      sun(s.x, s.y, 0.5 + s.size * 0.42, level, b.tones[i]!)
    })
  }

  function frame(ctx: CanvasRenderingContext2D, dt: number, time: number) {
    if (!light || !shape || !room) return false
    const w = ctx.canvas.offsetWidth
    const h = ctx.canvas.offsetHeight
    filled = 0
    blow(w, h, time, dt)
    for (const g of galaxies) {
      g.age += dt
      const u = g.age / SPIN
      sun(g.x, g.y, 0.95, smooth(0, 0.08, u) * (0.3 + 0.7 * Math.exp(-u * 6)) * (1 - smooth(0.6, 1.15, u)), 0)
    }
    for (const o of orbits) flyOrbit(o, dt)
    for (const b of births) shine(b, dt)
    for (let n = 0; n < count;) {
      const i = n * STRIDE
      moveGrain(i, dt)
      if (grains[i + AGE]! >= grains[i + LIFE]!) {
        count--
        grains.copyWithin(i, count * STRIDE, (count + 1) * STRIDE)
        continue
      }
      showGrain(i, room)
      n++
    }
    keep(galaxies, g => g.age < SPIN * 1.3)
    keep(orbits, o => o.age < FLIGHT)
    keep(births, b => b.age < RELEASE + 1)
    if (!galaxies.length) front = Math.max(0, front - dt * 1.4)

    const view = darkroom()
    if (view) view.render(ctx, w, h, points, filled, light, shape, front, time)
    else plain(ctx)
    return count + orbits.length + galaxies.length + births.length > 0
  }

  /** Without WebGL 2: just the grains, no haze */
  function plain(ctx: CanvasRenderingContext2D) {
    const styles = [light!.main, light!.soft, light!.cool].map(c => rgba(c))
    for (let i = 0; i < filled * POINT; i += POINT) {
      const size = Math.min(5, points[i + 2]! * 1.2)
      ctx.globalAlpha = Math.min(1, points[i + 3]!)
      ctx.fillStyle = styles[Math.min(2, Math.round(points[i + 4]!))]!
      ctx.fillRect(points[i]! - size / 2, points[i + 1]! - size / 2, size, size)
    }
  }

  return { play, frame, clear }
}

/**
 * Starlight as a nebula: thousands of grains ride a swirling flow that has to go round the element, and glow
 * together as haze. The canvas overlays the target and should leave room around it.
 */
export function useStarlightOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<StarlightOptions> = {},
) {
  return useStarlightStage(canvas, target, options, createEngine())
}
