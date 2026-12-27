import type { MaybeRefOrGetter, Ref } from 'vue'
import { Air, around, facing, multiply, rotate, type Quat, type Vec } from './air'
import { Pieces, plainHalo, sharedPainter, type Painter } from './render'
import { clamp, distance, edgeAt, lerp, nearestEdge, rand, smooth, TAU, usePetalsStage, type Bed, type Engine, type Frame, type PetalsOptions } from './stage'

export type { PetalsBurst, PetalsOptions, PetalsOrigin, PetalsPreset } from './stage'

const NATURAL = '#f3bdb4'
const OPEN = 1.9
const STAY = 5.4
const CLOSE = 1.2
const MAX_LOOSE = 340
/** From the fruit to the middle of the parasol, in head radii */
const STALK = 0.6
const FALL = 15

interface Seed { dir: Vec, roll: number, seed: number, /** Age of the head at which it lets go */ leaves: number, gone: boolean }

/** One head on its stem */
interface Head {
  bed: Bed
  /** Arc length on the outline */
  at: number
  size: number
  z: number
  /** Where the head stands from the foot of its stem, and how the stem bends on the way */
  dx: number
  dy: number
  bend: Vec
  turn: Quat
  seeds: Seed[]
  grown: number
  state: 'grow' | 'close' | 'shed'
  age: number
  delay: number
  pace: number
  until: number
  left: number
  sway: number
  swing: number
  limp: number
}

interface Loose {
  bed: Bed
  /** The middle of the parasol, which the seed hangs from */
  pos: Vec
  vel: Vec
  /** Where the parasol points, and how fast that swings */
  up: Vec
  swing: Vec
  roll: number
  spin: number
  size: number
  seed: number
  slow: number
  /** Size it grows or shrinks to once loose, and how far the wind takes it along */
  goal: number
  light: number
  phase: number
  age: number
  life: number
  open: number
  lands: boolean
  aim: number | undefined
  rest: { x: number, since: number, until: number, lean: number } | undefined
  stray: boolean
}

