import type { MaybeRefOrGetter, Ref } from 'vue'
import { clamp01, distance, edgeAt, GATHER, gatherAt, LENGTH, mix, noise, RELEASE, rgba, smooth, TAU, usePsychicField, type Engine, type Frame, type PsychicOptions, type Rgb, type Subject } from './field'

export type { PsychicBurst, PsychicOptions, PsychicOrigin, PsychicPreset } from './field'

/** Dust around one element, in its own space with z towards the viewer */
interface Dust {
  key: string
  n: number
  /** Place in the lattice: position on the shell, outward normal, distance from the outline, share of the way round */
  hx: Float32Array
  hy: Float32Array
  nx: Float32Array
  ny: Float32Array
  off: Float32Array
  turn: Float32Array
  /** Fixed random number per grain, 0–1 */
  luck: Float32Array
  x: Float32Array
  y: Float32Array
  z: Float32Array
  vx: Float32Array
  vy: Float32Array
  vz: Float32Array
  heat: Float32Array
  /** Light and size class this frame, and where the grain is drawn */
  tier: Uint8Array
  sx: Float32Array
  sy: Float32Array
  tx: Float32Array
  ty: Float32Array
  hidden: Uint8Array
}

const MAX_GRAINS = 5200
const SHELLS = 18
const REACH = 76
const TIERS = 9
/** Distance of the viewer, for the perspective of the disc */
const VIEW = 420

function scatter(s: Subject, old?: Dust): Dust {
  const { shape: g } = s
  const key = `${g.w.toFixed(1)}|${g.h.toFixed(1)}|${g.r}`
  const point = { x: 0, y: 0, nx: 0, ny: 0 }
  const shells: { off: number, w: number, h: number, r: number, perimeter: number }[] = []
  let total = 0
  // A few thin shells over the element itself, dark until a force crosses them
  const inner = Math.min(8, Math.floor(Math.min(g.w, g.h) / 2 / 9))
  for (let k = -inner; k < SHELLS; k++) {
    const off = k < 0 ? k * 9 + 3 : 4 + (REACH - 4) * (k / (SHELLS - 1)) ** 1.12
    const w = g.w + off * 2
    const h = g.h + off * 2
    // Shells round off with distance, as field lines do
    const r = Math.max(0, Math.min(h / 2, w / 2, g.r + off * 1.5))
    const perimeter = 2 * (w + h - 4 * r) + TAU * r
    shells.push({ off, w, h, r, perimeter })
    total += perimeter
  }
  const gap = Math.max(3.3, total / MAX_GRAINS)
  const counts = shells.map(o => Math.round(o.perimeter / (gap * (o.off < 0 ? 2.1 : 0.8 + o.off / REACH * 0.45))))
  const n = counts.reduce((a, b) => a + b, 0)
  const f = () => new Float32Array(n)
  const d: Dust = { key, n, hx: f(), hy: f(), nx: f(), ny: f(), off: f(), turn: f(), luck: f(), x: f(), y: f(), z: f(), vx: f(), vy: f(), vz: f(), heat: f(), tier: new Uint8Array(n), sx: f(), sy: f(), tx: f(), ty: f(), hidden: new Uint8Array(n) }
  let i = 0
  shells.forEach((o, k) => {
    for (let j = 0; j < counts[k]!; j++, i++) {
      const at = (j + k % 2 / 2) / counts[k]!
      edgeAt(o, at * o.perimeter, point)
      const jx = Math.random() - 0.5
      const jy = Math.random() - 0.5
      d.hx[i] = point.x + jx * 3.4
      d.hy[i] = point.y + jy * 3.4
      d.nx[i] = point.nx
      d.ny[i] = point.ny
      d.off[i] = o.off
      d.turn[i] = Math.atan2(point.y / o.h, point.x / o.w)
      d.luck[i] = Math.random()
      d.x[i] = d.hx[i]!
      d.y[i] = d.hy[i]!
      if (old && i < old.n) d.heat[i] = old.heat[i]!
    }
  })
  return d
}

