import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { densityOf, pointOf, rectOf, scaleOf } from '../space'
import { clamp, Land, type Box } from './land'
import { TOPOGRAPHY_SUPPORT } from './support'
import { plainMap, View } from './view'

export interface TopographyOptions {
  /** Any CSS colour; the text colour by default */
  color?: string
  /** Number of contour levels between the lowest and the highest ground */
  density?: number
  /** Speed of the drift, 0 for a still map */
  speed?: number
  /** Width of the lines in px */
  lineWidth?: number
  /** Strength of the peaks and surges, 0–2 */
  intensity?: number
  /** Whether a risen peak stays until it is released */
  hold?: boolean
  /** Selector for content that lines should keep clear of */
  clear?: string
  /** Fixes the terrain; a random one by default */
  seed?: number
}

export interface TopographyOrigin {
  x: number
  y: number
}

/**
 * - `rise`: a new peak grows under the target or origin, stays a while and wears down again
 * - `drift`: time runs ahead for a moment and the terrain turns into another one
 */
export type TopographyPreset = 'drift' | 'rise'

export interface TopographyBurst {
  preset?: TopographyPreset
  /** Colour of the whole map until the next trigger or change of `color` */
  color?: string
  /** Element the peak rises under */
  target?: Element | null
  /** Strength for this burst only, 0–2 */
  intensity?: number
  /** Keeps this peak until it is released; defaults to the options' hold */
  hold?: boolean
}

export interface Ink { rgb: number[], dark: boolean }

export interface Frame {
  ctx: CanvasRenderingContext2D
  land: Land
  ink: Ink
  dt: number
  dpr: number
  /** Eased towards the density option */
  levels: number
  width: number
  /** Speed of the drift, 0 for a still map */
  speed: number
  reduced: boolean
}

export interface Engine {
  /** Fragment shader that follows `LAND` */
  fragment: string
  /** Moves the engine's own parts on: `fast` when they need every frame, `slow` when half of them will do */
  advance?: (f: Frame) => 'fast' | 'slow' | undefined
  uniforms?: (f: Frame) => Record<string, number | number[]>
  /** `over` writes text, which needs a sharper canvas */
  text?: boolean
  /** Drawn in 2D on top of the lines, in px */
  over?: (f: Frame) => void
}

const STAY = 7
const MAX_PIXELS = 7_000_000
/** Most canvas px per layout px in the lighter version, for lines alone and with text */
const LIGHT_DENSITY = 1.5
const LIGHT_TEXT_DENSITY = 2
/** Least ms between two of its pictures, so a fast screen gets half of its frames */
const LIGHT_GAP = 12

let shared: View | undefined
function sharedView() {
  if (!shared || (!shared.ok && !shared.users) || shared.lost) shared = new View()
  return shared
}

/** Resolves any CSS colour (vars, oklch, …) to RGB 0–1 by painting it */
function resolve(host: Element, css: string): number[] | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c || !computed) return undefined
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? [r! / 255, g! / 255, b! / 255] : undefined
}

