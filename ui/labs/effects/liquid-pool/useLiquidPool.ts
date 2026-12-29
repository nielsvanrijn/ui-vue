import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { addTicker } from '../../../motion'
import { createClips, densityOf, openPart, pointOf, rectOf, scaleOf } from '../space'
import { light, LIQUIDS, liquidFrom, plain, resolve, type LiquidName, type Metal } from './liquids'
import { clamp, lerp, smooth, TAU } from './math'
import { joinStudio, LINES, SWELLS, type Kept, type Studio } from './metal'
import { Pool, type Basin, type Flow } from './pool'
import { LIQUID_POOL_SUPPORT } from './support'

/**
 * - `calm`: fills in about a second, then its reflections drift slowly
 * - `light`: twice as fast with small waves, and a still picture afterwards; for frequent use
 * - `grand`: slower, from more puddles, with higher waves
 */
export type LiquidPoolPreset = 'calm' | 'light' | 'grand'

export interface LiquidPoolOptions {
  filled?: boolean
  /** 0–1: a pool with a level surface along the bottom, instead of `filled` */
  level?: number
  /** 0–1 from the left: where liquid runs in or out when the level changes */
  inlet?: number
  liquid?: LiquidName
  color?: string
  colors?: [string, string]
  preset?: LiquidPoolPreset
  /** Strength of relief and waves, 0–2 */
  intensity?: number
  /** Speed of the drifting reflections: 1 is slow, 0 stands still */
  drift?: number
  seed?: number
  disabled?: boolean
}

export interface LiquidPoolOrigin { x: number, y: number }

const PRESETS: Record<LiquidPoolPreset, Flow & { relief: number, drifts: boolean }> = {
  calm: { time: 0.95, puddles: 1, waves: 1, relief: 1, drifts: true },
  light: { time: 0.44, puddles: 0.4, waves: 0.6, relief: 0.85, drifts: false },
  grand: { time: 1.6, puddles: 1.8, waves: 1.5, relief: 1.2, drifts: true },
}
/** Room in px around the control for the shadow */
const PAD = 9
const BLEND = 0.45
/**
 * The full and the lighter version: most canvas px per layout px, least ms between two pictures, and pictures per
 * second at rest, where the reflections only creep, and on a small control by less
 */
const FULL = { density: 2, gap: 5, rest: 30, small: 20 }
const LIGHT = { density: 1.4, gap: 12, rest: 20, small: 15 }

interface Look extends Metal { ink: 'dark' | 'light' }
interface Parts {
  /** Wraps the control; the canvas and the copy are placed in it */
  root: Ref<HTMLElement | null | undefined>
  canvas: Ref<HTMLCanvasElement | null | undefined>
  /** The content as it looks on the liquid, cut to the pool's outline */
  copy: Ref<HTMLElement | null | undefined>
  target: () => HTMLElement | null | undefined
}

/** The last press anywhere, so a pool can draw back towards what was pressed instead of it */
let pressed: (LiquidPoolOrigin & { at: number, el: EventTarget | null }) | undefined
let listeners = 0
const note = (e: PointerEvent) => {
  pressed = { x: e.clientX, y: e.clientY, at: performance.now(), el: e.target }
}
const forget = () => {
  pressed = undefined
}

/** Half waves across and down that suit a control */
const halvesOf = (w: number, h: number): [number, number] => [Math.max(1, Math.round(w / 150)), Math.round(h / 150)]

/** Slow standing waves that fit the control, so they meet its sides at rest; the shader knows their order */
function swell(into: Float32Array, w: number, h: number, time: number, turn: number) {
  const [across, down] = halvesOf(w, h)
  const kinds = [[across, 0, 0.13], [0, Math.max(1, down), 0.11], [across + 1, down, 0.1], [across, down + 1, 0.08], [across + 2, 1, 0.06]] as const
  kinds.forEach(([i, j, steep], k) => {
    const kx = Math.PI * i / w
    const ky = Math.PI * j / h
    const now = steep / Math.hypot(kx, ky) * Math.cos(turn * TAU + k * 1.7 + time * (0.21 + k * 0.05))
    into.set([kx * now, ky * now], k * 2)
  })
}

