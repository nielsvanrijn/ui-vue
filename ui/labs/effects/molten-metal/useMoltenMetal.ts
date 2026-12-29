import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { addTicker } from '../../../motion'
import { createClips, densityOf, openPart, pointOf, rectOf, scaleOf } from '../space'
import { Bead } from './bead'
import { blend, isDark, metalOf, resolve, type LiquidName, type Metal, type Rgb } from './liquids'
import { joinForge, LINES, type Forge, type Kept } from './metal'

/**
 * - `calm`: the surface sinks in, a ring runs to the edge and back, and it settles in under a second
 * - `light`: shallower and still sooner, for frequent use
 * - `grand`: deeper, with waves that run on longer and a sweep of light
 */
export type MoltenMetalPreset = 'calm' | 'light' | 'grand'

export interface MoltenMetalOptions {
  liquid?: LiquidName
  /** One CSS colour instead of a named liquid */
  color?: string
  /** Two CSS colours: what it mirrors from above and from below */
  colors?: string[]
  /** CSS colour of what it lies on, which the rim mirrors; defaults to `--ui-bg` */
  page?: string
  preset?: MoltenMetalPreset
  /** Depth of the press and height of the waves, 0–2 */
  intensity?: number
  /** Repeats the same drift of the reflections */
  seed?: number
  disabled?: boolean
}

export interface MoltenMetalOrigin { x: number, y: number }
export type MoltenMetalBurst = Pick<MoltenMetalOptions, 'preset' | 'intensity'>

const PRESETS: Record<MoltenMetalPreset, { depth: number, loss: number, sweep: number }> = {
  calm: { depth: 9, loss: 3.6, sweep: 0 },
  light: { depth: 5.5, loss: 6.5, sweep: 0 },
  grand: { depth: 12.5, loss: 2.4, sweep: 1 },
}
/** Room in px round the bead for its shadow and for the bulge of its outline */
const PAD = 20
/** Seconds a new liquid takes */
const CHANGE = 0.45
/** Luminance behind the text: at least this under dark text, at most that under light text */
const UNDER_DARK = 0.24
const UNDER_LIGHT = 0.16
/** Pictures per second at rest, where the reflections only drift by a fraction of a px */
const REST = 20

const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x

