import { onMounted, type MaybeRefOrGetter, type Ref } from 'vue'
import { clamp01, edgeAt, JOLT, light, outline, rand, shakeAt, useOverlay, type EdgePoint, type Geometry, type Held, type Ink, type Scene, type Shot, type SparksOptions, type SparksPreset } from './overlay'
import { acquirePlasma, drawPlasma, MAX_WAVES, releasePlasma, warmPlasma, type PlasmaField } from './plasma'

/** One discharge: it spreads from its origin over the outline, flares up and cools */
interface Wave {
  preset: SparksPreset
  /** Origin as arc length from the top centre */
  s: number
  /** Speed of the front in px/s; 0 is everywhere at once */
  speed: number
  /** How far along the outline it is felt, in px */
  width: number
  swing: number
  reach: number
  energy: number
  /** Moments at which it flares up again */
  flares: number[]
  /** Time constant of the glow, in seconds */
  cool: number
  age: number
  life: number
}

/** Everything alive on one outline in one colour, drawn in a single pass */
interface Body extends PlasmaField {
  el: HTMLElement | undefined
  live: Wave[]
  held: boolean
}

interface Ion {
  x: number
  y: number
  /** Follows the ion with a delay, which gives it a tail */
  tx: number
  ty: number
  vx: number
  vy: number
  /** Turns the path into a curl, radians per second */
  spin: number
  age: number
  life: number
  size: number
  ink: Ink
}

const MAX_IONS = 90
const MAX_BODIES = 6

