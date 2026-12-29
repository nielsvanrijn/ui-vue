import type { MaybeRefOrGetter, Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { Fluid, HOLES, MAX_SOLIDS, warm, type Flow, type Stir } from './fluid'
import { Puffs } from './puffs'
import { FULL, FULL_PACE, INK_SUPPORT, LIGHTER, LIGHTER_PACE } from './support'
import { clamp, edgeAt, mix, nearestEdge, rand, smooth, TAU, useInkHost, type Burst, type Engine, type InkOptions, type Subject, type Veil } from './host'

/** Seconds each preset keeps feeding the flow, and until its last ink has thinned out */
const FEED = { drop: 0.5, swirl: 1.15, vanish: 1.25 }
const LIFE = { drop: 3.4, swirl: 3.8, vanish: 4 }
const SOFT = 46

interface Pour extends Burst {
  s: Subject
  age: number
  /** Arc length where a swirl starts */
  from: number
  /** How far a vanish had come in the last frame */
  grown: number
}

const WHITE = { r: 255, g: 255, b: 255 }
const BLACK = { r: 0, g: 0, b: 0 }
const point = { x: 0, y: 0, nx: 0, ny: 0 }

const wobble = (t: number, seed: number) => Math.sin(t * 1.7 + seed) * 0.6 + Math.sin(t * 2.9 + seed * 2.3) * 0.4

const holesOf = new WeakMap<Veil, Float32Array>()

/** Where the element starts to give way: first at the origin, then at scattered spots further out (x, y, speed) */
function holes(v: Veil) {
  let out = holesOf.get(v)
  if (out) return out
  out = new Float32Array(HOLES * 3)
  let reach = 0
  for (const [cx, cy] of [[0, 0], [v.w, 0], [0, v.h], [v.w, v.h]] as const) reach = Math.max(reach, Math.hypot(cx - v.x, cy - v.y))
  out.set([v.x, v.y, reach + SOFT])
  for (let i = 1; i < HOLES; i++) {
    const n = Math.sin(v.seed * 7.3 + i * 91.7) * 43758.5
    const m = Math.sin(v.seed * 3.1 + i * 47.3) * 24634.6
    out.set([(n - Math.floor(n)) * v.w, (m - Math.floor(m)) * v.h, reach * (0.34 + 0.05 * (i % 4))], i * 3)
  }
  holesOf.set(v, out)
  return out
}

const growth = (p: number) => p * (0.55 + 0.45 * p)

/** Ink in water, smoke in air: a lit fluid simulated on the GPU, with the element standing in the flow */
export function useInkSmoke(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<InkOptions> = {},
) {
  let fluid: Flow | undefined
  let pours: Pour[] = []
  /** The flow has one colour at a time: that of the latest burst */
  let owner: Subject | undefined
  let linger = 0
  /** Seconds since the last step */
  let owed = 0
  let grade = FULL
  let pace = FULL_PACE
  let unwatch: (() => void) | undefined
  const stir: Stir = {
    dt: 0, time: 0, solves: FULL_PACE.solves, rise: 0, turbulence: 0, scale: 0, curl: 0, fade: 0, thin: 0,
    source: new Float32Array(4), boxes: new Float32Array(MAX_SOLIDS * 4), boxInfo: new Float32Array(MAX_SOLIDS * 2), releases: [],
  }

  function pour(p: Pour, dt: number) {
    const f = fluid!
    const { s, age } = p
    const amount = 0.55 + 0.45 * p.power
    if (p.preset === 'drop') {
      // Ink first, then clear water from the same point: the drop opens into a ring, and jets of
      // different strength break that ring into plumes
      const push = 1 - smooth(0.12, FEED.drop, age)
      stir.source.set([p.x, p.y, 9, 265 * push * amount])
      f.splat(p.x, p.y, 7, 0, 0, 240 * (1 - smooth(0, 0.2, age)) * dt)
      for (let i = 0; i < 7; i++) {
        const a = p.seed + i * TAU / 7 + 0.35 * Math.sin(p.seed * 9 + i * 5)
        const v = (0.35 + 0.65 * Math.abs(Math.sin(p.seed * 5 + i * 2.3))) * 3800 * push * amount * dt
        const out = 9 + age * 60
        f.splat(p.x + Math.cos(a) * out, p.y + Math.sin(a) * out, 6, Math.cos(a) * v, Math.sin(a) * v, 0)
      }
    }
    else if (p.preset === 'swirl') {
      const t = clamp(age / FEED.swirl)
      // Small outlines get more than one lap, spiralling outwards
      const speed = clamp(s.perimeter / FEED.swirl * 0.8, 150, 620)
      const ease = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08))
      for (let head = 0; head < 2; head++) {
        const steps = 4
        for (let i = 0; i < steps; i++) {
          const at = p.from + head * s.perimeter / 2 + (age - dt * i / steps) * speed
          edgeAt(s, at, point)
          const lift = 3 + 13 * t * t + 1.5 * Math.sin(age * 9 + head * 2)
          const k = ease * amount / steps
          const along = (90 + speed * 0.4) * k * dt * 18
          const out = 30 * k * dt * 18
          f.splat(point.x + point.nx * lift, point.y + point.ny * lift, 3.8,
            -point.ny * along + point.nx * out, point.nx * along + point.ny * out - 12 * t, 30 * k * dt)
        }
      }
    }
    else if (s.veil) {
      const g = growth(s.veil.p)
      if (s.veil.dir > 0) {
        stir.releases.push({
          box: [s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2],
          look: [p.grown, g, s.r, p.seed],
          holes: holes(s.veil).map((v, i) => i % 3 ? i % 3 === 1 ? v + s.y : v : v + s.x),
          soft: SOFT,
          amount: 0.8 * amount,
        })
      }
      p.grown = g
    }
  }

  /** Slow threads: two climb the sides from the lower corners and curl over the top, two leave the top edge */
  function wisp(s: Subject, dt: number, time: number) {
    const top = s.w - 2 * s.r
    const low = top + Math.PI * s.r + (s.h - 2 * s.r)
    for (let i = 0; i < 4; i++) {
      const at = i < 2
        ? top * (i ? 0.72 : 0.3) + wobble(time * 0.11, i * 4) * top * 0.16
        : i === 2 ? low - s.r : s.perimeter / 2 + top + s.r * 0.6
      edgeAt(s, at, point)
      const breath = 0.7 + 0.5 * wobble(time * 0.5, i * 3)
      const k = (0.35 + 0.65 * s.drift) * Math.min(1, s.drift * 5) * Math.max(0.15, breath)
      fluid!.splat(point.x + point.nx * 4, point.y + point.ny * 4, 2.6 + 2 * s.drift,
        wobble(time * 0.6, i) * 180 * dt, -520 * dt * (0.6 + 0.4 * s.drift), k * 7 * dt)
    }
  }

  /** Feeds the flow with what happened since the last step, and moves it on */
  function step(lively: Subject[], drifting: boolean, dt: number, time: number) {
    stir.source.fill(0)
    stir.releases.length = 0
    stir.boxInfo.fill(0)
    // A drop falls in front of the element, so it may spread over it
    const over = pours.some(p => p.preset === 'drop')
    lively.filter(s => !s.veil).slice(0, MAX_SOLIDS).forEach((s, i) => {
      stir.boxes.set([s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2], i * 4)
      stir.boxInfo.set([s.r, over ? 0 : 1], i * 2)
    })
    for (const p of pours) {
      if (p.age < FEED[p.preset]) pour(p, dt)
      p.age += dt
    }
    pours = pours.filter(p => p.age < LIFE[p.preset])
    for (const s of lively) if (s.drift > 0) wisp(s, dt, time)

    const gone = pours.some(p => p.preset === 'vanish')
    const busy = pours.length > 0
    stir.dt = dt
    stir.time = time
    stir.solves = pace.solves
    stir.rise = over ? -30 : gone ? 380 : busy ? 190 : 210
    stir.turbulence = gone ? 620 : over ? 260 : busy ? 260 : 150
    stir.scale = gone ? 0.011 : 0.022
    stir.curl = gone ? 3 : 4
    stir.fade = over ? 0.7 : gone ? 0.75 : busy ? 0.5 : 0.32
    // What is left once nothing feeds it thins out before the canvas is released
    const last = busy ? Math.min(...pours.map(p => p.age / LIFE[p.preset])) : 0
    stir.thin = (drifting && !busy ? 0.035 : 0.03) + 0.5 * smooth(0.45, 1, last) + (drifting || busy ? 0 : 0.6)
    fluid!.step(stir)
  }

  const engine: Engine = {
    dissolve: 1.2,
    ready: warm,

    tune() {
      const lighter = levelOf(INK_SUPPORT) === 'lighter'
      pace = lighter ? LIGHTER_PACE : FULL_PACE
      // The grids only change between bursts
      if (!fluid || !pours.length) grade = lighter ? LIGHTER : FULL
      return { grade, gap: pours.length ? pace.gap : pace.rest, veil: pace.rest }
    },

    mask(v) {
      const h = holes(v)
      const g = growth(v.p)
      let out = ''
      for (let i = 0; i < HOLES; i++) {
        const r = g * h[i * 3 + 2]!
        out += `${i ? ',' : ''}radial-gradient(circle at ${h[i * 3]!.toFixed(1)}px ${h[i * 3 + 1]!.toFixed(1)}px,transparent ${(r - SOFT).toFixed(1)}px,#000 ${r.toFixed(1)}px)`
      }
      return out
    },

    begin(s, b) {
      const loose = pours.filter(p => p.preset !== 'vanish')
      if (b.preset !== 'vanish' && loose.length > 5) pours.splice(pours.indexOf(loose[0]!), 1)
      pours.push({ ...b, s, age: 0, from: nearestEdge(s, b.x, b.y), grown: 0 })
      owner = s
      linger = Math.max(linger, LIFE[b.preset])
    },

    draw(f, subjects) {
      const lively = subjects.filter(s => !s.reduced)
      const drifting = lively.some(s => s.drift > 0)
      if (drifting) linger = Math.max(linger, 2.5)
      if (linger <= 0) {
        engine.clear()
        return false
      }
      linger -= f.dt
      unwatch ??= watchPace()
      if (fluid && (Math.abs(fluid.w - f.w) > 0.5 || Math.abs(fluid.h - f.h) > 0.5 || fluid.lost)) {
        fluid.free()
        fluid = undefined
      }
      if (fluid instanceof Fluid && fluid.grade !== grade) {
        const old = fluid
        fluid = Fluid.open(f.w, f.h, grade, old)
        old.free()
      }
      owed += f.dt
      if (!fluid || owed >= pace.step) {
        fluid ??= Fluid.open(f.w, f.h, grade) ?? new Puffs(f.w, f.h)
        step(lively, drifting, owed, f.time)
        owed = 0
      }

      const s = owner && subjects.includes(owner) ? owner : lively[0]
      if (s) {
        // Close to a clipping parent the fade stays clear of the elements themselves
        const gap = (side: number, room: (o: Subject) => number) => side ? clamp(Math.min(...lively.map(room)), 10, 34) : 34
        const [l, t, r, d] = f.view
        const fades = [gap(l, o => o.x - l), gap(t, o => o.y - t), gap(f.w - r, o => r - o.x - o.w), gap(f.h - d, o => d - o.y - o.h)]
        fluid.show(f, { fades, ...s.dark
          ? { deep: mix(s.ink, BLACK, 0.72), base: mix(s.ink, BLACK, 0.2), lit: mix(s.ink, WHITE, 0.7), body: 1.5, gloss: 1 }
          : { deep: mix(s.ink, BLACK, 0.25), base: mix(s.ink, WHITE, 0.16), lit: mix(s.ink, WHITE, 0.62), body: 1.9, gloss: 0.85 } }, owed)
      }
      return true
    },

    clear() {
      unwatch?.()
      unwatch = undefined
      fluid?.free()
      fluid = undefined
      pours = []
      owner = undefined
      linger = 0
      owed = 0
    },
  }

  return useInkHost(canvas, target, options, engine)
}