function createDandelion(): Engine {
  let own: Painter | undefined
  let heads: Head[] = []
  let flying: Loose[] = []
  let moving = false
  let due = Infinity
  const pieces = new Pieces()
  const air = new Air()
  const swayed: Quat = [0, 0, 0, 1]
  const aim: Quat = [0, 0, 0, 1]
  const part: Quat = [0, 0, 0, 1]
  const dir: Vec = [0, 0, 0]
  const from: Vec = [0, 0, 0]

  function paint() {
    if (!own) {
      own = sharedPainter()
      own.users++
    }
    return own
  }

  function head(bed: Bed, at: number, size: number, tall: number, delay: number, pace: number): Head {
    const e = edgeAt(bed, at)
    const side = e.nx || rand(-0.5, 0.5)
    // Stems leave the outline straight and turn up to the light; below the element they hang out sideways
    const up = e.ny > 0.5 ? 0.35 : -1
    const lx = e.nx * 0.75 + side * 0.35 + rand(-0.22, 0.22)
    const ly = e.ny > 0.5 ? 0.9 : e.ny * 0.6 + up * 0.62
    const l = Math.hypot(lx, ly)
    const n = Math.round(clamp(size * 1.9, 24, 42))
    return {
      bed, at, size, delay, pace,
      z: Math.random() < 0.5 ? -size * rand(1.1, 1.6) : size * rand(0.3, 1),
      dx: lx / l * tall, dy: ly / l * tall,
      bend: [e.nx * tall * 0.42, e.ny * tall * 0.42, 0],
      turn: facing([0, 0, 0, 1], lx / l * 0.8, ly / l * 0.8, rand(0.25, 0.7)),
      seeds: Array.from({ length: n }, (_, i): Seed => {
        const z = 1 - (i + 0.5) / n * 1.82
        const r = Math.sqrt(1 - z * z)
        const a = i * 2.39996
        return { dir: [Math.cos(a) * r, Math.sin(a) * r, z], roll: rand(0, TAU), seed: rand(0, 9), leaves: 0, gone: false }
      }),
      grown: 0, state: 'grow', age: 0, until: 0, left: 1, sway: 0, swing: 0, limp: rand(0.75, 1.25),
    }
  }

  /** A small meadow: tall heads on the top edge, shorter ones round the sides and below */
  function plant(bed: Bed, hurry = 1) {
    const start = nearestEdge(bed, bed.from)
    const size = 21 * bed.k
    const n = Math.max(4, Math.round(bed.round / (size * 3.7) * (0.45 + 0.55 * bed.power)))
    const phase = rand(0, 1)
    for (let i = 0; i < n; i++) {
      const at = (i + phase + rand(-0.32, 0.32)) / n * bed.round
      const e = edgeAt(bed, at)
      let away = Math.abs(at - start) % bed.round
      away = Math.min(away, bed.round - away) / (bed.round / 2)
      const s = size * rand(0.68, 1.12) * (e.ny > 0.5 ? 0.82 : 1)
      const tall = s * (e.ny < -0.5 ? rand(1.15, 2.3) : e.ny > 0.5 ? rand(0.95, 1.4) : rand(1, 1.6))
      heads.push(head(bed, at, s, tall, (away * 1.05 + rand(0, 0.25)) * hurry, OPEN * rand(0.85, 1.2) * hurry))
    }
    heads.sort((a, b) => a.z - b.z)
  }

  const mine = (bed: Bed) => heads.filter(h => h.bed === bed && h.state !== 'shed')

  function shed(h: Head, after: number) {
    h.state = 'shed'
    // The side in the wind goes first, a few hold on till the end
    for (const s of h.seeds) s.leaves = h.age + after + 0.45 * (0.5 + 0.5 * s.dir[0]) + rand(0, 0.55) + (Math.random() < 0.12 ? rand(0.3, 0.8) : 0)
  }

  function loose(bed: Bed, pos: Vec, up: Vec, size: number, more: Partial<Loose> = {}): Loose {
    return {
      bed, pos, up, size, vel: [0, 0, 0], swing: [0, 0, 0], roll: rand(0, TAU), spin: rand(-0.7, 0.7), seed: rand(0, 9), slow: FALL * rand(0.6, 1.5), goal: size, light: rand(0.7, 1.45), phase: rand(0, TAU),
      age: 0, life: rand(5, 8), open: 1, lands: false, aim: undefined, rest: undefined, stray: false, ...more,
    }
  }

  function put(index: number, pos: Vec, turn: Quat, size: number, open: number, seed: number, flutter: number, sun: number, alpha: number) {
    const o = pieces.seeds.next()
    const d = pieces.seeds.data
    d[o] = pos[0]
    d[o + 1] = pos[1]
    d[o + 2] = pos[2]
    d[o + 3] = size
    d[o + 4] = turn[0]
    d[o + 5] = turn[1]
    d[o + 6] = turn[2]
    d[o + 7] = turn[3]
    d[o + 8] = open
    d[o + 9] = 0
    d[o + 10] = seed
    d[o + 11] = flutter
    d[o + 12] = index
    d[o + 13] = sun
    d[o + 14] = 0
    d[o + 15] = alpha
    if (pos[2] < -28) pieces.far = true
    if (pos[2] > 40) pieces.near = true
  }

  /** Moves one head and draws it; true while it changes */
  function show(h: Head, index: number, dt: number) {
    const { bed, size } = h
    const { ink, alpha } = bed
    h.age += dt
    const before = h.grown
    const closing = h.state === 'close' || (h.state === 'shed' && h.left < 0.04)
    if (closing) {
      if (h.state === 'shed' || h.age > h.delay) h.grown = Math.max(0, h.grown - dt / CLOSE)
    }
    else if (h.age > h.delay) h.grown = Math.min(1, h.grown + dt / h.pace)
    const e = edgeAt(bed, h.at)
    const fx = bed.x + e.x - e.nx * 3
    const fy = bed.y + e.y - e.ny * 3
    air.sample(fx + h.dx, fy + h.dy, 0)
    h.swing += ((clamp(air.x / 110, -1, 1) * 0.42 * h.limp - h.sway) * 30 - h.swing * 3.6) * dt
    h.sway += h.swing * dt
    if (!air.speed && Math.abs(h.sway) < 0.004 && Math.abs(h.swing) < 0.02) h.sway = h.swing = 0
    const changing = h.grown !== before || h.state !== 'grow' || h.sway !== 0 || h.grown < 1
    if (!h.grown) return changing

    // The stem shoots up first, then the head unfolds
    const rise = smooth(0, 0.62, h.grown)
    const open = smooth(0.36, 1, h.grown)
    const tall = Math.hypot(h.dx, h.dy)
    const cx = fx + (h.dx + h.sway * tall * 0.95) * rise
    const cy = fy + (h.dy + Math.abs(h.sway) * tall * 0.25) * rise
    const mx = fx + h.bend[0] * rise + h.sway * tall * 0.2
    const my = fy + h.bend[1] * rise
    const footZ = Math.min(h.z, -2)
    const wood = smooth(0, 0.15, h.grown) * alpha
    let px = fx
    let py = fy
    let pz = footZ
    for (let i = 1; i <= 7; i++) {
      const t = i / 7
      const a = (1 - t) ** 2
      const b = 2 * t * (1 - t)
      const c = t * t
      const x = fx * a + mx * b + cx * c
      const y = fy * a + my * b + cy * c
      const z = lerp(footZ, h.z, t)
      const red = 0.5 + 0.12 * (1 - t)
      pieces.strand(px, py, pz, 0.052 * size, x, y, z, 0.044 * size, red, 0.52 - 0.12 * (1 - t), 0.3, wood)
      px = x
      py = y
      pz = z
    }
    multiply(swayed, around(part, 0.15, 0, 1, h.sway * 0.9), h.turn)
    // The cushion the seeds stand on, with the sepals folded back under it
    const down = rotate(dir, swayed, 0, 0, -1)
    const dx = down[0]
    const dy = down[1]
    const pad = size * (0.07 + 0.045 * open)
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU
      const back = lerp(-0.9, 0.7, open)
      const s = rotate(dir, swayed, Math.cos(a) * 0.8, Math.sin(a) * 0.8, -back)
      pieces.strand(cx, cy, h.z, size * 0.04, cx + s[0] * size * 0.2, cy + s[1] * size * 0.2, h.z + s[2] * size * 0.2, size * 0.012, 0.42, 0.47, 0.26, wood)
    }
    pieces.strand(cx, cy, h.z, pad, cx + dx * pad * 0.8, cy + dy * pad * 0.8, h.z, pad * 0.7, 0.66, 0.56, 0.4, wood)

    const full = h.left * open * alpha
    if (full > 0.02) {
      const r = size * (0.5 + 0.5 * open)
      if (ink.dark) pieces.shade(cx - r * 0.12, cy - r * 0.2, r * 0.95, 0, r * 0.95, 1, true, ink.base, 0.17 * full)
      else {
        pieces.shade(cx + 3, cy + 5, r * 0.8, 0, r * 0.8, 1, false, ink.deep, 0.1 * full)
        pieces.shade(cx, cy, r * 0.86, 0, r * 0.86, 1, false, ink.base, 0.26 * full)
      }
    }

    let on = 0
    const spread = lerp(0.2, 1, open)
    const s = size * lerp(0.5, 1, smooth(0.3, 0.9, h.grown))
    if (h.state !== 'shed' || h.left > 0) {
      for (const o of h.seeds) {
        if (o.gone) continue
        // A closed head holds all its seeds upright in a tuft
        const tilt = Math.acos(clamp(o.dir[2], -1, 1)) * spread
        const flat = Math.hypot(o.dir[0], o.dir[1]) || 1
        const v = rotate(dir, swayed, o.dir[0] / flat * Math.sin(tilt), o.dir[1] / flat * Math.sin(tilt), Math.cos(tilt))
        facing(aim, v[0], v[1], v[2] + 1e-4)
        multiply(aim, aim, around(part, 0, 0, 1, o.roll))
        from[0] = cx + v[0] * size * 0.09
        from[1] = cy + v[1] * size * 0.09
        from[2] = h.z + v[2] * size * 0.09
        if (h.state === 'shed' && h.age > o.leaves) {
          o.gone = true
          if (flying.length < MAX_LOOSE) free(h, v, from, s, o)
          continue
        }
        on++
        put(index, from, aim, s, open, o.seed, Math.min(1, air.speed / 90), 0, alpha * smooth(0.18, 0.4, h.grown))
      }
      if (h.state === 'shed') h.left = on / h.seeds.length
    }
    return changing
  }

  function free(h: Head, v: Vec, at: Vec, size: number, o: Seed) {
    const reach = size * STALK
    const p = loose(h.bed, [at[0] + v[0] * reach, at[1] + v[1] * reach, at[2] + v[2] * reach], [...v], size, { seed: o.seed, roll: o.roll, goal: Math.max(size, 13) * rand(0.72, 1.22), lands: h.z > 0 && Math.random() < 0.2 })
    air.sample(p.pos[0], p.pos[1], p.pos[2])
    p.vel = [air.x * 0.3 + v[0] * 16, air.y * 0.3 + v[1] * 16 - rand(2, 14), v[2] * 10]
    const roll = Math.random()
    if (h.z < 0) p.vel[2] -= rand(0, 55)
    else if (roll < 0.09) p.vel[2] += rand(60, 110)
    else p.vel[2] += rand(-6, 24)
    flying.push(p)
  }

  /** Moves one loose seed and draws it; false when it is gone. The parasol goes with the air, the fruit hangs under it and swings. */
  function sail(p: Loose, index: number, f: Frame) {
    const { bed, pos, vel, up, swing } = p
    const { dt, time } = f
    p.age += dt
    p.size += (p.goal - p.size) * (1 - Math.exp(-dt * 1.2))
    let still = false
    let flutter = 0.5
    const top = bed.y - bed.h / 2
    const reach = p.size * STALK
    let gx = 0
    let gz = 0.12
    if (p.rest) {
      const { rest } = p
      const t = time - rest.since
      // It stands on its fruit and leans, quivering for a moment
      gx = rest.lean + Math.exp(-t * 1.5) * 0.2 * Math.sin(t * 7)
      const settle = 1 - Math.exp(-dt * 10)
      const x = bed.x + rest.x + up[0] * reach
      const y = top + 1 + up[1] * reach
      pos[0] += (x - pos[0]) * settle
      pos[1] += (y - pos[1]) * settle
      pos[2] += (4 + up[2] * reach - pos[2]) * settle
      still = t > 3.4
      flutter = Math.exp(-t * 1.2) * 0.6
      if (time > rest.until || air.speed > 64) {
        p.rest = undefined
        p.lands = still = false
        p.aim = undefined
        p.age = 0
        p.life = rand(3, 4.5)
        p.vel = [rand(4, 14), rand(-34, -20), rand(2, 14)]
        air.gust(38, 1.8)
      }
    }
    else {
      air.sample(pos[0], pos[1], pos[2])
      const calm = 1 - Math.exp(-dt * 3.4)
      const bob = Math.sin(time * 1.3 + p.phase)
      let wx = air.x * p.light + bob * 9
      let wz = air.z * 0.7
      const wy = air.y + p.slow + Math.cos(time * 1.7 + p.phase) * 5 + (p.aim === undefined ? 0 : 16)
      if (p.aim !== undefined) {
        wx += clamp((bed.x + p.aim + up[0] * reach - pos[0]) * 2.6, -60, 60)
        wz += clamp((6 - pos[2]) * 1.6, -30, 30)
      }
      gx = clamp((wx - vel[0]) * 0.02 + vel[0] * 0.0024 + 0.3 * Math.sin(time * 1.9 * p.light + p.phase), -0.9, 0.9)
      gz = clamp((wz - vel[2]) * 0.02 + 0.22 + 0.34 * Math.cos(time * 1.3 * p.light + p.phase), -0.7, 0.8)
      vel[0] += (wx - vel[0]) * calm
      vel[1] += (wy - vel[1]) * calm
      vel[2] += (wz - vel[2]) * calm * 0.5
      for (let i = 0; i < 3; i++) pos[i]! += vel[i]! * dt
      const x = pos[0] - up[0] * reach - bed.x
      const y = pos[1] - up[1] * reach
      if (p.lands && vel[1] > 0 && y > top - 1 && y < top + 7 && Math.abs(x) < bed.w / 2 - bed.r * 0.7 && Math.abs(pos[2]) < 30) {
        p.rest = { x, since: time, until: time + (p.aim === undefined ? rand(3, 6) : rand(6.5, 9.5)), lean: rand(-0.4, 0.4) }
      }
    }
    // A pendulum: springs back to hanging straight down
    const l = Math.hypot(gx, 1, gz)
    const goal = [gx / l, -1 / l, gz / l]
    for (let i = 0; i < 3; i++) {
      swing[i]! += ((goal[i]! - up[i]!) * 26 - swing[i]! * 2.6) * dt
      up[i]! += swing[i]! * dt
    }
    const long = Math.hypot(up[0], up[1], up[2]) || 1
    for (let i = 0; i < 3; i++) up[i]! /= long
    if (!p.rest) p.roll += p.spin * dt

    const fade = p.rest ? 1 : 1 - smooth(p.life - 1.2, p.life, p.age)
    if (fade <= 0 || pos[0] < -30 || pos[0] > f.w + 30 || pos[1] > f.h + 30 || pos[1] < -40 || pos[2] > 230) return false
    const alpha = fade * bed.alpha * smooth(0, 0.4, p.stray || p.aim !== undefined ? p.age : 1) * (1 - smooth(130, 220, pos[2]))
    facing(aim, up[0], up[1] + 1e-4, up[2])
    multiply(aim, aim, around(part, 0, 0, 1, p.roll))
    for (let i = 0; i < 3; i++) from[i] = pos[i]! - up[i]! * reach
    from[2] = Math.max(from[2], pos[2] < 0 ? -1e3 : 0.5)
    put(index, from, aim, p.size, p.open, p.seed, flutter, 0.55, alpha)
    if (from[2] > 0 && distance(bed, pos[0], pos[1]) < 10) {
      const { ink } = bed
      const z = pos[2]
      const r = p.size * 0.34
      pieces.shade(pos[0] + 2 + z * 0.2, pos[1] + 3 + z * 0.42, r, 0, r * 0.7, 1, false, ink.dark ? { r: 6, g: 5, b: 8 } : ink.deep, (ink.dark ? 0.3 : 0.2) * alpha / (1 + z * 0.04))
      if (p.rest) pieces.shade(from[0] + 2, top + 2, p.size * 0.2, 0, 1.6, 0.9, false, ink.dark ? { r: 0, g: 0, b: 0 } : ink.deep, 0.4 * alpha)
    }
    if (still) due = Math.min(due, p.rest!.until)
    else moving = true
    return true
  }

  function fall(bed: Bed, x: number, late: number) {
    const p = loose(bed, [bed.x + x + rand(-34, 16), bed.y - bed.h / 2 - rand(66, 92) - late * 26, rand(0, 9)], [rand(-0.4, 0.4), -0.9, 0.2], 25 * Math.sqrt(bed.k) * rand(0.85, 1.12), { lands: true, aim: x, life: 11 })
    p.vel = [rand(2, 14), 14, 0]
    flying.push(p)
    return p
  }

  /** Spots on the top edge, unevenly spread */
  function places(bed: Bed) {
    const n = Math.round(clamp(bed.w / (50 * bed.k) * (0.5 + 0.5 * bed.power), 2, 7))
    const reach = bed.w / 2 - Math.max(bed.r * 0.9, 7)
    return Array.from({ length: n }, (_, i) => lerp(-reach, reach, clamp((i + rand(-0.1, 1.1)) / n)))
  }

  return {
    color: NATURAL,
    bloom(bed) {
      const there = mine(bed)
      for (const h of there) Object.assign(h, { state: 'grow', age: h.delay, delay: 0, until: 0 })
      if (!there.length) plant(bed)
      air.gust(17, 1.6)
    },
    scatter(bed) {
      let there = mine(bed)
      const bare = !there.length
      if (bare) {
        plant(bed, 0.42)
        there = mine(bed)
      }
      for (const h of there) shed(h, bare ? Math.max(0, h.delay + h.pace * 0.9 - h.age) : 0.1 + (edgeAt(bed, h.at).x / bed.w + 0.5) * 0.6)
      air.gust(108, bare ? 2.8 : 2.4)
    },
    settle(bed) {
      places(bed).forEach((x, i) => fall(bed, x, i % 3 * rand(0.3, 0.9)))
      air.gust(9, 1)
    },
    retreat(bed) {
      for (const h of mine(bed)) Object.assign(h, { state: 'close', age: 0, delay: rand(0, 0.5) })
    },
    drift(bed) {
      if (flying.length > 40) return
      const high = Math.random() < 0.65
      const y = high ? bed.y - bed.h / 2 - rand(8, 52) : bed.y + rand(-0.2, 0.5) * bed.h
      const p = loose(bed, [bed.x - bed.w / 2 - rand(60, 86), y, high ? rand(-6, 26) : -rand(10, 28)], [rand(-0.3, 0.3), -0.9, 0.2], 23 * Math.sqrt(bed.k) * rand(0.85, 1.15), { stray: true, lands: high && Math.random() < 0.4, life: 9 })
      p.vel = [rand(20, 34), rand(-6, 6), rand(-3, 6)]
      flying.push(p)
      air.gust(rand(32, 46), 4)
    },
    fit() {},
    pose(bed, preset) {
      if (preset !== 'settle') {
        plant(bed)
        for (const h of mine(bed)) Object.assign(h, { grown: 1, delay: 0 })
        return
      }
      for (const x of places(bed)) {
        const p = fall(bed, x, 0)
        const lean = rand(-0.4, 0.4)
        p.up = [lean, -0.9, 0.12]
        p.pos = [bed.x + x + lean * p.size * STALK, bed.y - bed.h / 2 - 0.9 * p.size * STALK, 5]
        p.rest = { x, since: -1000, until: Infinity, lean }
        p.age = 1
      }
    },
    wipe(bed) {
      heads = heads.filter(h => h.bed !== bed)
      flying = flying.filter(p => p.bed !== bed)
    },
    draw(f, beds) {
      const painter = paint()
      pieces.reset()
      moving = false
      due = Infinity
      const calm = beds.every(b => b.reduced)
      if (!calm) air.step(f.dt, f.time, beds)
      let n = 0
      for (const h of heads) {
        if (show(h, beds.indexOf(h.bed), f.dt)) moving = true
        if (h.state === 'grow' && !h.bed.held && !h.bed.reduced && h.grown === 1) {
          h.until ||= f.time + STAY
          if (f.time > h.until) Object.assign(h, { state: 'close', age: 0, delay: rand(0, 0.6) })
          else due = Math.min(due, h.until)
        }
        if (h.state === 'grow' || h.grown || (h.state === 'shed' && h.left)) heads[n++] = h
      }
      heads.length = n
      n = 0
      for (const p of flying) if (sail(p, beds.indexOf(p.bed), f)) flying[n++] = p
      flying.length = n
      if (painter.ok) painter.draw(f, beds, pieces)
      else for (const bed of beds) plainHalo(f, bed, bed.alpha * Math.max(0, ...heads.filter(h => h.bed === bed).map(h => smooth(0, 1, h.grown) * h.left)))
      if (calm) return Infinity
      return moving || (air.speed > 0 && n > 0) ? 0 : Math.max(0.001, due - f.time)
    },
    empty: all => !heads.length && !flying.some(p => !all || !p.stray),
    clear() {
      heads = []
      flying = []
      air.speed = air.goal = air.left = 0
      own?.leave()
      own = undefined
    },
  }
}

/** Dandelion clocks: heads of fine, backlit hairs open on their stems, and the seeds sail off hanging from their parasols */
export function usePetalsOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<PetalsOptions> = {},
) {
  return usePetalsStage(canvas, target, options, createDandelion())
}