/** Draws an element as a bead of liquid metal, on a canvas behind it. See `MoltenMetal.vue` for a wrapper. */
export function useMoltenMetal(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<MoltenMetalOptions> = {},
) {
  /** From a press until the surface is still again */
  const active = ref(false)
  const text = new Float32Array(LINES * 4)
  const clips = createClips()
  const finger = { x: 0, y: 0, depth: 0, reach: 1 }
  let forge: Forge | undefined
  let bead: Bead | undefined
  let host: HTMLElement | undefined
  let theme: MutationObserver | undefined
  let words: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: IntersectionObserver | undefined
  let seen = false
  let raf = 0
  let rest: (() => void) | undefined
  const kept: Kept = { w: 0, h: 0, key: '', next: '' }
  /** Counts the changes of shape and text */
  let stamp = 0
  /** Place of the canvas and colour of the text, as written last */
  let placed = ''
  let inked = ''
  let last = 0
  let zoom = 1
  let reduced = false
  let time = 0
  let phase = 0
  let kind = PRESETS.calm
  let power = 1
  /** Whether a finger is on it, and how long a press without one still lasts */
  let down = false
  let pulse = 0
  let pressedAt = -1e4
  let moving = false
  let flash = 0
  let sweep = 0
  let page: Rgb = [1, 1, 1]
  /** The page it lies on by now, which `page` eases to */
  let ground = page
  let from: Metal | undefined
  let to: Metal | undefined
  let shown: Metal | undefined
  let change = 1
  let inks: [string, string] = ['', '']

  const root = () => canvas.value?.parentElement

  /** Takes over the element's own background; it gets it back when it is no longer the target */
  function adopt() {
    const el = target() ?? undefined
    if (el === host) return
    if (host) {
      delete host.dataset.mmt
      sizes?.unobserve(host)
    }
    host = el
    words?.disconnect()
    if (!host) return
    host.dataset.mmt = forge?.ok ? 'drawn' : 'plain'
    sizes?.observe(host)
    words?.observe(host, { childList: true, subtree: true, characterData: true })
  }

  /** Finds the lines of text and the icons on the bead */
  function read() {
    text.fill(0)
    stamp++
    if (!host || !bead) return
    const box = host.getBoundingClientRect()
    const mx = box.left + box.width / 2
    const my = box.top + box.height / 2
    const found: DOMRect[] = []
    const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      if (!node.nodeValue?.trim()) continue
      // Text for screen readers only sits in a box of a pixel
      const own = node.parentElement?.getBoundingClientRect()
      if (own && own.width < 4 * zoom && own.height < 4 * zoom) continue
      range.selectNodeContents(node)
      found.push(...range.getClientRects())
    }
    for (const icon of host.querySelectorAll('svg, img, .iconify')) {
      const { x, y, width: w, height: h } = icon.getBoundingClientRect()
      // Icons keep a margin of their own inside their box
      found.push(new DOMRect(x + w * 0.07, y + h * 0.07, w * 0.86, h * 0.86))
    }
    const lines: { l: number, t: number, r: number, b: number }[] = []
    for (const { left: l, top: t, right: r, bottom: b } of found) {
      if (r - l < 4 * zoom || b - t < 4 * zoom) continue
      const same = lines.find(o => Math.abs(o.t + o.b - t - b) < 12 * zoom && l < o.r + 24 * zoom && r > o.l - 24 * zoom)
      if (same) Object.assign(same, { l: Math.min(same.l, l), t: Math.min(same.t, t), r: Math.max(same.r, r), b: Math.max(same.b, b) })
      else if (lines.length < LINES) lines.push({ l, t, r, b })
    }
    lines.forEach(({ l, t, r, b }, i) => text.set([(l + r) / 2 - mx, (t + b) / 2 - my, (r - l) / 2, (b - t) / 2].map(v => v / zoom), i * 4))
  }

  /** Pours the bead again when the element has another shape */
  function pour() {
    if (!host) return
    zoom = scaleOf(host)
    const box = rectOf(host, zoom)
    const hw = box.width / 2
    const hh = box.height / 2
    if (hw < 4 || hh < 4) {
      bead = undefined
      return
    }
    const css = getComputedStyle(host).borderTopLeftRadius
    const own = css.endsWith('%') ? parseFloat(css) / 100 * box.width : parseFloat(css) || 0
    // Surface tension leaves no sharp corners
    const r = Math.min(Math.max(own, 7), hw, hh)
    if (bead && Math.abs(bead.hw - hw) < 0.1 && Math.abs(bead.hh - hh) < 0.1 && Math.abs(bead.r - r) < 0.1) return
    bead = new Bead(hw, hh, r)
    stamp++
    finger.reach = clamp(Math.min(hw, hh) * 0.44, 7, 22)
  }

  function draw() {
    if (forge?.lost) {
      forge.leave()
      forge = joinForge()
    }
    const cv = canvas.value
    const wrap = root()
    const ctx = cv?.getContext('2d')
    if (!cv || !wrap || !host || !ctx || !forge || !bead || !shown || !to) return
    const box = rectOf(host, zoom)
    const outer = rectOf(wrap, zoom)
    const all = new DOMRect(box.left - PAD, box.top - PAD, box.width + PAD * 2, box.height + PAD * 2)
    const [l, t, r, b] = openPart(all, clips.of(cv), zoom)
    const left = Math.floor(l)
    const top = Math.floor(t)
    const w = Math.max(1, Math.ceil(r) - left)
    const h = Math.max(1, Math.ceil(b) - top)
    const dpr = densityOf(zoom, 2.5)
    const cw = Math.round(w * dpr)
    const ch = Math.round(h * dpr)
    if (cv.width !== cw) cv.width = cw
    if (cv.height !== ch) cv.height = ch
    const place = `${all.left - outer.left + left}px ${all.top - outer.top + top}px ${w}px ${h}px`
    if (place !== placed) {
      placed = place
      const [x, y, width, height] = place.split(' ')
      Object.assign(cv.style, { left: x, top: y, width, height })
    }
    // Halfway from a light to a dark liquid the text turns, on a surface held between both
    const turns = !!from && (from.bright > 0.5) !== (to.bright > 0.5)
    const light = turns && change < 0.5 ? from!.bright > 0.5 : to.bright > 0.5
    const near = turns ? 1 - Math.abs(change * 2 - 1) : 0
    const ok = forge.draw(bead, { ctx, w, h, x: PAD + box.width / 2 - left, y: PAD + box.height / 2 - top, dpr, text, stamp }, {
      metal: shown,
      page,
      range: light ? [UNDER_DARK, 1 + (UNDER_DARK - 1) * near] : [UNDER_LIGHT * near, UNDER_LIGHT],
      time,
      seed: phase,
      flash: reduced ? Math.sin(Math.PI * flash) : sweep * Math.sin(Math.PI * flash) ** 2,
    }, kept)
    const state = ok ? 'drawn' : 'plain'
    if (host.dataset.mmt !== state) host.dataset.mmt = state
    const ink = turns && change < 0.5 ? inks[0] : inks[1]
    if (ink !== inked) wrap.style.setProperty('--mmt-ink', inked = ink)
  }

  const calm = () => (reduced || !!toValue(options).disabled || !(forge?.ok || forge?.lost)) && !moving && !flash && change >= 1 && page === ground

  function step(dt: number) {
    if (change < 1 && from && to) {
      change = Math.min(1, change + dt / CHANGE)
      shown = blend(from, to, change * change * (3 - 2 * change))
    }
    if (page !== ground) {
      const k = 1 - Math.exp(-dt * 9)
      page = page.map((v, i) => v + (ground[i]! - v) * k) as Rgb
      if (page.every((v, i) => Math.abs(v - ground[i]!) < 0.002)) page = ground
    }
    if (flash) flash = Math.max(0, flash - dt / (reduced ? 0.45 : 1.3))
    if (!reduced && !toValue(options).disabled) time += dt
    if (!moving || !bead) {
      if (reduced && !flash) active.value = false
      return
    }
    pulse = Math.max(0, pulse - dt)
    // A small bead has less to give, and swings as a whole instead of carrying a ring, which has to die sooner
    const least = Math.min(bead.hw, bead.hh)
    const goal = down || pulse ? kind.depth * power * Math.min(1, least / 32) ** 1.4 : 0
    finger.depth += (goal - finger.depth) * (1 - Math.exp(-dt * (goal ? 42 : 55)))
    if (!goal && finger.depth < 0.02) finger.depth = 0
    const left = bead.step(dt, finger, kind.loss * Math.max(1, 32 / least) ** 3)
    if (left > 0.05 || finger.depth && !down || pulse) return
    if (down) return
    moving = false
    active.value = false
    bead.still()
  }

  const lively = () => moving || !!flash || change < 1 || page !== ground

  function frame(now: number) {
    raf = 0
    if (now - last < 5) return next()
    const dt = clamp((now - last) / 1000, 0, lively() ? 0.034 : 0.1)
    last = now
    step(dt)
    draw()
    next()
  }

  function next() {
    const goes = seen && !calm()
    if (!goes || lively()) {
      rest?.()
      rest = undefined
      if (goes && !raf) raf = requestAnimationFrame(frame)
    }
    else rest ??= addTicker((_, now) => raf || frame(now), REST)
  }

  function wake() {
    if (!seen) return
    if (!raf) last = performance.now()
    draw()
    next()
  }

  function restyle() {
    const el = root()
    if (!el) return
    const o = toValue(options)
    ground = resolve(el, o.page || 'var(--ui-bg, canvas)') ?? ground
    if (isDark(ground)) ground = ground.map(v => v + 0.01) as Rgb
    if (!to) page = ground
    const { metal, ink } = metalOf(el, o.liquid ?? 'mercury', o.color, o.colors)
    if (to && JSON.stringify(metal) === JSON.stringify(to)) return
    const plain = metal.bright ? metal.high.map((v, i) => (v + metal.low[i]!) * 0.38) : metal.low.map(v => v * 0.16)
    el.style.setProperty('--mmt-plain', `color(srgb-linear ${plain.join(' ')})`)
    from = shown
    inks = [inks[1], ink]
    to = metal
    change = from ? 0 : 1
    shown ??= to
  }

  function refit() {
    adopt()
    pour()
    read()
    wake()
  }

  /** From client coordinates to px from the middle of the bead */
  function local(at: MoltenMetalOrigin) {
    const box = rectOf(host!, zoom)
    const p = pointOf(at, zoom)
    const hw = box.width / 2
    const hh = box.height / 2
    return { x: clamp(p.x - box.left - hw, -hw, hw), y: clamp(p.y - box.top - hh, -hh, hh) }
  }

  function dip(at: MoltenMetalOrigin | undefined, burst: MoltenMetalBurst) {
    const o = toValue(options)
    if (!seen || !host || !bead || o.disabled) return false
    kind = PRESETS[burst.preset ?? o.preset ?? 'calm']
    power = clamp(burst.intensity ?? o.intensity ?? 1, 0, 2)
    active.value = true
    if (reduced) {
      flash = 1
      return true
    }
    Object.assign(finger, at ? local(at) : { x: 0, y: 0 })
    // Right at the edge there is no liquid left to push away
    finger.x = clamp(finger.x, -bead.hw + finger.reach * 0.7, bead.hw - finger.reach * 0.7)
    finger.y = clamp(finger.y, -bead.hh + finger.reach * 0.7, bead.hh - finger.reach * 0.7)
    moving = true
    if (kind.sweep && !flash) [flash, sweep] = [1, kind.sweep]
    return true
  }

  /** The surface sinks in under a finger, until `lift`; without a place, as from the keyboard, in the middle */
  function press(at?: MoltenMetalOrigin) {
    if (!dip(at, {})) return
    down = true
    pressedAt = performance.now()
    // A quick tap still sinks in all the way
    pulse = 0.09
    wake()
  }

  function lift() {
    if (!down) return
    down = false
    wake()
  }

  /** A press without a finger. Right after a real press its waves are already running. */
  function trigger(at?: MoltenMetalOrigin, burst?: MoltenMetalBurst) {
    if (!burst && performance.now() - pressedAt < 600) return
    if (!dip(at, burst ?? {})) return
    pulse = 0.12
    wake()
  }

  /** A gentle ripple where the pointer comes in */
  function stir(at: MoltenMetalOrigin) {
    const o = toValue(options)
    if (!seen || !host || !bead || reduced || o.disabled || moving) return
    const p = local(at)
    kind = PRESETS.light
    finger.depth = 0
    bead.touch(p.x, p.y, 26 * clamp(o.intensity ?? 1, 0, 2), finger.reach)
    moving = true
    wake()
  }

  function settle() {
    cancelAnimationFrame(raf)
    raf = 0
    rest?.()
    rest = undefined
    forge?.drop(kept)
    down = moving = false
    pulse = flash = finger.depth = 0
    if (change < 1) {
      change = 1
      shown = to
    }
    bead?.still()
    active.value = false
    const cv = canvas.value
    // Release the backing store while out of sight
    if (cv) cv.width = cv.height = 0
  }

  onMounted(() => {
    const el = root()
    if (!el) return
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    reduced = query.matches
    forge = joinForge()
    const reseed = () => {
      phase = ((toValue(options).seed ?? Math.random() * 97) * 2.39996) % 97
      time = phase
    }
    reseed()
    restyle()
    words = new MutationObserver(() => {
      read()
      wake()
    })
    sizes = new ResizeObserver(refit)
    sizes.observe(el)
    refit()
    watch(() => toValue(options).seed, () => {
      reseed()
      wake()
    })
    watch(() => {
      const { liquid, color, colors, page: under, disabled } = toValue(options)
      return [liquid, color, colors?.join(), under, disabled]
    }, () => {
      restyle()
      wake()
    })
    theme = new MutationObserver(() => {
      restyle()
      wake()
    })
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    sight = new IntersectionObserver((entries) => {
      const now = !!entries.at(-1)?.isIntersecting
      if (now === seen) return
      seen = now
      if (!seen) return settle()
      reduced = query.matches
      clips.reset()
      restyle()
      refit()
    }, { rootMargin: '40px' })
    sight.observe(el)
  })

  onBeforeUnmount(() => {
    seen = false
    for (const watcher of [theme, words, sizes, sight]) watcher?.disconnect()
    settle()
    if (host) delete host.dataset.mmt
    forge?.leave()
    forge = undefined
  })

  return { trigger, press, lift, stir, refit, active }
}
