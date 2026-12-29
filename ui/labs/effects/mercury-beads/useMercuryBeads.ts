import { computed, onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { addTicker } from '../../../motion'
import { createClips, densityOf, openPart, pointOf, rectOf, scaleOf } from '../space'
import { Beads, type Plate, type Room, type Throw } from './beads'
import { blend, dress, dressIn, isDark, plainOf, resolve, type Dressed, type LiquidName, type Look } from './liquids'
import { clamp, randomFrom, smooth, type Random } from './math'
import { CALM, joinPainter, type Painter } from './metal'
import { MERCURY_BEADS_SUPPORT } from './support'
import { Waves } from './waves'

/**
 * - `calm`: a dozen beads, closed again after about 1.2 seconds
 * - `light`: fewer beads that stay close and are back sooner, for frequent use
 * - `grand`: more beads and a wider throw
 */
export type MercuryBeadsPreset = 'calm' | 'light' | 'grand'

export interface MercuryBeadsOptions {
  liquid?: LiquidName
  /** Any CSS colour; goes before `liquid` */
  color?: string
  /** Two CSS colours, for the upper and the lower light; goes before `color` */
  colors?: string[]
  preset?: MercuryBeadsPreset
  /** Contrast of the reflections, 0–2 */
  intensity?: number
  /** Number of beads on a control of ordinary size; the preset's by default */
  count?: number
  /** Room in px around the control for the beads; the preset's by default */
  spread?: number
  /** Repeats the same beads */
  seed?: number
  /** Gathers from loose beads when it first comes into view */
  appear?: boolean
  disabled?: boolean
}

export interface MercuryBeadsOrigin { x: number, y: number }
export type MercuryBeadsBurst = Pick<MercuryBeadsOptions, 'preset' | 'liquid' | 'color' | 'colors' | 'count' | 'spread'>

const PRESETS: Record<MercuryBeadsPreset, Throw & { spread: number }> = {
  calm: { count: 14, near: -4, far: 42, back: 0.36, close: 1.16, spread: 56 },
  light: { count: 10, near: -3, far: 17, back: 0.18, close: 0.74, spread: 30 },
  grand: { count: 26, near: 0, far: 96, back: 0.5, close: 1.35, spread: 112 },
}

/** Room for the contact shadow at rest */
const REST = 15
/** Seconds after which a broken skin has let go of a control that has changed */
const LOOSE = 0.3
/** The full and the lighter version: most canvas px per layout px, pictures per second at rest, least ms between two */
const FULL = { density: 2, creep: 20, gap: 5 }
const LIGHT = { density: 1.4, creep: 15, gap: 12 }

/** Draws the metal skin of a control on a canvas behind its content, and breaks it into beads on demand */
export function useMercuryBeads(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<MercuryBeadsOptions> = {},
) {
  /** From the break until the skin is still again */
  const active = ref(false)
  /** Whether the canvas shows the metal; until then, and without WebGL2, `plain` does */
  const drawn = ref(false)
  /** Opacity of the label: only below 1 while the control is being formed */
  const shown = ref(toValue(options).appear ? 0 : 1)
  const custom = ref<Dressed>()
  const goal = computed(() => {
    const { liquid, color, colors } = toValue(options)
    return ((colors?.length || color) && custom.value) || dress(liquid ?? 'mercury')
  })
  const plain = computed(() => plainOf(goal.value))
  const ink = ref<'dark' | 'light'>(goal.value.ink)

  const beads = new Beads()
  const waves = new Waves()
  const clips = createClips()
  const calm = new Float32Array(CALM * 4)
  const view = { l: 0, t: 0, w: 0, h: 0 }
  const plate: Plate = { hw: 0, hh: 0, r: 0, edge: 10 }
  let painter: Painter | undefined
  let theme: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let words: MutationObserver | undefined
  let sight: IntersectionObserver | undefined
  let seen = false
  let raf = 0
  let creep: (() => void) | undefined
  /** Place of the canvas, as written last */
  let placed = ''
  let last = 0
  let zoom = 1
  let dark = false
  let reduced = false
  let rnd: Random = Math.random
  let time = 0
  let look: Look = goal.value.look
  let was: Look = look
  let change = 1
  let spread = 0
  let flash = 0
  let fresh = true
  let forming = false
  /** Middle of the control in the wrapper, and how much further than its edges the metal may lie */
  const place = { x: 0, y: 0, extra: 0 }
  /** The control was replaced by quite another one during a break, whose metal still lies in the old one */
  let leaving = false
  let finger: { x: number, y: number } | undefined
  let version = FULL
  let unwatch: (() => void) | undefined

  /** Only while nothing moves, as the metal gets another sharpness */
  function relevel() {
    version = levelOf(MERCURY_BEADS_SUPPORT) === 'lighter' ? LIGHT : FULL
  }

  function measure() {
    const cv = canvas.value
    const el = target()
    const host = cv?.parentElement
    if (!cv || !el || !host) return undefined
    zoom = scaleOf(host)
    const box = rectOf(el, zoom)
    if (!box.width || !box.height) return undefined
    if (quiet()) relevel()
    const outer = rectOf(host, zoom)
    const x = box.left + box.width / 2 - outer.left
    const y = box.top + box.height / 2 - outer.top
    if (beads.busy) {
      const dx = place.x - x
      const dy = place.y - y
      const wider = Math.abs(dx) + plate.hw - box.width / 2
      const taller = Math.abs(dy) + plate.hh - box.height / 2
      const other = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(wider), Math.abs(taller)) > 24
      leaving = other && !forming && beads.time < LOOSE
      if (leaving) return { cv, el, host, box: new DOMRect(outer.left + place.x - plate.hw, outer.top + place.y - plate.hh, plate.hw * 2, plate.hh * 2) }
      if (other) {
        place.extra = Math.max(0, wider, taller)
        shown.value = 0
      }
      if (dx || dy || other) beads.shift(dx, dy, box.width / 2 / plate.hw, box.height / 2 / plate.hh)
    }
    place.x = x
    place.y = y
    plate.hw = box.width / 2
    plate.hh = box.height / 2
    if (fresh) {
      fresh = false
      const low = Math.min(plate.hw, plate.hh)
      plate.r = Math.min(low, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
      plate.edge = clamp(low * 0.62, 5, 17)
      waves.resize(box.width, box.height)
      findText(el, box)
    }
    return { cv, el, host, box }
  }

  /** The label and icons, behind which the metal stays calm */
  function findText(el: HTMLElement, box: DOMRect) {
    const found: DOMRect[] = []
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      if (node instanceof Text) {
        if (!node.data.trim()) continue
        range.selectNodeContents(node)
        found.push(rectOf(range, zoom))
      }
      else if (node instanceof Element && !node.childNodes.length) found.push(rectOf(node, zoom))
    }
    calm.fill(0)
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    found.filter(r => r.width > 1 && r.height > 1).forEach((r, i) => {
      const at = Math.min(i, CALM - 1) * 4
      const own = i < CALM
      calm[at] = own ? r.left - x : Math.min(calm[at]!, r.left - x)
      calm[at + 1] = own ? r.top - y : Math.min(calm[at + 1]!, r.top - y)
      calm[at + 2] = own ? r.right - x : Math.max(calm[at + 2]!, r.right - x)
      calm[at + 3] = own ? r.bottom - y : Math.max(calm[at + 3]!, r.bottom - y)
    })
  }

  /** The part around the control that nothing clips, in px from its middle */
  function roomOf(cv: HTMLCanvasElement, box: DOMRect, pad: number): Room {
    const [l, t, r, b] = openPart(new DOMRect(box.left - pad, box.top - pad, box.width + pad * 2, box.height + pad * 2), clips.of(cv), zoom)
    const x = pad + box.width / 2
    const y = pad + box.height / 2
    return { l: l - x, t: t - y, r: r - x, b: b - y }
  }

  function draw() {
    if (painter?.lost) {
      painter.leave()
      painter = joinPainter()
    }
    const found = measure()
    const ctx = canvas.value?.getContext('2d')
    if (!found || !ctx || !painter) return
    const { cv, host, box } = found
    const room = roomOf(cv, box, beads.busy ? Math.max(REST, spread) + place.extra : REST)
    view.l = Math.floor(room.l + plate.hw) - plate.hw
    view.t = Math.floor(room.t + plate.hh) - plate.hh
    view.w = Math.max(1, Math.ceil(room.r - view.l))
    view.h = Math.max(1, Math.ceil(room.b - view.t))
    const density = densityOf(zoom, version.density)
    const cw = Math.round(view.w * density)
    const ch = Math.round(view.h * density)
    if (cv.width !== cw) cv.width = cw
    if (cv.height !== ch) cv.height = ch
    const outer = rectOf(host, zoom)
    const spot = `${box.left - outer.left + plate.hw + view.l - host.clientLeft}px ${box.top - outer.top + plate.hh + view.t - host.clientTop}px ${view.w}px ${view.h}px`
    if (spot !== placed) {
      placed = spot
      const [left, top, width, height] = spot.split(' ')
      Object.assign(cv.style, { left, top, width, height })
    }
    const o = toValue(options)
    const count = beads.show(plate)
    if (!count && !shown.value && !forming) return ctx.clearRect(0, 0, cw, ch)
    const ok = painter.draw({
      ctx, w: view.w, h: view.h, density, dark, look, time, flash, count,
      box: { x: -view.l, y: -view.t, hw: plate.hw, hh: plate.hh, r: plate.r },
      edge: plate.edge,
      ink: ink.value === 'dark' ? 1 : -1,
      drift: [0.055 * Math.sin(time * 0.37), 0.04 * Math.sin(time * 0.29 + 1.3)],
      contrast: clamp(o.intensity ?? 1, 0, 2) * (o.disabled ? 0.45 : 1),
      dish: shown.value,
      neck: 2.6 + 3 * beads.closed,
      beads: beads.beads, forms: beads.forms, calm, waves,
    })
    if (ok !== drawn.value) drawn.value = ok
  }

  /** Only the light moves */
  const quiet = () => !beads.busy && !waves.awake && !finger && change >= 1 && !flash && shown.value === 1
  /** Nothing moves on its own: a disabled control and reduced motion are drawn once */
  const still = () => (reduced || !!toValue(options).disabled) && quiet()

  function step(dt: number) {
    if (!reduced) time += dt
    if (change < 1) {
      change = Math.min(1, change + dt / 0.4)
      look = blend(was, goal.value.look, smooth(0, 1, change))
      // The label turns where dark and light read equally well
      if (change > 0.5) ink.value = goal.value.ink
    }
    if (flash) flash = Math.max(0, flash - dt * 1.4)
    if (finger) waves.push(finger.x + plate.hw, finger.y + plate.hh, plate.edge * 0.9, -820 * dt)
    if (beads.busy) {
      const done = beads.step(dt, plate, b => waves.push(b.x + plate.hw, b.y + plate.hh, b.r * 0.8, 34 + b.r * 5))
      if (forming) shown.value = Math.max(shown.value, smooth(0.25, 0.75, beads.closed))
      if (done) forming = false
    }
    if (leaving) shown.value = Math.max(0, shown.value - dt / LOOSE)
    else if (!forming && shown.value < 1) shown.value = Math.min(1, shown.value + dt / 0.2)
    waves.step(dt)
  }

  function frame(now: number) {
    raf = 0
    if (now - last < version.gap) return next()
    const dt = clamp((now - last) / 1000, 0, quiet() ? 0.1 : 0.034)
    last = now
    step(dt)
    draw()
    if (active.value && !beads.busy && !waves.awake && !flash) active.value = false
    next()
  }

  function next() {
    const goes = seen && !still() && !!(painter?.ok || painter?.lost)
    if (goes && quiet()) {
      creep ??= addTicker((_, now) => raf || frame(now), version.creep)
      unwatch = void unwatch?.()
      return
    }
    creep?.()
    creep = undefined
    if (!goes) unwatch = void unwatch?.()
    else {
      unwatch ??= watchPace()
      if (!raf) raf = requestAnimationFrame(frame)
    }
  }

  function wake() {
    if (!seen) return
    if (!raf) last = performance.now()
    draw()
    next()
  }

  function dressUp(over?: MercuryBeadsBurst) {
    const host = canvas.value?.parentElement
    if (!host) return
    const o = over?.color || over?.colors || over?.liquid ? over : toValue(options)
    const given = (o.colors?.length ? o.colors : o.color ? [o.color] : []).map(c => resolve(host, c)).filter(c => !!c)
    custom.value = given[0] ? dressIn(given[0], given[1]) : undefined
  }

  /** From client coordinates to px from the middle of the control */
  function local(at: MercuryBeadsOrigin, box: DOMRect) {
    const p = pointOf(at, zoom)
    return {
      x: clamp(p.x - box.left - plate.hw, -plate.hw, plate.hw),
      y: clamp(p.y - box.top - plate.hh, -plate.hh, plate.hh),
    }
  }

  function kindOf(burst: MercuryBeadsBurst) {
    const o = toValue(options)
    const kind = PRESETS[burst.preset ?? o.preset ?? 'calm']
    place.extra = 0
    spread = Math.max(REST, burst.spread ?? o.spread ?? kind.spread)
    return { ...kind, count: burst.count ?? o.count ?? kind.count }
  }

  /** Breaks the skin, from a point in client coordinates or from the middle */
  function trigger(origin?: MercuryBeadsOrigin, burst: MercuryBeadsBurst = {}) {
    finger = undefined
    const found = seen && measure()
    if (!found || toValue(options).disabled || !painter?.ok) return
    if (reduced) {
      flash = 0.5
      active.value = true
      return wake()
    }
    // The first moments of a break can't be broken again
    if (beads.busy && (forming || beads.time < 0.25)) return
    const kind = kindOf(burst)
    beads.burst(plate, kind, origin ? local(origin, found.box) : { x: 0, y: 0 }, roomOf(found.cv, found.box, spread), rnd)
    active.value = true
    wake()
  }

  /** Forms the control out of loose beads that come in from around it */
  function gather(burst: MercuryBeadsBurst = {}) {
    finger = undefined
    const found = seen && measure()
    if (!found || !painter?.ok || reduced) {
      shown.value = 1
      return wake()
    }
    const kind = kindOf(burst)
    waves.clear()
    shown.value = 0
    forming = true
    beads.gather(plate, kind, roomOf(found.cv, found.box, spread), rnd)
    active.value = true
    wake()
  }

  /** A finger that rests on the metal dents it */
  function press(at?: MercuryBeadsOrigin) {
    const found = seen && measure()
    if (!found || reduced || toValue(options).disabled || beads.busy) return
    finger = at ? local(at, found.box) : { x: 0, y: 0 }
    wake()
  }

  function lift() {
    finger = undefined
  }

  /** A light touch: one small ring from where the pointer comes in */
  function touch(at: MercuryBeadsOrigin) {
    const found = seen && measure()
    if (!found || reduced || toValue(options).disabled || beads.busy || waves.awake) return
    const p = local(at, found.box)
    waves.push(p.x + plate.hw, p.y + plate.hh, plate.edge * 0.8, -75)
    wake()
  }

  function settle() {
    cancelAnimationFrame(raf)
    raf = 0
    creep?.()
    creep = undefined
    unwatch = void unwatch?.()
    if (beads.busy) shown.value = 1
    beads.clear()
    waves.clear()
    forming = leaving = false
    finger = undefined
    flash = 0
    active.value = false
    const cv = canvas.value
    // Release the backing store while out of sight
    if (cv) cv.width = cv.height = 0
  }

  /** The canvas finds its target again, after the content of the slot has changed */
  function follow() {
    fresh = true
    const el = target()
    sizes?.disconnect()
    words?.disconnect()
    if (el) {
      sizes?.observe(el)
      words?.observe(el, { childList: true, characterData: true, subtree: true })
    }
    wake()
  }

  onMounted(() => {
    const host = canvas.value?.parentElement
    if (!host) return
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    reduced = query.matches
    painter = joinPainter()
    watch(() => toValue(options).seed, (seed) => {
      rnd = randomFrom(seed ?? Math.random() * 2 ** 32)
      time = rnd() * 40
    }, { immediate: true })
    dark = isDark(host)
    dressUp()
    look = was = goal.value.look
    ink.value = goal.value.ink
    watch(() => {
      const { color, colors } = toValue(options)
      return [color, colors?.join()]
    }, () => dressUp())
    watch(goal, () => {
      was = look
      change = 0
      if (!seen || !painter?.ok) {
        look = goal.value.look
        ink.value = goal.value.ink
        change = 1
      }
      wake()
    })
    watch(() => {
      const { intensity, disabled } = toValue(options)
      return [intensity, disabled]
    }, wake)
    theme = new MutationObserver(() => {
      dark = isDark(host)
      dressUp()
      wake()
    })
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    sizes = new ResizeObserver(() => {
      fresh = true
      wake()
    })
    words = new MutationObserver(() => {
      fresh = true
      wake()
    })
    document.fonts?.ready.then(() => {
      fresh = true
      wake()
    })
    follow()
    sight = new IntersectionObserver((entries) => {
      const now = !!entries.at(-1)?.isIntersecting
      if (now === seen) return
      seen = now
      if (seen) {
        reduced = query.matches
        fresh = true
        clips.reset()
        relevel()
        if (shown.value) wake()
        else gather()
      }
      else settle()
    }, { rootMargin: '40px' })
    sight.observe(host)
  })

  onBeforeUnmount(() => {
    seen = false
    theme?.disconnect()
    sizes?.disconnect()
    words?.disconnect()
    sight?.disconnect()
    settle()
    painter?.leave()
    painter = undefined
  })

  return { trigger, gather, press, lift, touch, follow, active, drawn, shown, ink, plain }
}
