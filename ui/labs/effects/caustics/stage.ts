import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { shade, type Bytes } from '../shades'
import { clipsOf, densityOf, pointOf, rectOf, scaleOf } from '../space'
import { getBench, resolve, type Bench, type Plate, type Rgb } from './bench'
import { CAUSTICS_SUPPORT } from './support'

/**
 * - `calm`: the light plays softly, then fades
 * - `bright`: the sun comes out: more light, sharper lines
 * - `ripple`: a drop falls at the origin and sends a ring through the water
 */
export type CausticsPreset = 'calm' | 'bright' | 'ripple'

export interface CausticsOptions {
  /** Any CSS colour for the water */
  color?: string
  /** Strength of the light, 0–2 */
  intensity?: number
  /** Repeats the same water */
  seed?: number
  /** Pace of the water, 1 is calm */
  speed?: number
  /** Size of the pattern */
  scale?: number
  /** Room in px around the element for the light */
  spread?: number
  /** Keeps playing until it is released */
  hold?: boolean
}

export interface CausticsOrigin { x: number, y: number }

export interface CausticsBurst {
  preset?: CausticsPreset
  /** Colour for this burst only */
  color?: string
  /** Strength for this burst only, 0–2 */
  intensity?: number
  /** Another element inside the wrapper to light */
  target?: HTMLElement
}

export interface Box { x: number, y: number, w: number, h: number }
/** The element on the canvas, with its corner radius */
export interface Body extends Box { r: number }
export interface Ring { x: number, y: number, age: number }

/** The water on one element. Positions are in layout px on the canvas. */
export interface Water {
  el: HTMLElement
  box: Body
  dark: boolean
  /** The water's colour as light, and as a tint of the surface */
  glow: Rgb
  tint: Rgb
  css: string | undefined
  power: number | undefined
  time: number
  /** How far the light is up, and how far it is from calm to bright, 0–1 */
  level: number
  bright: number
  wish: number
  held: boolean
  /** Seconds before it fades */
  left: number
  /** From the element's top left corner */
  rings: Ring[]
  /** Lines of text, where the light holds back: x, y, w, h on the canvas each */
  text: Float32Array
  plate: Plate | undefined
}

export interface Shot {
  bench: Bench
  water: Water
  options: Required<CausticsOptions>
  /** The part of the canvas to draw, and its px per layout px */
  area: Box
  density: number
  /** The canvas, and the width of the fade along each side: left, top, right, bottom */
  size: { w: number, h: number }
  fades: [number, number, number, number]
  /** Draws the lighter version */
  light: boolean
}

export interface Engine {
  color: string
  spread: number
  /** Seconds a ring needs to die down */
  life: number
  /** Whether the light falls on the page round the element instead of on the element */
  beside?: boolean
  /** Room for the light around a box of this size: left, top, right, bottom */
  room: (box: Body, spread: number) => [number, number, number, number]
  /** Renders the light into the bench's canvas; `size` px of its lower left corner are used */
  draw: (shot: Shot) => { w: number, h: number }
  /** Where the light through a point of the element lands and how much is left of it, for the still picture without WebGL */
  land: (water: Water, options: Required<CausticsOptions>) => (x: number, y: number) => [number, number, number]
}

const PLAY = 7
const RISE = 0.9
const FALL = 1.6
const LIMIT = 4
const PIXELS = 420_000
const LIGHT_PIXELS = 260_000
/** Lines of text the light spares */
export const LINES = 12

const isLight = () => levelOf(CAUSTICS_SUPPORT) === 'lighter'

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))

