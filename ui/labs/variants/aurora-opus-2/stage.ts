import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { inksFrom, isDark, resolve, type Inks } from './inks'
import { MAX_WAVES, View, type Target } from './view'

export interface AuroraOptions {
  /** Any CSS colour, `var(--ui-primary)` included; the other tones follow from it. Green by default */
  color?: string
  /** Strength of the light, 0–2 */
  intensity?: number
  /** Whether a risen aurora stays until it fades or is released */
  hold?: boolean
}

export interface AuroraOrigin {
  x: number
  y: number
}

/**
 * - `rise`: the light unfolds from the top edge, sways, settles and goes, or stays with `hold`
 * - `ripple`: a wave of brightness runs through it from the origin; a bare element gets a low aurora first
 * - `fade`: it thins out and goes
 */
export type AuroraPreset = 'rise' | 'ripple' | 'fade'

export interface AuroraBurst {
  preset?: AuroraPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to act on; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
  /** Keeps this aurora until it fades or is released; defaults to the options' hold */
  hold?: boolean
}

interface Wave { x: number, age: number, power: number }

/** The aurora over one element. Positions are CSS px on the canvas. */
export interface Sky {
  el: HTMLElement
  css: string
  inks: Inks
  dark: boolean
  /** Left, top, size and corner radius of the element */
  x: number
  y: number
  w: number
  h: number
  r: number
  /** Half the width and the full height the light may take */
  span: number
  reach: number
  /** Scale of the details: 1 on a card, about half on a switch */
  k: number
  seed: number
  /** Where it starts, in px from the element's centre */
  from: number
  power: number
  phase: 'rest' | 'up' | 'gone'
  held: boolean
  /** Seconds before an aurora that isn't held lets go */
  stay: number
  /** How far it opens and how bright it gets while up */
  level: number
  /** How far it has unfolded, its brightness, and how far it has lifted off while fading; all springs */
  open: number
  light: number
  lift: number
  speed: [number, number, number]
  /** Extra life right after a rise, dying down */
  surge: number
  /** Time as the light feels it: faster while it surges */
  flow: number
  waves: Wave[]
  glow: number
  reduced: boolean
}

export interface Frame {
  ctx: CanvasRenderingContext2D
  dt: number
  w: number
  h: number
  dpr: number
  /** Part of the canvas that no clipping parent or window side cuts off: left, top, right, bottom */
  view: [number, number, number, number]
}

export interface Engine {
  /** Light starts on a bare element */
  begin?: (sky: Sky) => void
  advance?: (sky: Sky, dt: number) => void
  /** Adds the light of one sky to the target that is bound: how much of the low, middle, high and fringe tones */
  draw: (view: View, sky: Sky, f: Frame) => void
  forget?: (sky: Sky) => void
}

export const GREEN = '#3be8a0'
const STAY = 4.2
const RIPPLE_STAY = 2.2
const WAVE = 2.6

export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

let shared: View | undefined
function sharedView() {
  if (!shared || (!shared.ok && !shared.users)) shared = new View()
  return shared
}

/**
 * Everything around the drawing: canvas, loop, colours and how the light rises, ripples and fades.
 * The engine only says where there is light; `View.show` turns that into colour.
 */
