import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { watchPace } from '../../../device'
import { addTicker } from '../../../motion'
import { createClips, densityOf, openPart, pointOf, rectOf, scaleOf } from '../space'
import { isDark, tintsOf } from './colour'
import { bubble, joinPainter, type Bubble, type Painter, type Rgb } from './film'
import { between, clamp, lerp, randomFrom, smooth, TAU, type Random } from './math'
import { Mist, tearTime } from './mist'
import { FULL, gradeOf } from './support'

/**
 * - `soft`: pops into mist and grows back in under a second
 * - `light`: less mist and back sooner, for frequent use
 * - `grand`: more mist, and three small bubbles escape
 */
export type BubbleButtonPreset = 'soft' | 'light' | 'grand'

export interface BubbleButtonOptions {
  preset?: BubbleButtonPreset
  /** One CSS colour as a tint of the film */
  color?: string
  /** Strength of the film, 0–2 */
  intensity?: number
  /** Repeats the same film */
  seed?: number
  /** Room in px around the button for the mist */
  spread?: number
  disabled?: boolean
}

export interface BubbleButtonOrigin { x: number, y: number }
export type BubbleButtonBurst = Pick<BubbleButtonOptions, 'preset' | 'color' | 'intensity'>

const PRESETS: Record<BubbleButtonPreset, { mist: number, gone: number, grow: number, young: number }> = {
  soft: { mist: 1, gone: 0.34, grow: 0.62, young: 0 },
  light: { mist: 0.55, gone: 0.12, grow: 0.42, young: 0 },
  grand: { mist: 1.7, gone: 0.5, grow: 0.7, young: 3 },
}

/** Pictures per second at rest, where the film only creeps */
const CREEP = 20

interface Young { film: Bubble, vx: number, vy: number, wait: number, left: number, phase: number }

