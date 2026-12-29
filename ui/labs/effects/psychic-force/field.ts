import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { watchOnScreen } from '../../../motion'
import { createClipFade } from '../clip'
import { shade } from '../shades'
import { densityOf, pointOf, rectOf, scaleOf } from '../space'
import { PSYCHIC_SUPPORT } from './support'

export interface PsychicOptions {
  /** Any CSS colour, `var(--ui-primary)` included; a violet by default */
  color?: string
  /** Strength of the force and amount of light, 0–2 */
  intensity?: number
}

export interface PsychicOrigin {
  x: number
  y: number
}

/**
 * - `pulse`: a push from the origin; a shockwave leaves the element and shoves it aside for a moment
 * - `lift`: the element floats up in its aura with motes in orbit, then settles
 * - `focus`: light converges on the origin, holds, and bursts outwards
 */
export type PsychicPreset = 'pulse' | 'lift' | 'focus'

export interface PsychicBurst {
  preset?: PsychicPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to act on; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
  /** Keeps a lift up until `release()`; the other presets ignore it */
  hold?: boolean
}

export interface Rgb { r: number, g: number, b: number }

/** One colour spread from its shadow side to its hottest light */
export interface Ink {
  css: string
  dark: boolean
  deep: Rgb
  base: Rgb
  warm: Rgb
  core: Rgb
}

/** The outline in the element's own space, centred on 0,0 */
export interface Shape { w: number, h: number, r: number, perimeter: number }

export interface Burst {
  preset: PsychicPreset
  /** Origin relative to the element's centre */
  x: number
  y: number
  power: number
  age: number
  /** Age at which a lift starts to land, Infinity while it is held */
  land: number
  seed: number
  /** Set by the engine once it has reacted to a moment in the burst */
  mark: number
}

interface Pose { x: number, y: number, turn: number, scale: number }

export interface Subject {
  el: HTMLElement
  css: string
  ink: Ink
  shape: Shape
  /** When the corners were last read */
  read: number
  /** Centre at rest, in canvas px */
  x: number
  y: number
  /** How far the force has moved the element from there */
  pose: Pose
  bursts: Burst[]
  aura: number
  auraGoal: number
  /** 0–1, how far the element floats */
  lift: number
  /** Calm light for reduced motion, 0–1 */
  calm: number
  /** A held lift under reduced motion: the calm light stays on */
  held: boolean
  reduced: boolean
}

/** `crisp` is how many screen px there are to one px of the canvas, along a side; `light` asks for the lighter version */
export interface Frame { ctx: CanvasRenderingContext2D, dt: number, time: number, w: number, h: number, dpr: number, crisp: number, light: boolean }

export interface Engine {
  begin?: (s: Subject, b: Burst) => void
  /** Draws one frame and says whether anything of its own is still alive */
  draw: (f: Frame, subjects: Subject[]) => boolean
  clear: () => void
}

export const VIOLET = '#8b5cf6'
export const TAU = Math.PI * 2
/** Seconds into a focus at which the light has gathered, and at which it lets go */
export const GATHER = 0.62
export const RELEASE = 0.86
export const LENGTH = { pulse: 1.25, lift: 2.5, focus: 2.1 }
/** Seconds into a lift at which it lands by itself */
const LAND = 1.7
/** Level the calm light of a held lift rests at */
const CALM_HELD = 0.6