export function useAuroraStage(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<AuroraOptions>,
  engine: Engine,
) {
  const active = ref(false)
  const skies: Sky[] = []
  let view: View | undefined
  let layer: Target | undefined
  let raf = 0
  let last = 0
  let calm = false
  let seen = true
  let clips: HTMLElement[] = []
  let themes: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: IntersectionObserver | undefined

  function measure(s: Sky, host: DOMRect) {
    const rect = s.el.getBoundingClientRect()
    s.x = rect.left - host.left
    s.y = rect.top - host.top
    if (Math.abs(rect.width - s.w) > 0.5 || Math.abs(rect.height - s.h) > 0.5) {
      s.w = rect.width
      s.h = rect.height
      s.r = Math.min(parseFloat(getComputedStyle(s.el).borderTopLeftRadius) || 0, s.w / 2, s.h / 2)
    }
    s.k = 0.5 + 0.5 * smooth(40, 230, s.w)
    s.reach = s.y * (0.64 + 0.36 * smooth(40, 230, s.w))
    s.span = Math.min(s.w / 2 + s.x, s.w * 0.62 + s.reach * 0.42)
  }

  function paint(s: Sky, host: Element) {
    s.dark = isDark(host)
    s.inks = inksFrom(resolve(host, s.css) ?? { r: 59, g: 232, b: 160 }, s.dark)
  }

  function skyFor(cv: HTMLCanvasElement, el: HTMLElement, css: string) {
    let s = skies.find(o => o.el === el)
    if (!s) {
      s = {
        el, css, inks: new Float32Array(12), dark: false, x: 0, y: 0, w: 0, h: 0, r: 0, span: 0, reach: 0, k: 1, seed: Math.random() * 60, from: 0,
        power: 1, phase: 'rest', held: false, stay: 0, level: 0, open: 0, light: 0, lift: 0, speed: [0, 0, 0], surge: 0, flow: 0, waves: [],
        glow: 0, reduced: false,
      }
      paint(s, cv.parentElement ?? el)
      skies.push(s)
      sizes?.observe(el)
    }
    else if (s.css !== css) {
      s.css = css
      paint(s, cv.parentElement ?? el)
    }
    s.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    measure(s, cv.getBoundingClientRect())
    return s
  }

  /** Moves the light on; false once it only drifts or is gone */
  function advance(s: Sky, dt: number) {
    if (s.phase === 'up' && !s.held && (s.stay -= dt) <= 0) s.phase = 'rest'
    const up = s.phase === 'up'
    const rest = s.phase === 'rest' && s.glow > 0
    const open = up ? s.level : rest ? 0.42 + 0.2 * s.glow : s.open
    const light = up ? 0.35 + 0.65 * s.level : rest ? 0.12 + 0.4 * s.glow : 0
    const lift = up || rest ? 0 : 1
    const moving = Math.abs(open - s.open) + Math.abs(light - s.light) + Math.abs(lift - s.lift) * s.light > 0.02

    const spring = (value: number, goal: number, i: 0 | 1 | 2, rate: number, damp = 1) => {
      s.speed[i] += ((goal - value) * rate * rate - 2 * damp * rate * s.speed[i]) * dt
      return value + s.speed[i] * dt
    }
    if (s.reduced) {
      s.open = open || 1
      s.lift = 0
      s.light += clamp(light - s.light, -dt * 1.4, dt * 1.8)
    }
    else {
      s.open = clamp(spring(s.open, open, 0, up ? 2.3 : 1.5, 0.82), 0, 1.15)
      s.light = Math.max(0, spring(s.light, light, 1, light > s.light ? 3 : 1.7))
      s.lift = clamp(spring(s.lift, lift, 2, lift ? 1.1 : 3))
      s.surge *= Math.exp(-dt / 1.5)
      s.flow += dt * (0.55 + 0.35 * s.light + 1.5 * s.surge)
      for (const o of s.waves) o.age += dt
      if (s.waves[0] && s.waves[0].age > WAVE) s.waves.shift()
    }
    if (!light && s.light < 0.004) {
      Object.assign(s, { open: 0, light: 0, lift: 0, surge: 0, speed: [0, 0, 0], waves: [], phase: 'rest' })
      return s.glow > 0
    }
    engine.advance?.(s, s.reduced ? 0 : dt)
    return !light || moving || s.waves.length > 0 || s.surge > 0.08 || (up && !s.held) || s.phase === 'gone'
  }

  function viewOf(host: DOMRect): Frame['view'] {
    const v: Frame['view'] = [-host.left, -Infinity, document.documentElement.clientWidth - host.left, Infinity]
    for (const el of clips) {
      const r = el.getBoundingClientRect()
      v[0] = Math.max(v[0], r.left - host.left)
      v[1] = Math.max(v[1], r.top - host.top)
      v[2] = Math.min(v[2], r.right - host.left)
      v[3] = Math.min(v[3], r.bottom - host.top)
    }
    return [Math.max(0, v[0]), Math.max(0, v[1]), Math.min(host.width, v[2]), Math.min(host.height, v[3])]
  }

  function draw(f: Frame, s: Sky) {
    if (!view) {
      view = sharedView()
      view.users++
    }
    if (!view.ok) return plainSky(f, s)
    if (layer && (layer.w !== f.w || layer.h !== f.h || layer.gl !== view.gl || !view.gl!.isTexture(layer.texture))) {
      layer.free()
      layer = undefined
    }
    layer ??= view.target(f.w, f.h)
    view.into(layer)
    engine.draw(view, s, f)
    view.show(f, s, layer)
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    // Light that only drifts is slow enough for half the frames
    if (calm && now - last < 30) {
      raf = requestAnimationFrame(tick)
      return
    }
    const dt = clamp((now - last) / 1000, 0.001, 0.045)
    last = now
    const host = cv.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    let busy = false
    for (const s of skies) {
      measure(s, host)
      if (advance(s, dt)) busy = true
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const f: Frame = { ctx, dt, w: host.width, h: host.height, dpr, view: viewOf(host) }
    for (const s of skies) if (s.light > 0) draw(f, s)
    calm = !busy
    const lit = skies.some(s => s.light > 0 || s.glow > 0)
    // Reduced motion keeps a still picture, and out of sight the light waits until it is scrolled back
    if (busy || (lit && seen && !skies.every(s => s.reduced))) raf = requestAnimationFrame(tick)
    else if (!lit) stop()
  }

  function run() {
    active.value = true
    calm = false
    const cv = canvas.value
    if (!themes && cv) {
      clips = []
      for (let el = cv.parentElement; el && el !== document.body; el = el.parentElement) {
        if (getComputedStyle(el).overflowX !== 'visible') clips.push(el)
      }
      sight = new IntersectionObserver((entries) => {
        seen = !!entries.at(-1)?.isIntersecting
        if (seen && active.value) run()
      })
      sight.observe(cv)
      themes = new MutationObserver(() => {
        const host = canvas.value?.parentElement
        if (!host) return
        for (const s of skies) paint(s, host)
        run()
      })
      themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
      sizes = new ResizeObserver(() => active.value && run())
      sizes.observe(cv)
      for (const s of skies) sizes.observe(s.el)
    }
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    themes?.disconnect()
    sizes?.disconnect()
    sight?.disconnect()
    themes = sizes = sight = undefined
    seen = true
    clips = []
    for (const s of skies) engine.forget?.(s)
    skies.length = 0
    layer?.free()
    layer = undefined
    view?.leave()
    view = undefined
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /** Fires a preset. `origin` is in client coordinates; without one the light starts from the middle. */
  function trigger(origin?: AuroraOrigin, burst: AuroraBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (typeof window === 'undefined' || !cv || !el) return
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    const preset = burst.preset ?? 'rise'
    // Nothing to fade on a bare element
    if (!power || (preset === 'fade' && !skies.some(s => s.el === el))) return
    const s = skyFor(cv, el, burst.color ?? opts.color ?? GREEN)
    const x = origin ? clamp(origin.x - cv.getBoundingClientRect().left - s.x - s.w / 2, -s.w / 2, s.w / 2) : 0
    if (preset === 'fade') {
      s.phase = 'gone'
      s.held = false
      run()
      return
    }
    const bare = s.light < 0.02
    if (bare) {
      s.from = x
      s.flow = Math.random() * 40
      // A small push, so the press is answered at once
      if (!s.reduced) s.speed = [0.7, 1.4, 0]
      engine.begin?.(s)
    }
    if (preset === 'rise') {
      s.power = power
      s.held = !!(burst.hold ?? opts.hold)
      s.stay = STAY
      s.level = 1
      s.surge = 1
    }
    else {
      if (bare) s.power = power
      if (s.phase !== 'up') s.level = Math.max(0.6, Math.min(1, s.open))
      s.stay = Math.max(s.phase === 'up' ? s.stay : 0, RIPPLE_STAY)
      s.surge = Math.max(s.surge, 0.35)
      if (s.waves.length === MAX_WAVES) s.waves.shift()
      if (!s.reduced) s.waves.push({ x, age: bare ? -0.35 : 0, power })
    }
    s.phase = 'up'
    run()
  }

  /** Keeps a faint aurora over the element, 0–1; 0 lets it go. Reduced motion keeps a still one. */
  function setGlow(level: number, opts: Pick<AuroraBurst, 'color' | 'target'> = {}) {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (typeof window === 'undefined') return
    for (const s of skies) s.glow = 0
    if (cv && el && level > 0) {
      const s = skyFor(cv, el, opts.color ?? toValue(options).color ?? GREEN)
      if (!s.light) {
        s.power = clamp(toValue(options).intensity ?? 1, 0, 2)
        s.flow = Math.random() * 40
        engine.begin?.(s)
      }
      s.glow = clamp(level)
    }
    if (skies.length) run()
  }

  /** Lets a held aurora go, on one element or on all: it dies down like any other */
  function release(el?: HTMLElement) {
    for (const s of skies) {
      if (!s.held || (el && s.el !== el)) continue
      s.held = false
      s.stay = 0.2
    }
    if (skies.length) run()
  }

  onBeforeUnmount(stop)

  return { trigger, release, setGlow, stop, active }
}

/** Without WebGL: a plain breath of colour above the element */
function plainSky({ ctx }: Frame, s: Sky) {
  const [r, g, b] = Array.from(s.inks.slice(0, 3), v => Math.round(v * 255))
  const tall = s.reach * 0.7 * s.open
  const cx = s.x + s.w / 2
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.roundRect(s.x, s.y, s.w, s.h, s.r)
  ctx.clip('evenodd')
  ctx.translate(cx, s.y)
  ctx.scale(s.span / Math.max(1, tall), 1)
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, tall))
  for (const [stop, a] of [[0, 0.5], [0.3, 0.26], [0.65, 0.07], [1, 0]] as const) fill.addColorStop(stop, `rgba(${r},${g},${b},${(a * Math.min(1, s.light * s.power)).toFixed(3)})`)
  ctx.fillStyle = fill
  ctx.fillRect(-tall, -tall, tall * 2, tall)
  ctx.restore()
}