/** Draws a button as a soap bubble on a canvas inside it, and pops it on demand */
export function useBubbleButton(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  options: MaybeRefOrGetter<BubbleButtonOptions> = {},
  onPop?: () => void,
) {
  /** From the pop until the new bubble is there */
  const active = ref(false)
  /** Whether the canvas shows anything yet */
  const drawn = ref(false)
  const film = bubble({ bulge: 0.12 })
  const mist = new Mist(700)
  const young: Young[] = []
  const clips = createClips()
  const view = { l: 0, t: 0, w: 0, h: 0 }
  let painter: Painter | undefined
  let theme: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: IntersectionObserver | undefined
  let seen = false
  let raf = 0
  let creep: (() => void) | undefined
  let unwatch: (() => void) | undefined
  let grade = FULL
  /** Place of the canvas, as written last */
  let placed = ''
  let last = 0
  let zoom = 1
  let dark = false
  let reduced = false
  let rnd: Random = Math.random
  let w = 0
  let h = 0
  let time = 0
  let state: 'whole' | 'torn' | 'gone' | 'growing' = 'whole'
  let since = 0
  let kind = PRESETS.soft
  /** Tint and strength of the film as it is now */
  let tint: Rgb | undefined
  let power = 1
  /** How lively the film is, and what it goes to */
  let stir = 0
  let wish = 0
  /** The finger: depth, its speed, its goal, and where it is */
  let dent = 0
  let dentV = 0
  let down = 0
  let finger = { x: 0, y: 0 }
  let shake = 0
  let beat = 0
  /** Reduced motion: the film dims for a moment instead of popping */
  let dim = 0

  const button = () => canvas.value?.parentElement

  function place(cv: HTMLCanvasElement, host: HTMLElement) {
    zoom = scaleOf(host)
    const box = rectOf(host, zoom)
    w = box.width
    h = box.height
    const loose = mist.busy || young.length || state === 'torn'
    const pad = loose ? Math.max(8, toValue(options).spread ?? 56) : 6
    const up = loose && young.length ? pad * 1.5 : pad
    const [l, t, r, b] = openPart(new DOMRect(box.left - pad, box.top - up, w + pad * 2, h + up + pad), clips.of(cv), zoom)
    view.l = Math.floor(l) - pad
    view.t = Math.floor(t) - up
    view.w = Math.max(1, Math.ceil(r - l))
    view.h = Math.max(1, Math.ceil(b - t))
    const dpr = densityOf(zoom, grade.density)
    const cw = Math.round(view.w * dpr)
    const ch = Math.round(view.h * dpr)
    if (cv.width !== cw) cv.width = cw
    if (cv.height !== ch) cv.height = ch
    // Relative to the button's padding box, where an absolute child is laid out
    const spot = `${view.l - host.clientLeft}px ${view.t - host.clientTop}px ${view.w}px ${view.h}px`
    if (spot !== placed) {
      placed = spot
      const [left, top, width, height] = spot.split(' ')
      Object.assign(cv.style, { left, top, width, height })
    }
    return dpr
  }

  function shape() {
    const breath = reduced ? 0 : Math.sin(time * 1.15)
    film.hw = w / 2 + 0.5 * breath - 0.5
    film.hh = h / 2 - 0.4 * breath - 0.5
    film.hole[3] = 0
    film.alpha = 1
    film.drain = 0
    if (state === 'torn') film.hole[3] = Math.PI * since / tearTime(film.hh)
    else if (state === 'gone') film.alpha = 0
    else if (state === 'growing') {
      // It swells as a ball until it meets the button's height, and is then drawn out to its width
      const p = clamp(since / kind.grow)
      const ball = 1 - (1 - clamp(p / 0.72)) ** 3
      const long = smooth(0.12, 1, p)
      film.hh *= lerp(0.08, 1, ball)
      film.hw = lerp(film.hh, film.hw, long)
      film.alpha = smooth(0, 0.16, p)
      film.drain = 0.35 * (1 - p)
    }
    film.hh *= 1 - 0.055 * dent
    film.hw *= 1 + 0.012 * dent
    film.oval = shake * Math.cos(beat)
    film.dent = [finger.x, finger.y, dent, h * 0.36]
    film.power = power * (1 + 0.3 * stir) * (1 - 0.6 * dim)
    film.tint = tint
  }

  function step(dt: number) {
    since += dt
    time += dt
    stir += (wish - stir) * (1 - Math.exp(-dt * 5))
    film.flow += dt * (0.55 + 1.9 * stir + 2.5 * Math.abs(dentV) * 0.04)
    // Taut film springs back fast and is still again within a few tenths of a second
    for (let left = dt; left > 0; left -= 0.004) {
      const s = Math.min(left, 0.004)
      dentV += ((down - dent) * 1500 - dentV * 44) * s
      dent += dentV * s
    }
    shake *= Math.exp(-dt * 9)
    beat += dt * TAU * 7.5
    if (state === 'torn' && since > tearTime(film.hh)) [state, since] = ['gone', 0]
    else if (state === 'gone' && since > kind.gone) {
      state = 'growing'
      since = 0
      film.seed = rnd() * 90
      restyle()
    }
    else if (state === 'growing' && since > kind.grow) {
      state = 'whole'
      since = 0
      shake = 0.022
      beat = 0
    }
    mist.step(dt)
    for (let i = young.length - 1; i >= 0; i--) {
      const y = young[i]!
      const { film: f } = y
      if ((y.wait -= dt) > 0) continue
      f.flow += dt
      if (f.hole[3]) {
        f.hole[3] += Math.PI * dt / tearTime(f.hh)
        if (f.hole[3] > Math.PI) young.splice(i, 1)
        continue
      }
      f.alpha = Math.min(1, f.alpha + dt * 9)
      y.left -= dt
      const ease = 1 - Math.exp(-dt * 3)
      y.vx += (Math.sin(time * 1.7 + y.phase) * 12 - y.vx) * ease
      y.vy += (-46 - y.vy) * ease
      f.x += y.vx * dt
      f.y += y.vy * dt
      f.drain = 0.9 * smooth(0.5, 0, y.left)
      if (y.left < 0 || f.y - f.hh < view.t + 4) {
        f.hole = [0, -0.8, 0.6, 0.01]
        mist.burst(f, rnd, grade.mist)
      }
    }
  }

  function draw() {
    if (painter?.lost) {
      painter.leave()
      painter = joinPainter()
    }
    const cv = canvas.value
    const host = button()
    const ctx = cv?.getContext('2d')
    if (!cv || !host || !ctx || !painter) return
    const dpr = place(cv, host)
    shape()
    film.x = w / 2 - view.l
    film.y = h / 2 - view.t
    const shown = [film, ...young.filter(y => y.wait <= 0).map(({ film: f }) => ({ ...f, x: f.x - view.l, y: f.y - view.t }))]
    mist.show(-view.l, -view.t)
    painter.draw({ ctx, w: view.w, h: view.h, dpr, dark }, shown, mist)
    drawn.value = true
  }

  /** Nothing moves on its own: a disabled button and reduced motion are drawn once */
  const calm = () => (reduced || !!toValue(options).disabled) && state === 'whole' && !mist.busy && !young.length && !dim

  /** Only the film creeps */
  const quiet = () => state === 'whole' && !dim && !mist.busy && !young.length && Math.abs(dent - down) < 0.01 && Math.abs(dentV) < 0.2 && shake < 0.002

  function frame(now: number) {
    raf = 0
    if (now - last < Math.max(5, grade.gap)) return next()
    const dt = clamp((now - last) / 1000, 0, 0.05)
    last = now
    if (dim) dim = Math.max(0, dim - dt * 2.4)
    if (!reduced) step(dt)
    draw()
    const busy = state !== 'whole' || !!dim
    if (active.value && !busy) active.value = false
    next()
  }

  /** Follows the device while nothing happens, so that no pop changes halfway */
  function regrade() {
    grade = gradeOf()
    mist.coarse = grade.drop
  }

  function next() {
    const goes = seen && !calm()
    const rests = goes && quiet()
    if (goes && !rests) unwatch ??= watchPace()
    else {
      unwatch?.()
      unwatch = undefined
    }
    if (rests) {
      regrade()
      creep ??= addTicker((_, now) => raf || frame(now), CREEP)
      return
    }
    creep?.()
    creep = undefined
    if (goes && !raf) raf = requestAnimationFrame(frame)
  }

  function wake() {
    if (!seen) return
    if (!raf) last = performance.now()
    draw()
    next()
  }

  function restyle(burst: BubbleButtonBurst = {}) {
    const host = button()
    if (!host) return
    const o = toValue(options)
    dark = isDark(host)
    ;[tint] = tintsOf(host, undefined, burst.color ?? o.color)
    power = clamp(burst.intensity ?? o.intensity ?? 1, 0, 2) * (o.disabled ? 0.4 : 1)
  }

  /** From client coordinates to px from the button's middle */
  function local(at: BubbleButtonOrigin) {
    const box = rectOf(button()!, zoom)
    const p = pointOf(at, zoom)
    return { x: clamp(p.x - box.left - w / 2, -w / 2, w / 2), y: clamp(p.y - box.top - h / 2, -h / 2, h / 2) }
  }

  /** Dents the film; without a place, as from the keyboard, in the middle */
  function press(at?: BubbleButtonOrigin) {
    if (!seen || reduced || toValue(options).disabled) return
    finger = at ? local(at) : { x: 0, y: -h * 0.08 }
    finger = { x: finger.x * 0.85, y: finger.y * 0.6 }
    down = 1
    wake()
  }

  function lift() {
    down = 0
    wake()
  }

  function enliven(on: boolean) {
    wish = on ? 1 : 0
    if (reduced) stir = wish
    wake()
  }

  /** Pops the bubble, from the finger if it was just pressed; a new one follows. Never holds up a click. */
  function trigger(origin?: BubbleButtonOrigin, burst: BubbleButtonBurst = {}) {
    down = 0
    if (!seen || !button() || toValue(options).disabled) return
    if (reduced) {
      dim = 1
      active.value = true
      onPop?.()
      return wake()
    }
    if (state === 'torn' || state === 'gone') return
    kind = PRESETS[burst.preset ?? toValue(options).preset ?? 'soft']
    if (burst.color || burst.intensity !== undefined) restyle(burst)
    shape()
    const at = origin ? local(origin) : finger
    let x = clamp(at.x / film.hw, -0.95, 0.95)
    let y = clamp(at.y / film.hh, -0.95, 0.95)
    const l = Math.hypot(x, y)
    if (l > 0.95) [x, y] = [x / l * 0.95, y / l * 0.95]
    film.hole = [x, y, Math.sqrt(1 - x * x - y * y), 0.01]
    film.x = w / 2
    film.y = h / 2
    mist.burst(film, rnd, kind.mist * grade.mist)
    for (let i = 0; i < kind.young; i++) {
      const r = between(rnd, 0.09, 0.17) * h
      young.push({
        film: bubble({ x: w / 2 + (i - 1 + between(rnd, -0.3, 0.3)) * w * 0.26, y: between(rnd, 0.15, 0.4) * h, hw: r, hh: r, seed: rnd() * 90, tint, power, alpha: 0 }),
        vx: between(rnd, -30, 30), vy: between(rnd, -90, -50), wait: 0.05 + i * 0.03, left: between(rnd, 0.7, 1.5), phase: rnd() * TAU,
      })
    }
    dent = dentV = 0
    state = 'torn'
    since = 0
    active.value = true
    onPop?.()
    wake()
  }

  function settle() {
    cancelAnimationFrame(raf)
    raf = 0
    unwatch?.()
    unwatch = undefined
    creep?.()
    creep = undefined
    mist.clear()
    young.length = 0
    state = 'whole'
    down = dent = dentV = shake = dim = 0
    active.value = false
    const cv = canvas.value
    // Release the backing store while out of sight
    if (cv) cv.width = cv.height = 0
  }

  onMounted(() => {
    const host = button()
    if (!host) return
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    reduced = query.matches
    const reseed = () => {
      rnd = randomFrom(toValue(options).seed ?? Math.random() * 2 ** 32)
      film.seed = rnd() * 90
      film.flow = rnd() * 60
      time = rnd() * 9
      film.thick = between(rnd, 430, 520)
    }
    reseed()
    painter = joinPainter()
    watch(() => toValue(options).seed, () => {
      reseed()
      wake()
    })
    watch(() => {
      const { color, intensity, disabled } = toValue(options)
      return [color, intensity, disabled]
    }, () => {
      restyle()
      wake()
    })
    theme = new MutationObserver(() => {
      restyle()
      wake()
    })
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    sizes = new ResizeObserver(wake)
    sizes.observe(host)
    sight = new IntersectionObserver((entries) => {
      const now = !!entries.at(-1)?.isIntersecting
      if (now === seen) return
      seen = now
      if (seen) {
        reduced = query.matches
        clips.reset()
        regrade()
        restyle()
        wake()
      }
      else settle()
    }, { rootMargin: '40px' })
    sight.observe(host)
  })

  onBeforeUnmount(() => {
    seen = false
    theme?.disconnect()
    sizes?.disconnect()
    sight?.disconnect()
    settle()
    painter?.leave()
    painter = undefined
  })

  return { trigger, press, lift, enliven, active, drawn }
}