const luma = (c: number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!

/** Everything around the drawing: canvas, loop, colours and presets. The engine says how the land looks. */
export function useTopographyStage(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  options: MaybeRefOrGetter<TopographyOptions>,
  engine: Engine,
) {
  /** A peak or surge is under way */
  const active = ref(false)
  let land: Land | undefined
  let view: View | undefined
  let ink: Ink = { rgb: [1, 1, 1], dark: true }
  let tint: string | undefined
  let levels = 0
  let raf = 0
  let last = 0
  let calm = false
  let seen = false
  let reduced = false
  let shown = false
  let settling = 0
  let light = false
  let unwatch: (() => void) | undefined
  const stops: (() => void)[] = []

  const host = () => canvas.value?.parentElement ?? undefined
  const opt = () => toValue(options)
  const density = () => clamp(opt().density ?? 12, 2, 60)

  function paint() {
    const el = host()
    if (!el) return
    const rgb = resolve(el, tint ?? opt().color ?? 'currentColor') ?? [0.5, 0.5, 0.5]
    const bg = getComputedStyle(el).getPropertyValue('--ui-bg').trim() ? resolve(el, 'var(--ui-bg)') : undefined
    ink = { rgb, dark: bg ? luma(bg) < 0.5 : matchMedia('(prefers-color-scheme: dark)').matches }
  }

  /** Where the content sits that lines keep clear of; text counts by its lines, not by its block */
  function survey() {
    const el = host()
    if (!el || !land) return
    const zoom = scaleOf(canvas.value!)
    const from = rectOf(canvas.value!, zoom)
    const boxes: Box[] = []
    const range = document.createRange()
    for (const o of opt().clear ? el.querySelectorAll(opt().clear!) : []) {
      range.selectNodeContents(o)
      const r = rectOf(range, zoom)
      if (r.width && r.height) boxes.push({ x: r.left + r.width / 2 - from.left, y: r.top + r.height / 2 - from.top, hw: r.width / 2, hh: r.height / 2 })
    }
    land.setCalm(boxes)
  }

  function measure() {
    const cv = canvas.value
    if (!cv) return
    const { clientWidth: w, clientHeight: h } = cv
    if (!w || !h) return
    land ??= new Land(opt().seed ?? Math.random() * 1000)
    land.resize(w, h)
    survey()
    run()
  }

  /** Only when little moves, as the lines get another sharpness */
  function relevel() {
    light = levelOf(TOPOGRAPHY_SUPPORT) === 'lighter'
  }

  /** Has the frames timed while the map is drawn at full rate */
  function pace(full: boolean) {
    if (full) unwatch ??= watchPace()
    else unwatch = void unwatch?.()
  }

  function frame(cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D, dt: number) {
    const map = land!
    const o = opt()
    const goal = density()
    levels = reduced || !levels || Math.abs(goal - levels) < 0.01 ? goal : levels + (goal - levels) * (1 - Math.exp(-dt * 9))
    const speed = reduced ? 0 : Math.max(0, o.speed ?? 1)
    // Without a time step everything is at its place at once
    map.step(reduced ? 0 : dt, speed, levels)
    if (calm) relevel()
    const dpr = Math.min(densityOf(1, light ? engine.text ? LIGHT_TEXT_DENSITY : LIGHT_DENSITY : undefined), Math.sqrt(MAX_PIXELS / (map.w * map.h)))
    const cw = Math.round(map.w * dpr)
    const ch = Math.round(map.h * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    const f: Frame = { ctx, land: map, ink, dt, dpr, levels, width: Math.max(0.25, o.lineWidth ?? 1.25), speed, reduced }
    const moving = engine.advance?.(f)
    if (view?.lost) {
      view.leave()
      view = undefined
    }
    if (!view) {
      view = sharedView()
      view.users++
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const drawn = view.draw(ctx, map, engine.fragment, dpr, { uLevels: levels, uWidth: f.width, uDark: ink.dark ? 1 : 0, uInk: ink.rgb, ...engine.uniforms?.(f) })
    if (!drawn) ctx.clearRect(0, 0, cw, ch)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.strokeStyle = ctx.fillStyle = `rgb(${ink.rgb.map(v => Math.round(v * 255)).join(' ')})`
    if (!drawn) {
      ctx.globalAlpha = 0.75
      plainMap(ctx, map, levels, f.width)
      ctx.globalAlpha = 1
    }
    engine.over?.(f)
    if (!shown) {
      shown = true
      fade(700)
    }
    calm = moving !== 'fast' && !map.busy && levels === goal
    return !calm || !!moving
  }

  const fade = (ms: number) => canvas.value?.animate?.({ opacity: [0, 1] }, { duration: ms, easing: 'ease-out' })

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx || !land?.w || !seen || document.hidden) return pace(false)
    // The drift alone is slow enough for half the frames
    if ((calm && now - last < 30) || (light && now - last < LIGHT_GAP)) {
      raf = requestAnimationFrame(tick)
      return
    }
    const dt = clamp((now - last) / 1000, 0, 0.05)
    last = now
    const busy = frame(cv, ctx, dt)
    active.value = !reduced && (land.peaks.some(o => !o.held || Math.abs(o.up - o.goal) > 0.02) || performance.now() < settling)
    if (!reduced && (busy || active.value || (opt().speed ?? 1) > 0)) raf = requestAnimationFrame(tick)
    pace(!!raf && !calm)
  }

  function run() {
    calm = false
    if (raf || !seen || !land?.w) return
    relevel()
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }

  /** Out of sight the map waits and gives its pixels back */
  function rest() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    pace(false)
    view?.leave()
    view = undefined
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  onMounted(() => {
    const cv = canvas.value
    const el = host()
    if (!cv || !el) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const setMotion = () => {
      reduced = motion.matches
      run()
    }
    reduced = motion.matches
    motion.addEventListener('change', setMotion)
    paint()
    const sight = new IntersectionObserver((entries) => {
      seen = !!entries.at(-1)?.isIntersecting
      if (seen) measure()
      else rest()
    }, { rootMargin: '80px' })
    sight.observe(cv)
    const sizes = new ResizeObserver(() => seen && measure())
    sizes.observe(cv)
    const themes = new MutationObserver(() => {
      paint()
      run()
    })
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    document.addEventListener('visibilitychange', run)
    // Text takes its final width once the fonts are in
    document.fonts?.ready.then(() => canvas.value && seen && measure())
    stops.push(
      () => motion.removeEventListener('change', setMotion),
      () => sight.disconnect(),
      () => sizes.disconnect(),
      () => themes.disconnect(),
      () => document.removeEventListener('visibilitychange', run),
    )
  })

  watch(() => ({ ...opt() }), (now, old) => {
    if (now.color !== old.color) {
      tint = undefined
      paint()
    }
    if (now.seed !== old.seed) land = undefined
    if (now.seed !== old.seed || now.clear !== old.clear) return measure()
    run()
  }, { flush: 'post' })

  onBeforeUnmount(() => {
    for (const stop of stops) stop()
    rest()
    land = undefined
  })


  /** Fires a preset. `origin` is in client coordinates; without one or a target a peak finds an open spot. */
  function trigger(origin?: TopographyOrigin, burst: TopographyBurst = {}) {
    if (!canvas.value || !land?.w) return
    const { preset = 'rise', target } = burst
    const power = clamp(burst.intensity ?? opt().intensity ?? 1, 0, 2)
    if (!power) return
    if (burst.color !== tint) {
      tint = burst.color
      paint()
    }
    const zoom = scaleOf(canvas.value)
    const host = rectOf(canvas.value, zoom)
    const place = (p: { x: number, y: number }) => ({ x: p.x - host.left, y: p.y - host.top })
    const r = target && rectOf(target, zoom)
    const at = r ? place({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : origin ? place(pointOf(origin, zoom)) : preset === 'rise' ? land.open() : { x: land.w / 2, y: land.h / 2 }
    if (preset === 'rise') {
      // The peak is a little smaller than its target, so its rings come out from under it round
      const box = { ...at, hw: r ? r.width * 0.3 : 0, hh: r ? r.height * 0.3 : 0 }
      const peak = land.raise(target ?? `${Math.round(at.x / 40)} ${Math.round(at.y / 40)}`, box, r ? r.height / 2 : 0, power, STAY, !!(burst.hold ?? opt().hold))
      if (reduced) {
        // A still map simply becomes another one
        Object.assign(peak, { up: 1, speed: 0, held: true })
        fade(500)
      }
    }
    else if (reduced) return
    else land.hurry(power)
    if (!reduced) {
      settling = performance.now() + 1800
      active.value = true
    }
    run()
  }

  /** Lets held peaks wear down */
  function release() {
    for (const o of land?.peaks ?? []) {
      o.held = false
      o.stay = 0
      if (reduced) o.up = o.speed = 0
    }
    if (reduced && land?.peaks.length) fade(500)
    run()
  }

  return { trigger, release, active }
}