export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const clamp01 = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
export const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp01(a).toFixed(3)})`

/** Rise, hold and landing of a lift, 0–1 */
export const liftAt = (t: number, land = LAND) => smooth(0, 0.5, t) * (1 - smooth(0, 0.6, t - land))
/** How far a focus has gathered, 0–1, back to 0 at once on release */
export const gatherAt = (t: number) => t >= RELEASE ? 0 : clamp01(t / GATHER) ** 2 * (3 - 2 * clamp01(t / GATHER))

export const HASH = new Float32Array(1024)
for (let i = 0; i < 1024; i++) {
  const v = Math.sin(i * 91.7 + 4.1) * 24634.6345
  HASH[i] = v - Math.floor(v)
}

/** Smooth 2D value noise, -1 to 1 */
export function noise(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const a = HASH[(xi + yi * 73) & 1023]!
  const b = HASH[(xi + 1 + yi * 73) & 1023]!
  const c = HASH[(xi + (yi + 1) * 73) & 1023]!
  const d = HASH[(xi + 1 + (yi + 1) * 73) & 1023]!
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1
}

/** Point and outward normal at arc length `s` on the outline, written into `out`; clockwise from the top left */
export function edgeAt(g: Shape, s: number, out: { x: number, y: number, nx: number, ny: number }) {
  const { w, h, r } = g
  const arc = (Math.PI / 2) * r
  const a = w - 2 * r
  const b = h - 2 * r
  const half = g.perimeter / 2
  let d = ((s % g.perimeter) + g.perimeter) % g.perimeter
  // The second half is the first one turned by 180°
  const sign = d >= half ? -1 : 1
  if (sign < 0) d -= half
  let x: number
  let y: number
  let nx: number
  let ny: number
  if (d <= a) {
    x = -a / 2 + d
    y = -h / 2
    nx = 0
    ny = -1
  }
  else if (d > a + arc && d <= a + arc + b) {
    x = w / 2
    y = -b / 2 + d - a - arc
    nx = 1
    ny = 0
  }
  else {
    const top = d <= a + arc
    const t = (top ? -Math.PI / 2 : 0) + (r ? (d - a - (top ? 0 : arc + b)) / r : 0)
    nx = Math.cos(t)
    ny = Math.sin(t)
    x = a / 2 + nx * r
    y = (top ? -b / 2 : b / 2) + ny * r
  }
  out.x = x * sign
  out.y = y * sign
  out.nx = nx * sign
  out.ny = ny * sign
}

/** Signed distance to the outline, negative inside */
export function distance(g: Shape, x: number, y: number) {
  const qx = Math.abs(x) - g.w / 2 + g.r
  const qy = Math.abs(y) - g.h / 2 + g.r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - g.r
}

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  if (!probe.style.color) return undefined
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c || !computed) return undefined
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? { r: r!, g: g!, b: b! } : undefined
}

function mixInk(host: Element, css: string): Ink {
  const bg = resolve(host, 'var(--ui-bg)')
  const dark = getComputedStyle(host).getPropertyValue('--ui-bg') && bg
    ? 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b < 128
    : matchMedia('(prefers-color-scheme: dark)').matches
  const base = resolve(host, css) ?? { r: 139, g: 92, b: 246 }
  const tone = (l: (l: number) => number, c: (c: number) => number, turn = 0): Rgb => {
    const [r, g, b] = shade([base.r, base.g, base.b], l, c, turn)
    return { r, g, b }
  }
  return dark
    ? { css, dark, base, deep: tone(l => l * 0.72, c => c, -18), warm: tone(l => l * 1.12, c => c, 24), core: mix(base, { r: 255, g: 255, b: 255 }, 0.84) }
    : { css, dark, base: tone(l => l * 0.94, c => c), deep: tone(l => l * 0.8, c => c, -14), warm: tone(l => l, c => c, 26), core: tone(l => l * 0.66, c => c, -4) }
}

/** Moves an element on springs through one additive animation, so its own styles stay as they are */
class Rig {
  readonly pose: Pose = { x: 0, y: 0, turn: 0, scale: 1 }
  private v: Pose = { x: 0, y: 0, turn: 0, scale: 0 }
  private anim?: Animation

  constructor(private el: HTMLElement) {}

  kick(x: number, y: number, turn: number, scale: number) {
    this.v.x += x
    this.v.y += y
    this.v.turn += turn
    this.v.scale += scale
  }

  step(dt: number, goal: Pose) {
    const { pose, v } = this
    const n = Math.ceil(dt / 0.008)
    const h = dt / n
    let moving = 0
    for (const key of ['x', 'y', 'turn', 'scale'] as const) {
      for (let i = 0; i < n; i++) {
        v[key] += ((goal[key] - pose[key]) * 190 - v[key] * 15) * h
        pose[key] += v[key] * h
      }
      const unit = key === 'scale' ? 200 : 1
      moving = Math.max(moving, Math.abs(pose[key] - (key === 'scale' ? 1 : 0)) * unit, Math.abs(v[key]) * unit * 0.1)
    }
    if (moving < 0.04) return this.release()
    const transform = `translate(${pose.x.toFixed(3)}px, ${pose.y.toFixed(3)}px) rotate(${pose.turn.toFixed(4)}deg) scale(${pose.scale.toFixed(5)})`
    if (this.anim) (this.anim.effect as KeyframeEffect).setKeyframes([{ transform }, { transform }])
    else {
      this.anim = this.el.animate([{ transform }, { transform }], { duration: 1, fill: 'both', composite: 'add' })
      this.anim.pause()
    }
  }

  get moving() {
    return !!this.anim
  }

  release() {
    this.anim?.cancel()
    this.anim = undefined
    Object.assign(this.pose, { x: 0, y: 0, turn: 0, scale: 1 })
    Object.assign(this.v, { x: 0, y: 0, turn: 0, scale: 0 })
  }
}

/**
 * Everything around the drawing: canvas, loop, colours, the push on the element and the calm light for
 * reduced motion. The engine only draws the force.
 */
export function usePsychicField(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<PsychicOptions>,
  engine: Engine,
) {
  const active = ref(false)
  const subjects: Subject[] = []
  const rigs = new Map<HTMLElement, Rig>()
  const fade = createClipFade()
  let raf = 0
  let last = 0
  let time = 0
  let zoom = 1
  let themes: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: (() => void) | undefined
  let seen = true
  let light = false
  let unwatch: (() => void) | undefined

  /** The version only changes between bursts, where a jump is hard to see */
  function choose() {
    if (!subjects.some(s => s.bursts.length)) light = levelOf(PSYCHIC_SUPPORT) === 'lighter'
  }

  /** Times the frames while a force acts, not for an aura alone */
  function pace(on: boolean) {
    if (on) unwatch ??= watchPace()
    else {
      unwatch?.()
      unwatch = undefined
    }
  }

  function measure(s: Subject, host: DOMRect, rig: Rig) {
    const rect = rectOf(s.el, zoom)
    // Turning and scaling keep the centre in place, so only the size has to wait for a still element
    if (!rig.moving || !s.shape.w) {
      const w = rect.width
      const h = rect.height
      // The corners can change without the size, but reading them every frame costs a style pass
      if (w !== s.shape.w || h !== s.shape.h || Math.abs(time - s.read) > 0.25) {
        const r = Math.min(parseFloat(getComputedStyle(s.el).borderTopLeftRadius) || 0, w / 2, h / 2)
        s.shape = { w, h, r, perimeter: 2 * (w + h - 4 * r) + TAU * r }
        s.read = time
      }
    }
    s.x = rect.left + rect.width / 2 - host.left - s.pose.x
    s.y = rect.top + rect.height / 2 - host.top - s.pose.y
  }

  function subjectFor(cv: HTMLCanvasElement, el: HTMLElement, css: string): Subject {
    let rig = rigs.get(el)
    if (!rig) rigs.set(el, rig = new Rig(el))
    let s = subjects.find(o => o.el === el && o.css === css)
    if (!s) {
      s = {
        el, css, ink: mixInk(cv.parentElement ?? el, css), shape: { w: 0, h: 0, r: 0, perimeter: 0 }, read: 0, x: 0, y: 0,
        pose: rig.pose, bursts: [], aura: 0, auraGoal: 0, lift: 0, calm: 0, held: false, reduced: false,
      }
      subjects.push(s)
    }
    s.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    zoom = scaleOf(cv)
    measure(s, rectOf(cv, zoom), rig)
    return s
  }

  /** Where the bursts want the element right now */
  function push(s: Subject, rig: Rig, dt: number) {
    const goal: Pose = { x: 0, y: 0, turn: 0, scale: 1 }
    const room = Math.min(1, 60 / s.shape.h + 0.35)
    s.lift = 0
    for (const b of s.bursts) {
      if (b.preset === 'lift') {
        const l = liftAt(b.age, b.land)
        s.lift = Math.max(s.lift, l)
        goal.y -= l * (7.5 + Math.sin(b.age * 4.2) * 1.6) * Math.min(1.3, b.power)
        goal.turn += l * Math.sin(b.age * 3.1 + b.seed) * 0.9 * room
        goal.scale += l * 0.012
      }
      else if (b.preset === 'focus' && b.age < RELEASE) {
        const g = gatherAt(b.age)
        const tremble = smooth(GATHER * 0.6, RELEASE, b.age) * 0.7
        goal.x += Math.sin(b.age * 118) * tremble
        goal.y += Math.sin(b.age * 97 + 1) * tremble * 0.6
        goal.scale -= g * 0.022 * room
      }
      const at = b.preset === 'focus' ? RELEASE : 0
      if (b.preset !== 'lift' && b.age >= at && b.age - dt < at) {
        const len = Math.hypot(b.x, b.y) || 1
        const lever = Math.min(1, len / 24)
        rig.kick(-b.x / len * 62 * lever * b.power, -b.y / len * 62 * lever * b.power, b.x * -b.y / (s.shape.w * s.shape.h) * 60 * room, (b.preset === 'focus' ? 0.62 : 0.4) * b.power * room)
      }
    }
    rig.step(dt, goal)
  }

  function calmLight(ctx: CanvasRenderingContext2D, s: Subject, level: number) {
    const { ink, shape: g } = s
    ctx.globalCompositeOperation = ink.dark ? 'lighter' : 'source-over'
    const passes: [number, number, Rgb][] = ink.dark
      ? [[22, 0.05, ink.base], [14, 0.08, ink.base], [7, 0.16, ink.base], [3, 0.4, ink.base], [1.2, 0.8, ink.core]]
      : [[18, 0.05, ink.base], [10, 0.08, ink.base], [5, 0.14, ink.base], [1.6, 0.85, ink.base]]
    for (const [width, alpha, c] of passes) {
      ctx.beginPath()
      ctx.roundRect(s.x - g.w / 2, s.y - g.h / 2, g.w, g.h, g.r)
      ctx.lineWidth = width
      ctx.strokeStyle = rgba(c, alpha * level)
      ctx.stroke()
    }
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (!seen) return settle()
    choose()
    const acting = subjects.some(s => s.bursts.length || rigs.get(s.el)?.moving)
    pace(acting)
    // An aura drifts slowly, so on a fast screen every other frame is enough
    if (now - last < (acting ? light ? 13 : 0 : light ? 30 : 10)) {
      raf = requestAnimationFrame(tick)
      return
    }
    const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000))
    last = now
    time += dt
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    // Dust and light are soft: more px than this can't be seen
    const dpr = densityOf(zoom, light ? 1.5 : 2)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    let busy = false
    for (let i = subjects.length - 1; i >= 0; i--) {
      const s = subjects[i]!
      const rig = rigs.get(s.el)!
      for (let k = s.bursts.length - 1; k >= 0; k--) {
        const b = s.bursts[k]!
        b.age += dt
        if (b.age > (b.preset === 'lift' ? b.land - LAND : 0) + LENGTH[b.preset]) s.bursts.splice(k, 1)
      }
      // With two colours on one element, the one with a burst moves it
      const idle = !s.bursts.length && subjects.some(o => o !== s && o.el === s.el && o.bursts.length)
      if (!s.reduced && !idle) push(s, rig, dt)
      measure(s, host, rig)
      const rest = s.held ? CALM_HELD : 0
      s.calm = Math.max(rest, s.calm - dt / 0.7)
      s.aura += (s.auraGoal - s.aura) * (1 - Math.exp(-dt * 4))
      if (Math.abs(s.auraGoal - s.aura) < 0.004) s.aura = s.auraGoal
      const still = s.reduced && s.calm === rest && s.aura === s.auraGoal
      if (!still && (s.bursts.length || rig.moving || s.aura || s.auraGoal || s.calm)) busy = true
      else if (!s.aura && !s.held) subjects.splice(i, 1)
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, cw, ch)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (const s of subjects) {
      if (s.reduced) calmLight(ctx, s, Math.max(smooth(0, 1, s.calm), s.aura * 0.75))
    }
    const lively = subjects.filter(s => !s.reduced)
    if (engine.draw({ ctx, dt, time, w: host.width, h: host.height, dpr, crisp: densityOf(zoom) / dpr, light }, lively)) busy = true
    fade.apply(ctx)
    if (busy) raf = requestAnimationFrame(tick)
    else if (subjects.length) pace(false)
    else stop()
  }

  /** Out of sight nothing is drawn: bursts are over at once, and what is held waits */
  function settle() {
    pace(false)
    for (let i = subjects.length - 1; i >= 0; i--) {
      const s = subjects[i]!
      s.bursts = s.bursts.filter(b => b.land === Infinity)
      s.aura = s.auraGoal
      s.calm = s.held ? CALM_HELD : 0
      if (!s.bursts.length && !s.aura && !s.held) subjects.splice(i, 1)
    }
    if (!subjects.length) stop()
  }

  function run() {
    active.value = true
    if (!themes) {
      // A theme switch recolours an aura that is already there
      themes = new MutationObserver(() => {
        const host = canvas.value?.parentElement
        if (!host) return
        for (const s of subjects) s.ink = mixInk(host, s.css)
        run()
      })
      themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
      sizes = new ResizeObserver(() => active.value && run())
      if (canvas.value) {
        sizes.observe(canvas.value)
        sight = watchOnScreen(canvas.value, (on) => {
          seen = on
          if (on) run()
        })
      }
    }
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    pace(false)
    themes?.disconnect()
    sizes?.disconnect()
    sight?.()
    themes = sizes = sight = undefined
    seen = true
    for (const rig of rigs.values()) rig.release()
    rigs.clear()
    subjects.length = 0
    engine.clear()
    fade.reset()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /** Fires an effect. `origin` is in client coordinates; without one the force acts from the element's centre. */
  function trigger(origin?: PsychicOrigin, burst: PsychicBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const power = Math.max(0, Math.min(2, burst.intensity ?? opts.intensity ?? 1))
    if (!power) return
    const s = subjectFor(cv, el, burst.color ?? opts.color ?? VIOLET)
    const hold = burst.preset === 'lift' && !!burst.hold
    if (s.reduced) {
      s.calm = 1
      s.held ||= hold
    }
    else {
      const host = rectOf(cv, zoom)
      const from = origin && pointOf(origin, zoom)
      const b: Burst = {
        preset: burst.preset ?? 'pulse',
        x: from ? Math.max(-s.shape.w / 2, Math.min(s.shape.w / 2, from.x - host.left - s.x)) : 0,
        y: from ? Math.max(-s.shape.h / 2, Math.min(s.shape.h / 2, from.y - host.top - s.y)) : 0,
        power: 0.5 + power / 2,
        age: 0,
        land: hold ? Infinity : LAND,
        seed: Math.random() * 100,
        mark: 0,
      }
      choose()
      // One lift or focus at a time; pulses may overlap
      if (b.preset !== 'pulse') s.bursts = s.bursts.filter(o => o.preset !== b.preset)
      if (s.bursts.length >= 4) s.bursts.splice(s.bursts.findIndex(o => o.land !== Infinity), 1)
      s.bursts.push(b)
      engine.begin?.(s, b)
    }
    run()
  }

  /** Lands every held lift */
  function release() {
    let any = false
    for (const s of subjects) {
      for (const b of s.bursts) {
        if (b.land !== Infinity) continue
        b.land = b.age
        any = true
      }
      any ||= s.held
      s.held = false
    }
    if (any) run()
  }

  /** Holds a living aura on the element: 0 lets it die away, 1 is the strongest. Reduced motion keeps a still glow. */
  function setAura(level: number, opts: Pick<PsychicBurst, 'color' | 'target'> = {}) {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (typeof window === 'undefined') return
    for (const s of subjects) s.auraGoal = 0
    if (cv && el && level > 0) subjectFor(cv, el, opts.color ?? toValue(options).color ?? VIOLET).auraGoal = clamp01(level)
    if (subjects.length) run()
  }

  onBeforeUnmount(stop)

  return { trigger, release, setAura, stop, active }
}