/** Liquid metal that wells up in a control, fills it and drains away again. See `LiquidPool.vue` for a wrapper. */
export function useLiquidPool({ root, canvas, copy, target }: Parts, options: MaybeRefOrGetter<LiquidPoolOptions> = {}, onDone?: (filled: boolean) => void) {
  /** From a change until the liquid is at rest */
  const active = ref(false)
  /** The background for the pool where WebGL is missing */
  const fallback = ref<string>()
  const clips = createClips()
  const swells = new Float32Array(SWELLS * 2)
  const text = new Float32Array(LINES * 4)
  let studio: Studio | undefined
  let sheet: WebGLTexture | undefined
  let stale = true
  let pool: Pool | undefined
  let theme: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: IntersectionObserver | undefined
  let query: MediaQueryList | undefined
  let seen = false
  let raf = 0
  let resting: (() => void) | undefined
  let rate = 0
  const kept: Kept = { w: 0, h: 0, key: '', next: '' }
  /** Counts the changes of the field and the text */
  let stamp = 0
  /** Last written styles */
  let placed = ''
  let inked = ''
  let cut = ''
  let cutFrom = ''
  let shows = false
  let last = 0
  let zoom = 1
  let dark = false
  let time = 0
  /** Speed the drift has now, on its way to the one asked for */
  let pace = 1
  let turn = 0
  let flash = 0
  let look: Look | undefined
  let old: Look | undefined
  let blend = 1
  /** Text boxes have to be measured again */
  let moved = true
  let waiting = false
  /** A level was asked for while the pool still spreads or drains */
  let later = false
  let version = FULL
  let unwatch: (() => void) | undefined
  /** The control's place in the root */
  let left = 0
  let top = 0

  const preset = () => PRESETS[toValue(options).preset ?? 'calm']
  const power = () => clamp(toValue(options).intensity ?? 1, 0, 2)
  const share = () => {
    const { level, filled } = toValue(options)
    return level === undefined ? filled ? 1 : 0 : clamp(level)
  }
  const still = () => !!query?.matches
  const drift = () => Math.max(0, toValue(options).drift ?? 1)
  const flow = (): Flow => ({ ...preset(), waves: preset().waves * power() })

  function measure(host: HTMLElement, el: HTMLElement) {
    zoom = scaleOf(host)
    const box = rectOf(el, zoom)
    const from = rectOf(host, zoom)
    left = box.left - from.left - host.clientLeft
    top = box.top - from.top - host.clientTop
    const css = getComputedStyle(el)
    const most = Math.min(box.width, box.height) / 2
    const corner = (v: string) => Math.min(most, (parseFloat(v) || 0) * (v.includes('%') ? box.width / 100 : 1))
    const basin: Basin = { w: box.width, h: box.height, r: [corner(css.borderTopLeftRadius), corner(css.borderTopRightRadius), corner(css.borderBottomRightRadius), corner(css.borderBottomLeftRadius)] }
    const was = pool?.basin
    if (was && Math.abs(was.w - basin.w) < 0.5 && Math.abs(was.h - basin.h) < 0.5 && was.r.every((r, i) => Math.abs(r - basin.r[i]!) < 0.5)) return
    pool = undefined
    if (basin.w < 4 || basin.h < 4) return
    studio?.drop(sheet)
    sheet = undefined
    const { seed, level } = toValue(options)
    pool = new Pool(basin, seed ?? Math.random() * 2 ** 31, version === LIGHT)
    pool.set(share(), level !== undefined)
    stale = moved = true
  }

  /** Another grid and sharpness for a slow device, but never while something moves */
  function relevel() {
    if (busy()) return
    const now = levelOf(LIQUID_POOL_SUPPORT) === 'lighter' ? LIGHT : FULL
    if (now === version) return
    version = now
    if (!pool) return
    const old = pool
    pool = new Pool(old.basin, toValue(options).seed ?? Math.random() * 2 ** 31, version === LIGHT)
    pool.take(old)
    studio?.drop(sheet)
    sheet = undefined
    stale = true
  }

  /** Where text and icons lie on the liquid, so the metal can be calm there */
  function read() {
    moved = false
    stamp++
    text.fill(0)
    const over = copy.value
    const el = target()
    if (!over || !el) return
    const origin = rectOf(el, zoom)
    let n = 0
    const add = (r: DOMRect) => {
      if (n < LINES && r.width > 1 && r.height > 1) text.set([r.left / zoom - origin.left, r.top / zoom - origin.top, r.width / zoom, r.height / zoom], n++ * 4)
    }
    const walker = document.createTreeWalker(over, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    while (walker.nextNode() && n < LINES) {
      if (!walker.currentNode.nodeValue?.trim()) continue
      range.selectNodeContents(walker.currentNode)
      for (const r of range.getClientRects()) add(r)
    }
    for (const icon of over.querySelectorAll('.iconify, svg')) add(icon.getBoundingClientRect())
  }

  function mix(): Look {
    const to = look!
    if (!old || blend >= 1) return to
    const k = smooth(0, 1, blend)
    const each = (a: Metal['base'], b: Metal['base']) => a.map((v, i) => lerp(v, b[i]!, k)) as Metal['base']
    // Text and the ground under it change over together, half way
    return { base: each(old.base, to.base), upper: each(old.upper, to.upper), lower: each(old.lower, to.lower), film: lerp(old.film, to.film, k), gain: lerp(old.gain, to.gain, k), ink: k < 0.5 ? old.ink : to.ink }
  }

  function restyle() {
    const host = root.value
    if (!host) return
    const { liquid = 'mercury', color, colors } = toValue(options)
    const own = colors?.length ? colors : color ? [color] : undefined
    const next = (own && liquidFrom(host, own)) ?? LIQUIDS.find(l => l.name === liquid) ?? LIQUIDS[0]!
    // What it lies on is the control itself, or the page where that is see-through
    const ground = getComputedStyle(target() ?? host).backgroundColor
    const bg = (/^rgba\(.*, 0(\.\d+)?\)$|\/ 0/.test(ground) ? undefined : resolve(host, ground)) ?? resolve(host, 'var(--ui-bg)')
    dark = bg ? light(bg) < 0.4 : matchMedia('(prefers-color-scheme: dark)').matches
    if (look && look.base.join() === next.base.join() && look.upper.join() === next.upper.join() && look.lower.join() === next.lower.join()) return
    old = look && mix()
    look = next
    blend = old && !still() && seen ? 0 : 1
  }

  function hide() {
    const cv = canvas.value
    // Release the backing store while there is nothing to show
    if (cv?.width) cv.width = cv.height = 0
    studio?.forget(kept)
    if (copy.value && shows) copy.value.style.visibility = 'hidden'
    shows = false
  }

  function draw() {
    const cv = canvas.value
    const over = copy.value
    const host = root.value
    relevel()
    if (!cv || !over || !host || !pool || !look) return
    if (!pool.have && !pool.moving) return hide()
    if (moved) read()
    const { basin } = pool
    const now = mix()
    if (now.ink !== inked) host.style.setProperty('--lpl-ink', (inked = now.ink) === 'dark' ? '#0a0a0a' : '#fff')
    // The copy covers what lies under the liquid and nothing beside it
    const from = `${left} ${top}`
    if (stale || !cut || from !== cutFrom) {
      const path = pool.have >= 1 ? 'none' : `path("${pool.outline(left, top) || 'M0 0'}")`
      if (path !== cut) over.style.clipPath = cut = path
      cutFrom = from
    }
    if (!shows) over.style.visibility = 'visible'
    shows = true

    if (studio?.lost) {
      studio.leave()
      studio = joinStudio()
      sheet = undefined
    }
    const ctx = studio?.ok ? cv.getContext('2d') : undefined
    if (!studio || !ctx) {
      fallback.value = plain(now, now.ink)
      for (const [key, value] of [['x', left], ['y', top], ['w', basin.w], ['h', basin.h]] as const) over.style.setProperty(`--lpl-${key}`, `${value}px`)
      over.style.setProperty('--lpl-r', basin.r.map(r => `${r}px`).join(' '))
      return
    }
    fallback.value = undefined
    const box = rectOf(target()!, zoom)
    const [l, t, r, b] = openPart(new DOMRect(box.left - PAD, box.top - PAD, basin.w + PAD * 2, basin.h + PAD * 2), clips.of(cv), zoom)
    const x = Math.floor(l) - PAD
    const y = Math.floor(t) - PAD
    const w = Math.max(1, Math.ceil(r - l))
    const h = Math.max(1, Math.ceil(b - t))
    const density = densityOf(zoom, version.density)
    const cw = Math.round(w * density)
    const ch = Math.round(h * density)
    if (cv.width !== cw) cv.width = cw
    if (cv.height !== ch) cv.height = ch
    const place = `${left + x}px ${top + y}px ${w}px ${h}px`
    if (place !== placed) {
      placed = place
      const [px, py, width, height] = place.split(' ')
      Object.assign(cv.style, { left: px, top: py, width, height })
    }
    swell(swells, basin.w, basin.h, time, turn)
    if (stale) stamp++
    sheet = studio.sheet(pool, sheet, stale)
    stale = false
    studio.draw({
      ctx, x, y, w, h, density, pool, metal: now, ink: now.ink === 'dark' ? 1 : 0, dark,
      relief: preset().relief * power(), sway: time * 0.23 + turn * 6, flash,
      swells, halves: halvesOf(basin.w, basin.h), text, still: !pool.moving, stamp,
    }, sheet, kept)
  }

  const busy = () => !!pool?.moving || blend < 1 || flash > 0

  function frame(now: number) {
    raf = 0
    if (now - last < version.gap) return next()
    const dt = clamp((now - last) / 1000, 0, busy() ? 0.034 : 0.1)
    last = now
    pace += (drift() - pace) * (1 - Math.exp(-dt * 4))
    if (Math.abs(drift() - pace) < 0.01) pace = drift()
    time += dt * pace
    if (blend < 1) blend = Math.min(1, blend + dt / BLEND)
    if (flash) flash = Math.max(0, flash - dt * 1.6)
    if (pool?.moving) {
      pool.step(dt)
      stale = true
    }
    if (later && !pool?.between) run()
    draw()
    arrive()
    if (active.value && !busy()) active.value = false
    next()
  }

  function next() {
    const goes = seen && !!pool
    const drifts = goes && preset().drifts && power() > 0 && (drift() > 0 || pace > 0) && !toValue(options).disabled && !still() && !!(studio?.ok || studio?.lost) && pool!.have > 0
    const slow = Math.max(drift(), pace) <= 1.5
    const small = goes && pool!.basin.h <= 100 && slow
    const fps = !goes || busy() || !drifts ? 0 : small ? version.small : slow ? version.rest : FULL.rest
    if (fps !== rate) {
      resting?.()
      resting = fps ? addTicker((_, now) => raf || frame(now), fps) : undefined
      rate = fps
    }
    if (goes && busy()) {
      unwatch ??= watchPace()
      if (!raf) raf = requestAnimationFrame(frame)
    }
    else unwatch = void unwatch?.()
  }

  /** Draws now, and goes on for as long as something moves */
  function wake() {
    const host = root.value
    const el = target()
    if (!host || !el || !seen) return
    relevel()
    measure(host, el)
    if (!raf) last = performance.now()
    draw()
    next()
  }

  /** From client coordinates to px in the control, and whether it lies in there */
  function local(at: LiquidPoolOrigin) {
    const box = rectOf(target()!, zoom)
    const p = pointOf(at, zoom)
    const x = p.x - box.left
    const y = p.y - box.top
    return { x: clamp(x, 0, box.width), y: clamp(y, 0, box.height), inside: x >= 0 && y >= 0 && x <= box.width && y <= box.height }
  }

  /** The place of a change: the given one, or that of a press just before it */
  function place(origin?: LiquidPoolOrigin) {
    if (origin) return local(origin)
    if (pressed && performance.now() - pressed.at < 800) return local(pressed)
    return undefined
  }

  /** Reports once when the control is covered, or dry again */
  function arrive() {
    const now = share()
    if (!waiting || !pool || toValue(options).level !== undefined || pool.have !== now) return
    waiting = false
    onDone?.(!!now)
  }

  /** Lets the pool run to what the options ask for */
  function run(origin?: LiquidPoolOrigin) {
    const host = root.value
    const el = target()
    if (!host || !el || !query) return
    const { level, inlet } = toValue(options)
    waiting = true
    later = false
    if (!seen) {
      pool?.set(share(), level !== undefined)
      stale = true
      return arrive()
    }
    relevel()
    measure(host, el)
    if (!pool) return
    const { w, h } = pool.basin
    active.value = true
    if (still()) {
      pool.set(share(), level !== undefined)
      flash = 0.35
      stale = true
      wake()
      return arrive()
    }
    const at = place(origin)
    if (level !== undefined && pool.between) later = true
    else if (level !== undefined) pool.pourTo(clamp(level), inlet === undefined ? at?.inside ? at.x : undefined : clamp(inlet) * w, flow())
    else if (share()) pool.fill(at?.inside || origin ? at!.x : w / 2, at?.inside || origin ? at!.y : h / 2, flow())
    else pool.drain(at?.x ?? w / 2, at?.y ?? h / 2, flow())
    wake()
  }

  /** Pushes the surface in, where there is liquid */
  function poke(origin?: LiquidPoolOrigin, force = 1) {
    if (!pool || !seen || !pool.have || toValue(options).disabled) return
    relevel()
    const at = origin ? local(origin) : { x: pool.basin.w / 2, y: pool.basin.h / 2 }
    if (!pool.covers(at.x, at.y)) return
    active.value ||= force >= 1
    if (still()) {
      if (force >= 1) flash = 0.35
    }
    else pool.poke(at.x, at.y, force * power() * preset().waves)
    wake()
  }

  /** Call when the content changed */
  function refresh() {
    moved = true
    if (seen && !raf) wake()
  }

  function rest() {
    cancelAnimationFrame(raf)
    raf = 0
    resting?.()
    resting = undefined
    rate = 0
    unwatch = void unwatch?.()
    studio?.forget(kept)
    if (pool?.moving) pool.set(share(), toValue(options).level !== undefined)
    arrive()
    stale = true
    blend = 1
    flash = 0
    pace = drift()
    active.value = false
    studio?.drop(sheet)
    sheet = undefined
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  onMounted(() => {
    const host = root.value
    const el = target()
    if (!host || !el) return
    query = matchMedia('(prefers-reduced-motion: reduce)')
    pace = drift()
    turn = toValue(options).seed === undefined ? Math.random() : (toValue(options).seed! * 0.618) % 1
    studio = joinStudio()
    if (!listeners++) {
      document.addEventListener('pointerdown', note, true)
      document.addEventListener('keydown', forget, true)
    }
    theme = new MutationObserver(() => {
      restyle()
      wake()
    })
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    sizes = new ResizeObserver(refresh)
    sizes.observe(host)
    sizes.observe(el)
    sight = new IntersectionObserver((entries) => {
      const now = !!entries.at(-1)?.isIntersecting
      if (now === seen) return
      seen = now
      if (!seen) return rest()
      clips.reset()
      moved = true
      restyle()
      wake()
    }, { rootMargin: '40px' })
    sight.observe(host)
    document.fonts?.ready.then(refresh)
  })

  watch(() => {
    const { liquid, color, colors } = toValue(options)
    return [liquid, color, colors?.join()]
  }, () => {
    restyle()
    wake()
  })
  watch(() => {
    const { preset: name, intensity, drift: speed, disabled } = toValue(options)
    return [name, intensity, speed, disabled]
  }, wake)
  watch(() => toValue(options).seed, (seed) => {
    turn = ((seed ?? 0) * 0.618) % 1
    if (pool && !pool.moving) {
      pool.reseed(seed ?? 0)
      wake()
    }
  })

  onBeforeUnmount(() => {
    seen = false
    theme?.disconnect()
    sizes?.disconnect()
    sight?.disconnect()
    rest()
    pool = undefined
    if (studio && !--listeners) {
      document.removeEventListener('pointerdown', note, true)
      document.removeEventListener('keydown', forget, true)
    }
    studio?.leave()
    studio = undefined
  })

  return { run, poke, refresh, active, fallback }
}