/** Repeatable random numbers */
export function dice(seed: number) {
  let s = Math.imul(seed + 1, 0x9E3779B1) >>> 0
  return () => {
    s = (s + 0x6D2B79F5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

/** Whether what lies under an element is dark, whatever the theme */
function onDark(from: Element) {
  for (let el: Element | null = from; el; el = el.parentElement) {
    const paint = resolve(el, getComputedStyle(el).backgroundColor)
    if (paint && paint[3] > 0.5) return 0.2126 * paint[0] + 0.7152 * paint[1] + 0.0722 * paint[2] < 0.45
  }
  const page = resolve(from, 'var(--ui-bg, Canvas)')
  return !!page && 0.2126 * page[0] + 0.7152 * page[1] + 0.0722 * page[2] < 0.45
}

/** Finds the lines of text in an element, relative to a point */
function findText(el: HTMLElement, zoom: number, x: number, y: number, into: Float32Array) {
  into.fill(0)
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let n = 0
  let px = 0
  for (let node = walk.nextNode(); node && n < LINES; node = walk.nextNode()) {
    if (!node.nodeValue?.trim()) continue
    range.selectNodeContents(node)
    for (const rect of range.getClientRects()) {
      // Leaves out text that is only there for screen readers
      if (rect.width < 4 * zoom || rect.height < 4 * zoom || n >= LINES) continue
      const line = [rect.left / zoom - x, rect.top / zoom - y, rect.width / zoom, rect.height / zoom] as const
      const at = n * 4
      if (n && Math.abs(into[at - 3]! + into[at - 1]! / 2 - line[1] - line[3] / 2) < 6 && line[0] - px < 24) {
        into[at - 2] = line[0] + line[2] - into[at - 4]!
      }
      else {
        into.set(line, at)
        n++
      }
      px = line[0] + line[2]
    }
  }
}

/** The canvas, the loop, the colours and the timing; the engine only draws the light */
export function useCausticsStage(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<CausticsOptions>,
  engine: Engine,
) {
  const active = ref(false)
  const waters: Water[] = []
  const size = { w: 0, h: 0 }
  let fades: Shot['fades'] = [0, 0, 0, 0]
  let density = 1
  let light = false
  let unwatch: (() => void) | undefined
  let zoom = 1
  let placed = ''
  let checked = 0
  let raf = 0
  let last = 0
  let seen = true
  let reduced = false
  let bench: Bench | undefined
  let still: ReturnType<typeof setTimeout> | undefined
  let theme: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: IntersectionObserver | undefined

  /** The version never changes under a ring, where a jump would show */
  function choose() {
    if (!waters.some(w => w.rings.length)) light = isLight()
  }

  /** Times the frames while the light changes fast, not while the water is calm */
  function pace(on: boolean) {
    if (on) unwatch ??= watchPace()
    else {
      unwatch?.()
      unwatch = undefined
    }
  }

  function settings(): Required<CausticsOptions> {
    const o = toValue(options)
    return {
      color: o.color ?? engine.color,
      intensity: clamp(o.intensity ?? 1, 0, 2),
      seed: o.seed ?? 1,
      speed: Math.max(0, o.speed ?? 1),
      scale: clamp(o.scale ?? 1, 0.3, 4),
      spread: Math.max(0, o.spread ?? engine.spread),
      hold: !!o.hold,
    }
  }

  /** Lays the canvas over the room the light needs, never past what clips it, so it can't widen the page */
  function place(cv: HTMLCanvasElement) {
    const parent = cv.parentElement!
    zoom = scaleOf(parent)
    const host = rectOf(parent, zoom)
    const { spread } = settings()
    let [l, t, r, b] = [0, 0, host.width, host.height]
    for (const w of waters) {
      const rect = rectOf(w.el, zoom)
      const radius = getComputedStyle(w.el).borderTopLeftRadius
      const half = Math.min(rect.width, rect.height) / 2
      const corner = Math.min(half, (parseFloat(radius) || 0) * (radius.endsWith('%') ? half / 50 : 1))
      w.box = { x: rect.left - host.left, y: rect.top - host.top, w: rect.width, h: rect.height, r: corner }
      const room = engine.room(w.box, spread)
      l = Math.min(l, w.box.x - room[0])
      t = Math.min(t, w.box.y - room[1])
      r = Math.max(r, w.box.x + rect.width + room[2])
      b = Math.max(b, w.box.y + rect.height + room[3])
    }
    const soft = (gap: number) => clamp(gap * 0.6, 0, 64)
    fades = [0, 0, 0, 0]
    const cutX = (left: number, right: number) => {
      if (left - host.left > l) [l, fades[0]] = [left - host.left, soft(host.left - left)]
      if (right - host.left < r) [r, fades[2]] = [right - host.left, soft(right - host.right)]
    }
    const cutY = (top: number, bottom: number) => {
      if (top - host.top > t) [t, fades[1]] = [top - host.top, soft(host.top - top)]
      if (bottom - host.top < b) [b, fades[3]] = [bottom - host.top, soft(bottom - host.bottom)]
    }
    const page = rectOf(document.documentElement, zoom)
    if (l < 0 || r > host.width) cutX(page.left, page.right)
    if (t < 0 || b > host.height) cutY(page.top, Math.max(page.bottom, innerHeight / zoom))
    for (const { el, x, y } of clipsOf(parent)) {
      const rect = rectOf(el, zoom)
      if (x) cutX(rect.left, rect.right)
      if (y) cutY(rect.top, rect.bottom)
    }
    size.w = Math.max(1, r - l)
    size.h = Math.max(1, b - t)
    for (const w of waters) {
      w.box.x -= l
      w.box.y -= t
      if (!engine.beside) findText(w.el, zoom, host.left + l, host.top + t, w.text)
    }
    // Light is soft, so it needs fewer px than the screen has
    const most = light ? 1.25 : 1.5
    density = Math.min(densityOf(zoom, most), most, Math.sqrt((light ? LIGHT_PIXELS : PIXELS) / (size.w * size.h)))
    const cw = Math.max(1, Math.round(size.w * density))
    const ch = Math.max(1, Math.round(size.h * density))
    if (cv.width !== cw) cv.width = cw
    if (cv.height !== ch) cv.height = ch
    Object.assign(cv.style, { left: `${l}px`, top: `${t}px`, width: `${size.w}px`, height: `${size.h}px` })
  }

  /** Changes whenever the canvas has to be laid out again */
  function layout(cv: HTMLCanvasElement) {
    const k = scaleOf(cv.parentElement!)
    const host = rectOf(cv.parentElement!, k)
    let key = `${k.toFixed(3)} ${window.devicePixelRatio} ${host.width} ${host.height}`
    for (const w of waters) {
      const r = rectOf(w.el, k)
      key += ` ${w.el.textContent?.length} ${(r.left - host.left).toFixed(1)} ${(r.top - host.top).toFixed(1)} ${r.width.toFixed(1)} ${r.height.toFixed(1)}`
    }
    for (const { el } of clipsOf(cv.parentElement!)) key += ` ${el.clientWidth} ${el.clientHeight}`
    return key
  }

  function paint(w: Water, css: string) {
    const host = canvas.value!.parentElement!
    const from = engine.beside ? host.parentElement ?? host : w.el
    const base = resolve(host, css) ?? resolve(host, engine.color)!
    const plain = base.slice(0, 3).map(v => Math.round(v * 255)) as Bytes
    const tone = (l: (l: number) => number, c: (c: number) => number) => shade(plain, l, c).map(v => v / 255) as Rgb
    w.dark = onDark(from)
    w.glow = tone(l => Math.max(l, 0.8), c => Math.min(c, 0.13))
    w.tint = tone(() => 0.8, c => Math.min(c, 0.115))
  }

  /** Without WebGL: the same rays, counted once per point on a small picture */
  function sketch(ctx: CanvasRenderingContext2D, w: Water) {
    const o = settings()
    const cols = Math.min(220, Math.round(size.w / 2))
    const k = cols / size.w
    const rows = Math.max(1, Math.round(size.h * k))
    const sum = new Float32Array(cols * rows)
    const land = engine.land(w, o)
    const pad = engine.beside ? 0 : 40
    const step = 0.5 / k
    for (let y = -pad; y < w.box.h + pad; y += step) {
      for (let x = -pad; x < w.box.w + pad; x += step) {
        const [px, py, left] = land(x, y)
        const fx = (px + w.box.x) * k - 0.5
        const fy = (py + w.box.y) * k - 0.5
        const ix = Math.floor(fx)
        const iy = Math.floor(fy)
        for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
          if (ix + cx < 0 || iy + cy < 0 || ix + cx >= cols || iy + cy >= rows) continue
          sum[(iy + cy) * cols + ix + cx]! += 0.25 * left * (cx ? fx - ix : 1 - fx + ix) * (cy ? fy - iy : 1 - fy + iy)
        }
      }
    }
    const cv = document.createElement('canvas')
    cv.width = cols
    cv.height = rows
    const small = cv.getContext('2d')!
    const img = small.createImageData(cols, rows)
    const c = w.dark ? w.glow : w.tint
    for (let i = 0; i < sum.length; i++) {
      const light = 1 - Math.exp(-sum[i]! * 0.8)
      const a = w.dark || engine.beside ? light * 0.4 : (1 - light) * 0.5
      img.data.set([c[0] * 255, c[1] * 255, c[2] * 255, a * o.intensity * 255], i * 4)
    }
    small.putImageData(img, 0, 0)
    ctx.save()
    if (!engine.beside) {
      ctx.beginPath()
      ctx.roundRect(w.box.x, w.box.y, w.box.w, w.box.h, w.box.r)
      ctx.clip()
    }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(cv, 0, 0, size.w, size.h)
    ctx.restore()
  }

  function render(ctx: CanvasRenderingContext2D) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.setTransform(density, 0, 0, density, 0, 0)
    const o = settings()
    for (const w of waters) {
      if (w.box.w < 1 || w.box.h < 1) continue
      if (!bench?.ok) {
        ctx.globalAlpha = w.level
        sketch(ctx, w)
        ctx.globalAlpha = 1
        continue
      }
      const room = engine.room(w.box, o.spread)
      const x = Math.max(0, Math.floor(w.box.x - room[0]))
      const y = Math.max(0, Math.floor(w.box.y - room[1]))
      const area = {
        x, y,
        w: Math.min(size.w, Math.ceil(w.box.x + w.box.w + room[2])) - x,
        h: Math.min(size.h, Math.ceil(w.box.y + w.box.h + room[3])) - y,
      }
      if (area.w < 1 || area.h < 1) continue
      const part = engine.draw({ bench, water: w, options: { ...o, intensity: w.power ?? o.intensity }, area, density, size, fades, light })
      ctx.drawImage(bench.cv, 0, bench.cv.height - part.h, part.w, part.h, area.x, area.y, area.w, area.h)
    }
  }

  function frame(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv?.parentElement || !ctx) return stop()
    if (bench?.lost) return refresh()
    const busy = waters.some(w => w.rings.length || w.level < 1 || Math.abs(w.wish - w.bright) > 0.01)
    pace(busy)
    // Calm water looks the same at 30 frames a second, and a ring needs no more than 60
    if (now - last < (busy ? light ? 13 : 10 : 28)) return next()
    const dt = clamp((now - last) / 1000, 0, 0.05)
    last = now
    if (now - checked > 300) {
      checked = now
      if (layout(cv) !== placed || (!busy && light !== isLight())) return refresh()
    }
    const { speed } = settings()
    for (let i = waters.length - 1; i >= 0; i--) {
      const w = waters[i]!
      w.time += dt * speed
      if (!w.held) w.left -= dt
      w.level = clamp(w.level + (w.left > 0 ? dt / RISE : -dt / FALL))
      w.bright += (w.wish - w.bright) * (1 - Math.exp(-dt * 2.4))
      for (const ring of w.rings) ring.age += dt
      while (w.rings[0] && w.rings[0].age > engine.life) w.rings.shift()
      if (w.left <= 0 && !w.level) drop(i)
    }
    if (!waters.length) return stop()
    render(ctx)
    next()
  }

  function drop(i: number) {
    const [w] = waters.splice(i, 1)
    if (w) {
      sizes?.unobserve(w.el)
      w.plate?.free()
    }
  }

  function next() {
    // A lost context gets one more frame, which takes a new one
    if (!raf && seen && !reduced && (bench?.ok || bench?.lost)) raf = requestAnimationFrame(frame)
  }

  /** Measures, takes the colours again and draws */
  function refresh() {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv?.parentElement || !ctx || !waters.length) return
    if (bench && !bench.ok && bench.lost) {
      bench = getBench()
      bench.users++
      for (const w of waters) w.plate = undefined
      // There is no loop without one, so what isn't held needs another end
      if (!bench.ok && !waters.some(w => w.held)) still = setTimeout(leave, PLAY * 1000)
    }
    choose()
    placed = layout(cv)
    place(cv)
    const { color } = settings()
    for (const w of waters) paint(w, w.css ?? color)
    if (!engine.beside) cv.style.mixBlendMode = waters.every(w => w.dark) ? 'screen' : 'multiply'
    render(ctx)
    next()
  }

  function watchPage(cv: HTMLCanvasElement) {
    theme = new MutationObserver(refresh)
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    sizes = new ResizeObserver(refresh)
    sizes.observe(cv.parentElement!)
    sight = new IntersectionObserver(([entry]) => {
      seen = !!entry?.isIntersecting
      if (seen) {
        last = performance.now()
        next()
      }
      else if (waters.some(w => w.held)) {
        cancelAnimationFrame(raf)
        raf = 0
        pace(false)
      }
      else stop()
    }, { rootMargin: `${engine.beside ? engine.spread : 0}px` })
    sight.observe(cv.parentElement!)
  }

  function stop() {
    cancelAnimationFrame(raf)
    clearTimeout(still)
    raf = 0
    pace(false)
    theme?.disconnect()
    sizes?.disconnect()
    sight?.disconnect()
    theme = sizes = sight = undefined
    seen = true
    while (waters.length) drop(waters.length - 1)
    bench?.leave()
    bench = undefined
    active.value = false
    const cv = canvas.value
    // Release the backing store while idle
    if (cv) {
      cv.width = cv.height = 0
      cv.style.width = cv.style.height = '0px'
    }
  }

  /** Fades the still picture out */
  function leave() {
    clearTimeout(still)
    const cv = canvas.value
    if (!cv) return stop()
    cv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400 }).onfinish = () => waters.some(w => w.held) || stop()
  }

  /** Fires a preset. `origin` is in client coordinates; a ripple starts there. */
  function trigger(origin?: CausticsOrigin, burst: CausticsBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv?.parentElement || !el) return
    const o = settings()
    const preset = burst.preset ?? 'calm'
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    choose()
    if (!bench) {
      bench = getBench()
      bench.users++
    }
    let w = waters.find(v => v.el === el)
    const fresh = !w
    if (!w) {
      w = {
        el, box: { x: 0, y: 0, w: 0, h: 0, r: 0 }, dark: false, glow: [1, 1, 1], tint: [1, 1, 1], css: undefined, power: undefined,
        time: 0, level: 0, bright: 0, wish: 0, held: false, left: 0, rings: [], text: new Float32Array(LINES * 4), plate: undefined,
      }
      waters.push(w)
      sizes?.observe(el)
    }
    w.css = burst.color
    w.power = burst.intensity === undefined ? undefined : clamp(burst.intensity, 0, 2)
    w.held = o.hold
    if (preset !== 'ripple') w.wish = preset === 'bright' ? 1 : 0
    w.left = Math.max(w.left, preset === 'ripple' ? engine.life : PLAY)
    if (preset === 'ripple' && !reduced) {
      zoom = scaleOf(cv.parentElement)
      const rect = rectOf(el, zoom)
      const at = origin && pointOf(origin, zoom)
      w.rings.push({
        x: at ? clamp(at.x - rect.left, 0, rect.width) : rect.width * 0.36,
        y: at ? clamp(at.y - rect.top, 0, rect.height) : rect.height * 0.34,
        age: 0,
      })
      if (w.rings.length > LIMIT) w.rings.shift()
    }
    if (!active.value) {
      active.value = true
      last = checked = performance.now()
      watchPage(cv)
    }
    if (reduced || !bench.ok) {
      w.level = 1
      w.bright = w.wish
      clearTimeout(still)
      cv.getAnimations().forEach(a => a.cancel())
      if (fresh) cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 })
      if (!w.held) still = setTimeout(leave, PLAY * 1000)
    }
    refresh()
  }

  /** Lets the light fade */
  function release() {
    for (const w of waters) Object.assign(w, { held: false, left: 0 })
    if (!waters.length) return
    if (reduced || !bench?.ok) leave()
    else if (seen) next()
    else stop()
  }

  onBeforeUnmount(stop)

  return { trigger, release, refresh, stop, active }
}