function createDust(): Engine {
  const fields = new Map<Subject, Dust>()
  const haze: HTMLCanvasElement[] = []
  let dark = true

  /** Moves the grains one step; the bursts act on them only as forces and places to be */
  function move(s: Subject, d: Dust, dt: number, time: number) {
    const { shape: g, aura, lift } = s
    const flat = ((g.h / 2 + REACH) / (g.w / 2 + REACH)) ** 0.85
    let gather = 0
    let fx = 0
    let fy = 0
    let age = 0
    let slack = 0
    // Fronts that crossed the dust since the last frame
    const fronts: [number, number, number, number, number][] = []
    for (const b of s.bursts) {
      if (b.preset === 'focus' && b.age < RELEASE) {
        gather = gatherAt(b.age)
        fx = b.x
        fy = b.y
        age = b.age
      }
      const strong = b.preset === 'focus' ? 1.35 : 1
      const t = b.preset === 'pulse' ? b.age : b.preset === 'focus' ? b.age - RELEASE : -1
      if (t < 0) continue
      if (b.preset === 'focus' && !b.mark) {
        b.mark = 1
        blast(s, d, b.x, b.y, b.power)
      }
      if (b.preset === 'focus') slack = Math.max(slack, 1 - smooth(0.05, 0.5, t))
      else {
        const far = g.h / 2 + REACH + Math.hypot(b.x * flat, b.y) + 10
        const reach = (x: number) => far * (1 - (1 - clamp01(x / 0.72)) ** 1.9)
        fronts.push([b.x, b.y, reach(t - dt), reach(t), b.power * strong * (1 - 0.5 * clamp01(t / 0.72))])
      }
    }
    const spin = time * 1.5
    const wide = 40 + 40 * aura
    const close = 0.4 + 0.26 * aura
    const hold = smooth(0, 0.2, aura)
    const glow = smooth(0, 0.15, aura) * (0.45 + 0.6 * aura)
    const cool = Math.exp(-dt * 1.9)
    const lean = 0.3 + Math.sin(time * 0.9) * 0.05
    const cl = Math.cos(lean)
    const sl = Math.sin(lean)
    const roll = -0.16 + Math.sin(time * 0.7) * 0.05
    const cr = Math.cos(roll)
    const sr = Math.sin(roll)
    for (let i = 0; i < d.n; i++) {
      const hx = d.hx[i]!
      const hy = d.hy[i]!
      const off = d.off[i]!
      const luck = d.luck[i]!
      let light = 0
      let tx = hx
      let ty = hy
      let tz = 0

      // An aura draws the shells in close and keeps a wave running out through them, stronger in drifting patches
      if (aura > 0 && off > 0) {
        const patch = noise(hx * 0.014 + 7, hy * 0.014 + time * 0.42) * 0.5 + 0.5
        const drift = noise(hx * 0.011, hy * 0.011 - time * 0.2) * 3.4
        const swell = Math.sin(off * 0.26 - time * 3.1 + drift)
        const top = clamp01(0.5 - hy / (g.h + 60))
        // Pushing grains along with the wave crowds them into its crests
        const push = Math.cos(off * 0.26 - time * 3.1 + drift) * 4.6 * aura ** 0.6 + patch * patch * (5 + 24 * top) * aura * (0.4 + off / REACH) - off * (1 - close) * hold
        tx += d.nx[i]! * push - d.ny[i]! * noise(hx * 0.02, time * 0.5 + off * 0.1) * 5 * aura
        ty += d.ny[i]! * push - patch * top * 7 * aura
        const near = Math.exp(-((off / wide) ** 2))
        light = glow * near * (0.26 + 0.7 * Math.max(0, swell) ** 2 + 0.75 * patch ** 2.4) * (0.35 + 0.95 * luck * luck)
      }

      // Floating: the shells tip over into a disc that turns round the element
      if (lift > 0 && off > 0) {
        const w = d.turn[i]! + spin * (1.5 - off / REACH * 0.8) + lift * 0.8
        const r = g.w / 2 + 7 + off * 0.86
        const px = Math.cos(w) * r
        const pz = Math.sin(w) * r
        const thin = (luck - 0.5) * 5 + Math.sin(w * 3 - time * 4) * 2.2
        const ey = thin * cl + pz * sl
        const ex = px * cr - ey * sr
        const l = smooth(0, 1, lift)
        tx += (ex - tx) * l
        ty += (px * sr + ey * cr - ty) * l
        tz = (pz * cl - thin * sl) * l
        // Ringlets with dark gaps between them
        const band = 0.5 + 0.5 * Math.cos(off * 0.42 + 1)
        const stream = 0.5 + 0.5 * Math.cos(w * 2 + off * 0.08 - spin * 0.6)
        light = Math.max(light * (1 - l), l * (0.12 + 0.5 * band + 0.55 * stream ** 3) * (0.4 + 0.9 * luck * luck) * (1 - 0.45 * off / REACH))
      }

      let stiff = 95
      let drag = 10.5
      if (gather > 0) {
        // Near grains go first; all of them wind round the press before they pack into it
        const dx = hx - fx
        const dy = hy - fy
        const dist = Math.hypot(dx, dy)
        const c = smooth(0, 1, clamp01(age / GATHER * 1.55 - dist / 260 - luck * 0.12))
        const pack = (2 + 14 * Math.sqrt(luck)) * (1 - 0.5 * smooth(GATHER, RELEASE, age))
        const r = dist * (1 - c) ** 1.5 + pack * c
        const w = Math.atan2(dy, dx) + c * c * 3.4 + smooth(0.4, 1, c) * age * (5 + 6 * (1 - luck))
        const lat = (i * 0.618 % 1 - 0.5) * Math.PI * c
        tx = fx + Math.cos(w) * r * Math.cos(lat)
        ty = fy + Math.sin(w) * r * (1 - 0.25 * c)
        tz = Math.sin(lat) * r
        stiff = 95 + 420 * c
        drag = 10.5 + 22 * c
        light = Math.max(light * (1 - c), smooth(0, 0.1, age) * (0.42 + 0.2 * Math.sin(Math.PI * Math.min(1, c * 1.1))) * (0.35 + 0.95 * luck))
      }
      else if (slack > 0) {
        stiff *= 1 - 0.93 * slack
        drag *= 1 - 0.62 * slack
      }

      for (const [ox, oy, from, to, force] of fronts) {
        const dx = d.x[i]! - ox
        const dy = d.y[i]! - oy
        const at = Math.hypot(dx * flat, dy)
        if (at < from || at >= to) continue
        const len = Math.hypot(dx, dy) || 1
        // The push comes in beats round the outline, so the dust gathers in lobes
        const beat = 0.86 + 0.2 * Math.cos(d.turn[i]! * 14 + off * 0.12)
        const kick = 235 * force * beat * (0.8 + luck * 0.4)
        d.vx[i] = d.vx[i]! + dx / len * kick
        d.vy[i] = d.vy[i]! + dy / len * kick
        d.vz[i] = d.vz[i]! + (luck - 0.4) * kick * 0.8
        d.heat[i] = Math.max(d.heat[i]!, force * beat * (0.4 + 0.62 * luck * luck))
      }

      const h = dt > 0.02 ? dt / 2 : dt
      for (let step = dt; step > 0.0001; step -= h) {
        d.vx[i] = d.vx[i]! + ((tx - d.x[i]!) * stiff - d.vx[i]! * drag) * h
        d.vy[i] = d.vy[i]! + ((ty - d.y[i]!) * stiff - d.vy[i]! * drag) * h
        d.vz[i] = d.vz[i]! + ((tz - d.z[i]!) * stiff - d.vz[i]! * drag) * h
        d.x[i] = d.x[i]! + d.vx[i]! * h
        d.y[i] = d.y[i]! + d.vy[i]! * h
        d.z[i] = d.z[i]! + d.vz[i]! * h
      }
      d.heat[i] = d.heat[i]! * cool
      place(s, d, i, light)
    }
  }

  /** Perspective, what the element hides, and the class of light the grain is drawn in */
  function place(s: Subject, d: Dust, i: number, light: number) {
    const { shape: g, pose } = s
    const z = d.z[i]!
    const near = VIEW / (VIEW - Math.max(-300, Math.min(260, z)))
    const x = d.x[i]! * near
    const y = d.y[i]! * near
    const inside = Math.abs(x) < g.w / 2 && Math.abs(y) < g.h / 2
    d.hidden[i] = inside && z < -2 ? 1 : 0
    let b = light + d.heat[i]!
    // Grains far out in front or behind go soft
    b *= 0.5 + 0.5 * clamp01(0.62 + z / 240) + (z ? 0 : 0.19)
    if (inside && !z) b *= 0.6
    b *= 1 - smooth(REACH - 20, REACH + 4, distance(g, x, y))
    d.tier[i] = Math.min(TIERS, Math.round(clamp01(b) ** 0.85 * TIERS))
    const k = near * 0.017
    d.sx[i] = s.x + pose.x + x
    d.sy[i] = s.y + pose.y + y
    const vx = d.vx[i]! * k
    const vy = d.vy[i]! * k
    const len = Math.hypot(vx, vy)
    const cap = len > 8 ? 8 / len : 1
    d.tx[i] = d.sx[i]! - vx * cap
    d.ty[i] = d.sy[i]! - vy * cap - 0.01
  }

  /** Lets go of the packed dust: it shoots out in a shell, some of it towards the viewer */
  function blast(s: Subject, d: Dust, ox: number, oy: number, power: number) {
    for (let i = 0; i < d.n; i++) {
      const w = d.turn[i]! + (d.luck[i]! - 0.5) * 0.16
      const shell = d.off[i]! / REACH
      const v = (170 + 560 * shell + 90 * d.luck[i]!) * power
      const far = (s.shape.w / s.shape.h) ** 0.3
      d.x[i] = ox + (d.x[i]! - ox) * 0.6
      d.y[i] = oy + (d.y[i]! - oy) * 0.6
      d.vx[i] = Math.cos(w) * v * far
      d.vy[i] = Math.sin(w) * v
      d.vz[i] = (d.luck[i]! - 0.45) * v * 0.7
      d.heat[i] = 0.27 + 0.6 * d.luck[i]! ** 3
    }
  }

  const ramp = (s: Subject, t: number): Rgb => {
    const { deep, base, warm, core } = s.ink
    if (dark) return t < 0.4 ? mix(deep, base, t / 0.4) : t < 0.75 ? mix(base, warm, (t - 0.4) / 0.35) : mix(warm, core, (t - 0.75) / 0.25)
    return t < 0.5 ? mix(warm, base, t * 2) : mix(base, core, t * 2 - 1)
  }

  function paint(ctx: CanvasRenderingContext2D, s: Subject, d: Dust) {
    ctx.lineCap = 'round'
    for (let k = 1; k <= TIERS; k++) {
      const t = k / TIERS
      let any = false
      ctx.beginPath()
      for (let i = 0; i < d.n; i++) {
        if (d.tier[i] !== k || d.hidden[i]) continue
        ctx.moveTo(d.tx[i]!, d.ty[i]!)
        ctx.lineTo(d.sx[i]!, d.sy[i]!)
        any = true
      }
      if (!any) continue
      ctx.lineWidth = 0.6 + 0.95 * t
      ctx.strokeStyle = rgba(ramp(s, t), 0.12 + 0.88 * t)
      ctx.stroke()
    }
  }

  function hem(ctx: CanvasRenderingContext2D, s: Subject) {
    const { shape: g, pose, ink } = s
    let level = Math.max(s.aura * 0.75, s.lift * 0.8)
    for (const b of s.bursts) {
      const t = b.preset === 'pulse' ? b.age : b.preset === 'focus' ? b.age - RELEASE : -1
      if (t > 0) level = Math.max(level, smooth(0, 0.12, t) * (1 - clamp01(t / LENGTH.pulse)) ** 2 * b.power)
    }
    if (level < 0.02) return
    ctx.save()
    ctx.translate(s.x + pose.x, s.y + pose.y)
    ctx.rotate(pose.turn * Math.PI / 180)
    ctx.scale(pose.scale, pose.scale)
    for (const [w, a, c] of dark ? [[14, 0.05, ink.base], [6, 0.1, ink.base], [1.1, 0.62, ink.warm]] as const : [[10, 0.05, ink.base], [1.1, 0.6, ink.base]] as const) {
      ctx.lineWidth = w
      ctx.strokeStyle = rgba(c, a * level)
      ctx.beginPath()
      ctx.roundRect(-g.w / 2, -g.h / 2, g.w, g.h, g.r)
      ctx.stroke()
    }
    ctx.restore()
  }

  /** The packed point is bright enough to glare */
  function glare(ctx: CanvasRenderingContext2D, s: Subject) {
    for (const b of s.bursts) {
      if (b.preset !== 'focus') continue
      const t = b.age - RELEASE
      const level = t < 0 ? gatherAt(b.age) ** 3 : (1 - clamp01(t / 0.26)) ** 2
      if (level < 0.01) continue
      const r = t < 0 ? 34 - 12 * smooth(GATHER, RELEASE, b.age) : 40 + 160 * t
      const x = s.x + s.pose.x + b.x
      const y = s.y + s.pose.y + b.y
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      const k = level * (dark ? 1 : 0.42)
      g.addColorStop(0, rgba(s.ink.core, k * 0.95))
      g.addColorStop(0.14, rgba(s.ink.warm, k * 0.5))
      g.addColorStop(0.42, rgba(s.ink.base, k * 0.18))
      g.addColorStop(1, rgba(s.ink.base, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, r, 0, TAU)
      ctx.fill()
    }
  }

  /** Halves the frame step by step, so even single grains spread into an even haze, and lays it back over itself */
  function shine(f: Frame) {
    const { ctx } = f
    let from: HTMLCanvasElement = ctx.canvas
    for (let i = 0; i < 4; i++) {
      const to = haze[i] ??= document.createElement('canvas')
      const w = Math.max(1, from.width >> 1)
      const h = Math.max(1, from.height >> 1)
      if (to.width !== w || to.height !== h) {
        to.width = w
        to.height = h
      }
      const soft = to.getContext('2d')
      if (!soft) return
      soft.globalCompositeOperation = 'copy'
      soft.drawImage(from, 0, 0, w, h)
      from = to
    }
    ctx.globalCompositeOperation = dark ? 'lighter' : 'destination-over'
    ctx.imageSmoothingQuality = 'high'
    ctx.globalAlpha = dark ? 0.9 : 0.5
    ctx.drawImage(haze[2]!, 0, 0, f.w, f.h)
    ctx.globalAlpha = dark ? 0.8 : 0.5
    ctx.drawImage(haze[3]!, 0, 0, f.w, f.h)
    ctx.globalAlpha = 1
  }

  return {
    draw(f, subjects) {
      for (const s of fields.keys()) if (!subjects.includes(s)) fields.delete(s)
      if (!subjects.length) return false
      dark = subjects[0]!.ink.dark
      f.ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
      for (const s of subjects) {
        let d = fields.get(s)
        const key = `${s.shape.w.toFixed(1)}|${s.shape.h.toFixed(1)}|${s.shape.r}`
        if (!d || d.key !== key) fields.set(s, d = scatter(s, d))
        move(s, d, f.dt, f.time)
        hem(f.ctx, s)
        paint(f.ctx, s, d)
        glare(f.ctx, s)
      }
      shine(f)
      return false
    },
    clear() {
      fields.clear()
      haze.length = 0
    },
  }
}

/** The force made visible by dust: an ordered field of grains on springs, pushed about in three dimensions */
export function usePsychicForceOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<PsychicOptions> = {},
) {
  return usePsychicField(canvas, target, options, createDust())
}
