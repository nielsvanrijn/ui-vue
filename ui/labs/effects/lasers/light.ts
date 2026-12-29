import type { Tones } from './colour'
import type { Contact, Glass, Path, Ray } from './optics'

const TAU = Math.PI * 2
/** Seconds a pulse is long */
const PULSE = 0.062
const HALO = 22
/** The halo thins out over this length behind the front of a beam */
const SOFT = 30
const SLICES = 6
const clamp = (x: number) => Math.min(1, Math.max(x, 0))

/** Halo strength by distance from the middle of the beam, in px */
const PROFILE = {
  dark: [[0, 0.96], [1, 0.72], [1.7, 0.38], [3, 0.16], [6, 0.068], [11, 0.036], [HALO, 0]],
  light: [[0, 1], [1.8, 1], [2.5, 0.5], [3.6, 0.24], [6, 0.12], [11, 0.05], [HALO, 0]],
} as const
const FLASH = [[0, 1], [0.07, 0.84], [0.18, 0.46], [0.36, 0.18], [0.62, 0.053], [1, 0]] as const

interface Speck { x: number, y: number, size: number, phase: number, bright: number }

/** The same numbers for the same seed, so the dust stays put when the path is drawn up again */
function random(seed: number) {
  let s = seed | 0
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

export interface Exposure {
  /** Seconds since the light was fired */
  time: number
  /** Clock for the glitter */
  clock: number
  level: number
  /** Pulses instead of a beam */
  pulsed: boolean
  /** The whole path as a still picture */
  still: boolean
}

/** Prepares the gradients and dust of one shot, `sparse` for a slow device; the result draws it at a moment in time */
export function develop(ctx: CanvasRenderingContext2D, g: Glass, path: Path, { dark, halo, core, speck }: Tones, seed: number, sparse = false) {
  const next = random(seed)
  const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  for (const [stop, alpha] of FLASH) flash.addColorStop(stop, halo(alpha))
  const profile = ctx.createLinearGradient(0, -HALO, 0, HALO)
  for (const [y, alpha] of PROFILE[dark ? 'dark' : 'light']) {
    profile.addColorStop(0.5 - y / HALO / 2, halo(alpha))
    profile.addColorStop(0.5 + y / HALO / 2, halo(alpha))
  }
  const bolt = ctx.createLinearGradient(0, 0, 1, 0)
  for (const [stop, alpha] of [[0, 0], [0.42, 0.85], [0.75, 1], [1, 1]] as const) bolt.addColorStop(stop, halo(alpha))
  const boltCore = ctx.createLinearGradient(0, 0, 1, 0)
  for (const [stop, alpha] of [[0, 0], [0.35, 0], [0.75, 1], [1, 1]] as const) boltCore.addColorStop(stop, core(alpha))
  const spot = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  for (const [stop, alpha] of [[0, 1], [0.35, 0.95], [0.6, 0.45], [1, 0]] as const) spot.addColorStop(stop, core(alpha))
  const outline = new Path2D()
  outline.roundRect(g.x - g.w / 2, g.y - g.h / 2, g.w, g.h, g.r)
  // Small elements get smaller flashes, so they aren't swallowed whole
  const scale = Math.min(1, 0.62 + Math.min(g.w, g.h) / 260)

  const speckAt = (x: number, y: number, bright: number): Speck => ({ x, y, bright, size: (0.22 + 0.52 * bright) * (sparse ? 1.35 : 1), phase: next() * TAU })
  const dust = path.rays.filter(ray => !ray.ghost && ray.power > 0.2).map((ray) => {
    const count = Math.min(ray.inside ? 210 : 45, Math.floor(ray.length * (ray.inside ? 1.24 : 0.13))) * (sparse ? 0.5 : 1)
    const room = ray.inside ? Math.min(25, g.h * 0.3) : 24
    return {
      ray,
      specks: Array.from({ length: count }, () => speckAt(next() * ray.length, (next() - 0.5) * (ray.inside ? 3 + room * next() ** 3 : room), next() ** 3)),
    }
  })
  const strike = path.contacts.find(c => c.strike)
  const sparks = strike
    ? Array.from({ length: sparse ? 45 : 90 }, () => {
        const a = next() * TAU
        const far = 2 + 30 * scale * next() ** 1.7
        return speckAt(strike.x + Math.cos(a) * far, strike.y + Math.sin(a) * far, next() ** 2)
      })
    : []

  function glow(x: number, y: number, rx: number, ry: number, alpha: number) {
    if (alpha < 0.004) return
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(rx, ry)
    ctx.globalAlpha = clamp(alpha)
    ctx.fillStyle = flash
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }

  function dot(s: Speck, light: number) {
    ctx.globalAlpha = clamp(light)
    ctx.fillStyle = s.bright > 0.42 ? speck : halo(1)
    ctx.fillRect(s.x - s.size, s.y - s.size, s.size * 2, s.size * 2)
    if (s.bright > 0.88) glow(s.x, s.y, 3, 3, light * 0.68)
  }

  function along(ray: Ray) {
    ctx.transform(ray.dir.x, ray.dir.y, -ray.dir.y, ray.dir.x, ray.from.x, ray.from.y)
  }

  function beam(ray: Ray, { time, level }: Exposure) {
    const progress = (time - ray.start) / ray.duration
    if (progress <= 0 || !ray.length) return
    const front = Math.min(1, progress) * ray.length
    const energy = level * ray.power
    ctx.save()
    along(ray)
    ctx.scale(1, ray.ghost ? 0.68 : 1)
    ctx.fillStyle = profile
    ctx.globalAlpha = clamp(energy * (ray.inside ? dark ? 0.74 : 0.92 : 1))
    const soft = progress < 1 ? Math.min(SOFT, front) : 0
    ctx.fillRect(0, -HALO, front - soft, HALO * 2)
    if (soft) {
      ctx.fillRect(front - soft, -2, soft, 4)
      const bright = ctx.globalAlpha
      const slice = soft / SLICES
      for (let i = 0; i < SLICES; i++) {
        ctx.globalAlpha = bright * (1 - (i + 0.5) / SLICES)
        ctx.fillRect(front - soft + i * slice, -HALO, slice, HALO - 2)
        ctx.fillRect(front - soft + i * slice, 2, slice, HALO - 2)
      }
    }
    if (dark || !ray.ghost) {
      const half = dark ? 0.78 : 0.5
      ctx.fillStyle = core(1)
      ctx.globalAlpha = clamp(energy * (!dark ? 0.85 : ray.inside ? 0.39 : 1))
      ctx.fillRect(0, -half, front, half * 2)
    }
    if (progress < 1 && !ray.ghost) glow(front, 0, 13, 9, energy * 0.85)
    ctx.restore()
  }

  function pulse(ray: Ray, { time, level }: Exposure) {
    const speed = ray.length / ray.duration
    const head = (time - ray.start) * speed
    const extent = PULSE * speed
    const front = Math.min(head, ray.length)
    const tail = Math.max(0, head - extent)
    if (front <= tail || !ray.length) return
    const energy = level * ray.power
    ctx.save()
    along(ray)
    const length = front - tail
    glow(tail + length * 0.58, 0, length * 0.6, 14, energy * 0.6)
    if (head <= ray.length) glow(front, 0, 18, 9, energy)
    ctx.save()
    ctx.translate(head - extent, 0)
    ctx.scale(extent, 1)
    const from = (tail - head + extent) / extent
    const width = length / extent
    ctx.fillStyle = bolt
    ctx.globalAlpha = clamp(energy)
    const half = ray.ghost ? 0.8 : dark ? 1.45 : 1.9
    ctx.fillRect(from, -half, width, half * 2)
    if (!ray.ghost) {
      ctx.fillStyle = boltCore
      ctx.fillRect(from, -0.7, width, 1.4)
    }
    ctx.restore()
    ctx.restore()
  }

  function contact(c: Contact, { time, level, pulsed, still }: Exposure) {
    const age = time - c.time
    if (age < 0) return
    const peak = still ? 0 : Math.exp(-age * 13)
    const decay = pulsed ? Math.exp(-age * (c.strike ? 4.2 : 6)) : 1
    const power = level * decay * c.power * (pulsed ? 1.5 : 1)
    const radius = (44 + 21 * peak) * scale * (c.strike ? 1.35 : 1)
    glow(c.x, c.y, radius, radius, power * (0.54 + 0.5 * peak) * (dark ? 1 : 0.7))
    ctx.save()
    ctx.transform(c.normal.x, c.normal.y, -c.normal.y, c.normal.x, c.x, c.y)
    if (!c.strike) glow(0, 0, 4, (33 + peak * 16) * scale, power * 1.15)
    glow(0, 0, 14, 14, power * 1.3)
    ctx.fillStyle = spot
    ctx.globalAlpha = clamp(power * 1.4)
    const size = 0.45 + 0.55 * decay
    if (c.strike) ctx.scale((4.4 + peak * 4) * size, (4.4 + peak * 4) * size)
    else ctx.scale((2.6 + peak * 1.6) * size, (6.4 + peak * 1.6) * size)
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }

  return (e: Exposure) => {
    const { time, clock, level, pulsed, still } = e
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    ctx.lineWidth = 1.25
    ctx.strokeStyle = halo(1)
    ctx.globalAlpha = clamp(level * 0.1 * clamp((time - path.contacts[0]!.time) * 22) * (pulsed ? Math.exp(-time * 3) : 1))
    ctx.stroke(outline)
    for (const ray of path.rays) {
      if (pulsed) pulse(ray, e)
      else beam(ray, e)
    }
    if (!still) {
      const twinkle = (s: Speck) => 0.18 + s.bright * (0.6 + 0.4 * Math.cos(clock * 17 + s.phase))
      for (const { ray, specks } of dust) {
        if (time < ray.start) continue
        ctx.save()
        if (ray.inside) ctx.clip(outline)
        along(ray)
        for (const s of specks) {
          const age = time - ray.start - s.x / ray.length * ray.duration
          if (age > 0) dot(s, twinkle(s) * level * (pulsed ? Math.exp(-age * 9) * ray.power : 1) * (ray.inside ? 1 : 0.43))
        }
        ctx.restore()
      }
      const age = strike ? time - strike.time : -1
      if (age > 0) {
        ctx.save()
        ctx.clip(outline)
        for (const s of sparks) dot(s, twinkle(s) * level * 1.3 * Math.exp(-age * 5))
        ctx.restore()
      }
    }
    for (const c of path.contacts) contact(c, e)
  }
}