function createScene(): Scene {
  let bodies: Body[] = []
  let ions: Ion[] = []
  let acquired = false
  let carry = 0
  let clock = 0
  const p: EdgePoint = { x: 0, y: 0, nx: 0, ny: 0 }

  function bodyFor(g: Geometry, ink: Ink, el: HTMLElement | undefined): Body {
    let body = el && bodies.find(b => b.el === el && b.ink.css === ink.css)
    if (body) {
      body.g = g
      body.ink = ink
      return body
    }
    body = {
      el, g, ink, dx: 0, time: 0, seed: rand(0, 50), count: 0, line: 0, live: [], held: false,
      waves: new Float32Array(MAX_WAVES * 4),
      forms: new Float32Array(MAX_WAVES * 4),
    }
    if (bodies.length >= MAX_BODIES) bodies.shift()
    bodies.push(body)
    return body
  }

  function ion(ink: Ink, x: number, y: number, angle: number, speed: number, life: number, size: number, delay = 0) {
    if (ions.length >= MAX_IONS) return
    ions.push({ x, y, tx: x, ty: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, spin: rand(-7, 7), age: -delay, life, size, ink })
  }

  function shed(g: Geometry, ink: Ink, s: number, speed: number, life: number, delay = 0) {
    edgeAt(g, s, p)
    ion(ink, p.x, p.y, Math.atan2(p.ny, p.nx) + rand(-0.8, 0.8), speed * rand(0.35, 1), life * rand(0.6, 1.3), rand(0.7, 1.5), delay)
  }

  function spawn({ preset, el, g, ink, intensity, x, y, s }: Shot) {
    if (!acquired) {
      acquired = true
      acquirePlasma()
    }
    const per = g.perimeter
    const amount = 0.55 + 0.45 * intensity
    if (preset === 'tick') {
      // A tiny plasma globe around the point itself
      const dot = bodyFor({ ...g, ox: x - 1.5, oy: y - 1.5, w: 3, h: 3, radius: 1.5, perimeter: Math.PI * 3 }, ink, undefined)
      dot.live.push({ preset, s: 0, speed: 0, width: 1, swing: 2.5, reach: 25 * amount, energy: 0.95, flares: [0], cool: 0.075, age: 0, life: 0.34 })
      for (let i = 0; i < Math.round(6 * intensity); i++) ion(ink, x, y, -Math.PI / 2 + rand(-1.4, 1.4), rand(60, 210), rand(0.25, 0.5), rand(0.6, 1.2))
      return
    }
    const body = bodyFor(g, ink, el)
    const start = s ?? rand(0, per)
    const half = per / 2
    const wave: Wave = { preset, s: ((start - g.w / 2 + g.radius + half + per) % per) - half, speed: 0, width: 1, swing: 8, reach: 14, energy: 1, flares: [0], cool: 0.16, age: 0, life: 0.8 }
    let count = 0
    let near = per / 2
    if (preset === 'burst') {
      Object.assign(wave, { speed: 1500, width: Math.max(46, Math.min(150, per * 0.22)) * amount, swing: 13, reach: 54 * amount, energy: 1.15 * amount, flares: [0, rand(0.1, 0.14), rand(0.22, 0.28)], cool: 0.13, life: 0.95 })
      // Without an origin the whole outline lights up
      if (s === undefined) wave.speed = 0
      else near = Math.min(per * 0.16, 70)
      count = 20
    }
    else if (preset === 'trace') {
      Object.assign(wave, { speed: 2600, width: 4000, swing: 9, reach: 24 * amount, energy: 1.1 * amount, flares: [0, rand(0.13, 0.18)], cool: 0.17, life: 0.95 })
      count = 14
    }
    else if (preset === 'zap') {
      Object.assign(wave, { speed: 900, width: 26, swing: 7, reach: 15, energy: 0.95, flares: [0, 0.07], cool: 0.07, life: 0.36 })
      count = 3
      near = 12
    }
    else if (preset === 'jolt') {
      Object.assign(wave, { swing: 10, reach: 14, energy: 1 * amount, flares: [0, 0.09, 0.17, 0.27], cool: 0.055, life: 0.6 })
      count = 10
    }
    else {
      Object.assign(wave, { swing: 3.5, reach: 3, energy: 0.6, flares: [0, 0.11], cool: 0.09, life: 0.5 })
      count = 12
    }
    if (body.live.length >= MAX_WAVES - 1) body.live.shift()
    body.live.push(wave)
    const speed = preset === 'fizzle' ? 60 : preset === 'burst' ? 330 : 200
    for (let i = 0; i < Math.round(count * intensity); i++) shed(g, ink, start + rand(-near, near), speed, 0.65, rand(0, 0.12))
  }

  function setWave(b: Body, s: number, front: number, energy: number, swing: number, reach: number, width: number, heat: number) {
    if (b.count >= MAX_WAVES) return
    const i = b.count++ * 4
    b.waves[i] = s
    b.waves[i + 2] = front
    b.waves[i + 3] = energy
    b.forms[i] = swing
    b.forms[i + 1] = reach
    b.forms[i + 2] = width
    b.forms[i + 3] = heat
  }

  /** Works out the waves of one body for this frame */
  function advance(b: Body, dt: number) {
    b.count = 0
    b.line = 0
    b.held = false
    b.dx = 0
    // Fast while it flares, slower as it cools
    let pace = 0.35
    for (const w of b.live) {
      w.age += dt
      let level = 0
      for (const at of w.flares) if (w.age >= at) level = Math.max(level, Math.exp(-(w.age - at) / w.cool) * (at ? 0.72 : 1))
      const end = clamp01((w.life - w.age) / (w.life * 0.45))
      const glow = Math.max(level, 0.3 * Math.exp(-w.age / (w.cool * 2.6))) * end
      const attack = clamp01(w.age / 0.02)
      const flicker = w.preset === 'jolt' ? (Math.random() < 0.3 ? 0.35 : 1) : 0.88 + 0.12 * Math.sin(clock * 90 + w.s)
      if (w.preset === 'jolt') b.dx = shakeAt(w.age, 6) * (w.age < JOLT ? 1 : 0)
      pace = Math.max(pace, 0.35 + level * 1.1)
      setWave(b, w.s, w.speed ? 16 + w.speed * w.age : -1, w.energy * glow * attack * flicker, w.swing * (0.25 + 0.75 * level), w.reach * (0.3 + 0.7 * Math.sqrt(level)), w.width, clamp01(level * 1.25))
    }
    b.time += dt * pace
    b.live = b.live.filter(w => w.age < w.life)
  }

  function drawIon(ctx: CanvasRenderingContext2D, i: Ion, dt: number) {
    i.age += dt
    if (i.age < 0 || i.age > i.life) return
    // Thrown out fast, braked hard by the air, then drifting up on the warmth
    const drag = Math.exp(-5.5 * dt)
    const turn = i.spin * dt
    const vx = i.vx * drag
    i.vx = vx - i.vy * turn
    i.vy = i.vy * drag + vx * turn - 26 * dt
    i.x += i.vx * dt
    i.y += i.vy * dt
    const follow = 1 - Math.exp(-dt / 0.05)
    i.tx += (i.x - i.tx) * follow
    i.ty += (i.y - i.ty) * follow
    const u = i.age / i.life
    const a = Math.min(1, (1 - u) * 1.8) * (0.75 + 0.25 * Math.sin(i.age * 60 + i.spin))
    const { ink } = i
    ctx.beginPath()
    ctx.moveTo(i.tx, i.ty)
    ctx.lineTo(i.x, i.y)
    ctx.globalAlpha = a * 0.4 * Math.min(1, Math.hypot(i.vx, i.vy) / 130)
    ctx.strokeStyle = u < 0.4 ? ink.hot : ink.color
    ctx.lineWidth = i.size * 0.55
    ctx.stroke()
    light(ctx, ink, i.x, i.y, i.size * (4 - 1.5 * u), a * 0.8)
    ctx.globalAlpha = a
    ctx.fillStyle = ink.core
    ctx.beginPath()
    ctx.arc(i.x, i.y, i.size * 0.45 * (1 - u * 0.5), 0, Math.PI * 2)
    ctx.fill()
  }

  /** Without WebGL 2 there is only a glow of the outline */
  function drawPlain(ctx: CanvasRenderingContext2D, b: Body) {
    let energy = b.line
    for (let i = 0; i < b.count; i++) energy = Math.max(energy, b.waves[i * 4 + 3]!)
    outline(ctx, b.g, b.dx)
    ctx.strokeStyle = b.ink.color
    ctx.globalAlpha = clamp01(energy) * 0.3
    ctx.lineWidth = 7
    ctx.stroke()
    ctx.strokeStyle = b.ink.core
    ctx.globalAlpha = clamp01(energy)
    ctx.lineWidth = 1.3
    ctx.stroke()
  }

  function frame(ctx: CanvasRenderingContext2D, dt: number, charge: Held | undefined, line: Held | undefined) {
    clock += dt
    if (!acquired) {
      acquired = true
      acquirePlasma()
    }
    for (const b of bodies) advance(b, dt)
    if (charge) {
      const { level: l, g, ink } = charge
      const b = bodyFor(g, ink, charge.el)
      b.held = true
      b.time += dt * (0.25 + 1.1 * l)
      const surge = 0.9 + 0.1 * Math.sin(clock * 37) * Math.sin(clock * 23) + (Math.random() < 0.1 * l ? 0.25 : 0)
      setWave(b, 0, -1, (0.3 + 0.75 * l) * surge, 1.5 + 9.5 * l, 2 + 40 * l * l, 1, 0.25 + 0.75 * l)
      carry += dt * 60 * l * l
      while (carry >= 1) {
        carry--
        shed(g, ink, rand(0, g.perimeter), 100 + 230 * l, 0.4 + 0.3 * l)
      }
    }
    if (line) {
      const b = bodyFor(line.g, line.ink, line.el)
      b.held = true
      b.line = line.level
      if (!line.reduced) b.time += dt * 0.5
    }
    bodies = bodies.filter(b => b.held || b.live.length)
    for (const b of bodies) {
      ctx.globalCompositeOperation = b.ink.dark ? 'lighter' : 'source-over'
      if (!drawPlasma(ctx, b)) drawPlain(ctx, b)
    }
    for (const i of ions) drawIon(ctx, i, dt)
    ions = ions.filter(i => i.age < i.life)
    return bodies.length + ions.length > 0
  }

  function clear() {
    bodies = []
    ions = []
    carry = 0
    if (acquired) releasePlasma()
    acquired = false
  }

  return { spawn, frame, clear }
}

/**
 * Plasma around `target` on a canvas that overlays it with some room to spare.
 * `trigger` fires a preset, `setCharge` holds a continuous charge and `setProgress` draws a calm outline.
 */
export function useElectricSparksOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SparksOptions> = {},
) {
  onMounted(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if ('requestIdleCallback' in window) window.requestIdleCallback(warmPlasma)
    else setTimeout(warmPlasma, 300)
  })
  return useOverlay(canvas, target, options, createScene())
}
