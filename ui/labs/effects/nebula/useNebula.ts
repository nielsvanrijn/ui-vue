import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import {
  COLLAPSE, DRIFT, GALAXY, galaxyScale, gasRenderer, infallAt, MAX_CLOUDS, NOVA, windAt,
  type Cloud, type Palette, type Rgb, type Room, type Shape,
} from './gas'

export interface NebulaOptions {
  /** Any CSS colour, `var(--ui-primary)` included; leave empty for violet, rose, teal and dusty gold */
  color?: string
  /** Brightness of the gas and number of stars, 0–2 */
  intensity?: number
}

export interface NebulaOrigin {
  x: number
  y: number
}

/**
 * - `galaxy`: a spiral galaxy spins up round the element, winds its arms tight and blows away as gas
 * - `supernova`: a flash at the press point and a shell of glowing filaments that blooms outwards
 * - `collapse`: gas and stars are pulled into the element in a swirl, light up a ring and go out
 */
export type NebulaPreset = 'galaxy' | 'supernova' | 'collapse'

export interface NebulaBurst {
  preset?: NebulaPreset
  /** Colour for this burst; the gas has one palette at a time, so it recolours what is still glowing */
  color?: string
  /** Another element under the same canvas to play round; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

const FIELD = 0
const ORBIT = 1
const SPARK = 2
const INFALL = 3

interface Star {
  mode: number
  cloud?: Cloud
  x: number
  y: number
  vx: number
  vy: number
  /** Place on a disc: radius as a share of the reach, and angle */
  r: number
  th: number
  /** Depth: 0 far, 1 near; near stars are bigger and move faster */
  z: number
  size: number
  bright: number
  tone: number
  age: number
  life: number
  phase: number
}

const TAU = Math.PI * 2
const DURATION = { galaxy: 3.1, supernova: 2.5, collapse: 1.9 }
const CALM = 1.4
const MAX_STARS = 520
/** Direction the drifting field moves in; the gas behind it moves at a fraction */
const WIND = { x: 0.89, y: -0.45 }

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.4
const rgba = (c: Rgb, a = 1) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp(a)})`

function keep<T>(list: T[], alive: (item: T) => boolean) {
  let n = 0
  for (let i = 0; i < list.length; i++) if (alive(list[i]!)) list[n++] = list[i]!
  list.length = n
}

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!computed || !c) return undefined
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? { r: r!, g: g!, b: b! } : undefined
}

function isDark(host: Element) {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg').trim()
  const rgb = bg ? resolve(host, bg) : undefined
  if (rgb) return 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b < 128
  return matchMedia('(prefers-color-scheme: dark)').matches
}

/** Sets lightness and chroma of a colour in OKLCH and turns its hue by `turn` degrees */
function oklch(rgb: Rgb, l: (l: number) => number, c: (c: number) => number, turn = 0): Rgb {
  const lin = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  const [r, g, b] = [lin(rgb.r), lin(rgb.g), lin(rgb.b)]
  const L = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const M = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const S = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const ll = l(0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S)
  const oa = 1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S
  const ob = 0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S
  const cc = c(Math.hypot(oa, ob))
  const h = Math.atan2(ob, oa) + turn * Math.PI / 180
  const A = Math.cos(h) * cc
  const B = Math.sin(h) * cc
  const l3 = (ll + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m3 = (ll - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s3 = (ll - 0.0894841775 * A - 1.291485548 * B) ** 3
  const out = (v: number) => 255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
  return {
    r: out(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
    g: out(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
    b: out(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3),
  }
}

const VIOLET: Rgb = { r: 150, g: 108, b: 255 }
const ROSE: Rgb = { r: 244, g: 84, b: 160 }
const TEAL: Rgb = { r: 52, g: 200, b: 220 }
const GOLD: Rgb = { r: 250, g: 206, b: 140 }
const WHITE: Rgb = { r: 255, g: 247, b: 228 }

function paletteOf(host: Element, css: string | undefined): Palette {
  const dark = isDark(host)
  const own = css ? resolve(host, css) : undefined
  const turned = (turn: number, l: number) => oklch(own!, v => Math.max(v, l), v => Math.max(v, 0.12), turn)
  const base = own
    ? { white: WHITE, gold: oklch(GOLD, v => v, v => v, 0), rose: turned(-55, 0.66), violet: turned(0, 0.62), teal: turned(85, 0.72) }
    : { white: WHITE, gold: GOLD, rose: ROSE, violet: VIOLET, teal: TEAL }
  const key = `${css}|${dark}`
  if (dark) return { key, dark, ...base }
  // On a light page the gas is a wash of ink: every hue deep enough to read on white
  const deep = (c: Rgb, l: number) => oklch(c, v => Math.min(v, l), v => clamp(v * 1.35, 0, 0.2))
  return { key, dark, white: deep(GOLD, 0.5), gold: deep(GOLD, 0.6), rose: deep(base.rose, 0.55), violet: deep(base.violet, 0.5), teal: deep(base.teal, 0.55) }
}

/** A soft star prerendered per tone: a hot centre in a coloured glow */
function starSprite(c: Rgb, dark: boolean) {
  const size = 32
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  const core = dark ? WHITE : c
  g.addColorStop(0, rgba(core, 1))
  g.addColorStop(0.12, rgba(core, 0.9))
  g.addColorStop(0.24, rgba(c, 0.42))
  g.addColorStop(0.5, rgba(c, 0.1))
  g.addColorStop(1, rgba(c, 0))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return cv
}

/** Thin diffraction spikes for the brightest stars */
function spikeSprite(c: Rgb, dark: boolean) {
  const size = 64
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')!
  const core = dark ? WHITE : c
  for (const [x0, y0, x1, y1] of [[0, size / 2, size, size / 2], [size / 2, 0, size / 2, size]] as const) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1)
    g.addColorStop(0, rgba(c, 0))
    g.addColorStop(0.5, rgba(core, 0.85))
    g.addColorStop(1, rgba(c, 0))
    ctx.fillStyle = g
    if (x0 === 0) ctx.fillRect(0, size / 2 - 0.6, size, 1.2)
    else ctx.fillRect(size / 2 - 0.6, 0, 1.2, size)
  }
  return cv
}

/**
 * Deep space round an element: luminous gas rendered on the GPU (galaxies, supernova shells, accretion swirls
 * and a slow drifting nebula) with stars in depth on top. The canvas overlays the target and should leave
 * room around it.
 */
export function useNebula(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<NebulaOptions> = {},
) {
  const active = ref(false)
  const clouds: Cloud[] = []
  const stars: Star[] = []
  /** Uniforms for this frame: the clouds and the drift with their current power */
  const shown: Cloud[] = []
  const driftCloud: Cloud = { kind: DRIFT, x: 0, y: 0, age: 0, dur: 1, power: 0, spin: 1, seed: rand(0, 40), reach: 0, tilt: 0, flat: 1 }
  let light: Palette | undefined
  let tones: Rgb[] = []
  let sprites: HTMLCanvasElement[] = []
  let spikes: HTMLCanvasElement[] = []
  let el: HTMLElement | undefined
  let shape: Shape = { x: 0, y: 0, w: 0, h: 0, r: 0 }
  let room: Room = { left: 0, top: 0, right: 0, bottom: 0 }
  let raf = 0
  let last = 0
  let time = 0
  let drift = 0
  let driftGoal = 0
  let driftColor: string | undefined
  let reduced = false
  let themes: MutationObserver | undefined

  function useLight(host: Element, css: string | undefined) {
    const next = paletteOf(host, css)
    if (light?.key === next.key) return
    light = next
    tones = [next.white, next.gold, next.rose, next.violet, next.teal]
    sprites = tones.map(c => starSprite(c, next.dark))
    spikes = tones.map(c => spikeSprite(c, next.dark))
  }

  function roomOf(cv: HTMLCanvasElement, box: DOMRect): Room {
    const r = { left: 0, top: 0, right: box.width, bottom: box.height }
    for (let p = cv.parentElement; p && p !== document.body; p = p.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(p)
      const clipX = overflowX !== 'visible'
      const clipY = overflowY !== 'visible'
      if (!clipX && !clipY) continue
      const q = p.getBoundingClientRect()
      if (clipX) {
        r.left = Math.max(r.left, q.left - box.left)
        r.right = Math.min(r.right, q.right - box.left)
      }
      if (clipY) {
        r.top = Math.max(r.top, q.top - box.top)
        r.bottom = Math.min(r.bottom, q.bottom - box.top)
      }
    }
    r.left = Math.max(r.left, -box.left)
    r.right = Math.min(r.right, document.documentElement.clientWidth - box.left)
    return r
  }

  function measure(cv: HTMLCanvasElement) {
    const box = cv.getBoundingClientRect()
    if (el?.isConnected) {
      const rect = el.getBoundingClientRect()
      shape = {
        x: rect.left - box.left,
        y: rect.top - box.top,
        w: rect.width,
        h: rect.height,
        r: Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, rect.width / 2, rect.height / 2),
      }
    }
    room = roomOf(cv, box)
    return box
  }

  /** Room from (x, y) to the nearest clipped edge, for discs `flat` times as tall as wide */
  function spaceAt(x: number, y: number, flat = 1) {
    return Math.min(x - room.left, room.right - x, (y - room.top) / flat, (room.bottom - y) / flat) - 18
  }

  function addStar(s: Partial<Star> & { x: number, y: number }) {
    if (stars.length >= MAX_STARS) return
    stars.push({ mode: FIELD, vx: 0, vy: 0, r: 0, th: 0, z: Math.random(), size: Math.random() ** 3, bright: rand(0.4, 1), tone: 0, age: 0, life: 1, phase: rand(0, TAU), ...s })
  }

  /** Faint stars scattered in the room, away from the element */
  function sprinkle(n: number, life: number) {
    for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) {
      const x = rand(room.left + 10, room.right - 10)
      const y = rand(room.top + 10, room.bottom - 10)
      if (x > shape.x - 6 && x < shape.x + shape.w + 6 && y > shape.y - 6 && y < shape.y + shape.h + 6) continue
      addStar({ x, y, life: life * rand(0.75, 1.1), bright: rand(0.25, 0.85) * (Math.random() < 0.1 ? 1.6 : 1), tone: Math.random() < 0.6 ? 0 : Math.floor(rand(1, 5)) })
      i++
    }
  }

  function cloudAt(kind: number, x: number, y: number, preset: NebulaPreset, power: number): Cloud {
    return { kind, x, y, age: 0, dur: DURATION[preset], power, spin: Math.random() < 0.5 ? 1 : -1, seed: rand(0, 40), reach: 0, tilt: rand(-0.45, -0.2), flat: rand(0.5, 0.6) }
  }

  function play(preset: NebulaPreset, at: { x: number, y: number }, power: number) {
    const cx = shape.x + shape.w / 2
    const cy = shape.y + shape.h / 2
    if (preset === 'supernova') {
      const c = cloudAt(NOVA, at.x, at.y, preset, power)
      c.reach = clamp(spaceAt(at.x, at.y) * 0.9, 46, 150)
      clouds.push(c)
      for (let i = 0; i < 70 * power; i++) {
        const a = rand(0, TAU)
        const v = c.reach * rand(0.9, 2.6) * (0.4 + 0.6 * Math.random())
        addStar({ mode: SPARK, x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.8, 1.9), z: rand(0.4, 1), size: Math.random() ** 2 * 0.7, bright: rand(0.5, 1.1), tone: Math.floor(rand(0, 5)) })
      }
      sprinkle(Math.round(26 * power), c.dur)
      return
    }
    const kind = preset === 'galaxy' ? GALAXY : COLLAPSE
    const c = cloudAt(kind, cx, cy, preset, power)
    const want = Math.max(84, shape.w * 0.5 + 60, shape.h * 0.5 / c.flat + 50)
    c.reach = Math.max(40, Math.min(want, spaceAt(cx, cy, c.flat * 1.25) * (kind === GALAXY ? 0.78 : 0.92)))
    clouds.push(c)
    if (kind === GALAXY) {
      for (let i = 0; i < 170 * power; i++) {
        const r = clamp(-Math.log(1 - Math.random() * 0.95) * 0.32, 0.05, 1.1)
        const onArm = Math.random() < 0.78
        const th = onArm ? (i % 2) * Math.PI - 1.25 * Math.log(r + 0.03) + gauss() * 0.22 : rand(0, TAU)
        const young = onArm && r > 0.25
        addStar({ mode: ORBIT, cloud: c, x: cx, y: cy, r, th, life: c.dur * rand(0.75, 1), z: 0.5, size: Math.random() ** 4, bright: rand(0.35, 1), tone: r < 0.2 ? 1 : young ? (Math.random() < 0.7 ? 4 : 0) : Math.floor(rand(0, 4)) })
      }
      sprinkle(Math.round(30 * power), c.dur)
    }
    else {
      for (let i = 0; i < 110 * power; i++) {
        addStar({ mode: INFALL, cloud: c, x: cx, y: cy, r: rand(0.35, 1.2), th: rand(0, TAU), life: c.dur, z: 0.6, size: Math.random() ** 3, bright: rand(0.4, 1), tone: Math.floor(rand(0, 5)) })
      }
    }
  }

  function onDisc(c: Cloud, r: number, th: number, out: Star) {
    const qx = Math.cos(th) * r
    const qy = Math.sin(th) * r * c.flat
    const cs = Math.cos(c.tilt)
    const sn = Math.sin(c.tilt)
    out.x = c.x + cs * qx - sn * qy
    out.y = c.y + sn * qx + cs * qy
  }

  /** Keeps the field round a drifting element populated, wrapping round the room */
  function tendField(dt: number) {
    const want = Math.round(52 * drift * (toValue(options).intensity ?? 1))
    let have = 0
    for (const s of stars) if (s.mode === FIELD && s.life > 50) have++
    if (have < want && Math.random() < dt * 30) {
      const before = stars.length
      sprinkle(1, 1)
      const s = stars[before]
      if (s) s.life = 99
    }
  }

  function moveStar(s: Star, dt: number) {
    s.age += dt
    const c = s.cloud
    if (s.mode === ORBIT && c) {
      onDisc(c, s.r * c.reach * galaxyScale(c.age, c.dur), s.th + c.spin * windAt(s.r, c.age), s)
    }
    else if (s.mode === INFALL && c) {
      const r = s.r * infallAt(c.age / c.dur)
      onDisc(c, r * c.reach, s.th + c.spin * 2.2 * c.age / (0.12 + r), s)
      // Swallowed at the ring
      if (r < 0.11) s.life = Math.min(s.life, s.age + 0.12)
    }
    else if (s.mode === SPARK) {
      const k = Math.exp(-dt * 2.6)
      s.vx *= k
      s.vy *= k
      s.x += s.vx * dt
      s.y += s.vy * dt
    }
    else if (!reduced) {
      // Near stars cross the view faster than far ones
      const v = 3 + 17 * s.z * s.z
      s.x += WIND.x * v * dt
      s.y += WIND.y * v * dt
      if (s.life > 50) {
        if (s.x > room.right) s.x = room.left
        if (s.y < room.top) s.y = room.bottom
      }
    }
  }

  function drawStar(ctx: CanvasRenderingContext2D, s: Star, dark: boolean) {
    const fadeIn = smooth(0, s.mode === FIELD ? 0.5 : 0.12, s.age)
    const fadeOut = s.life > 50 ? smooth(0, 0.6, drift) : 1 - smooth(s.life * 0.65, s.life, s.age)
    const edge = smooth(4, 26, Math.min(s.x - room.left, room.right - s.x, s.y - room.top, room.bottom - s.y))
    const twinkle = 0.72 + 0.28 * Math.sin(time * (2.2 + s.phase) + s.phase * 5)
    let level = s.bright * fadeIn * fadeOut * edge * twinkle
    const inside = s.x > shape.x && s.x < shape.x + shape.w && s.y > shape.y && s.y < shape.y + shape.h
    if (inside) level *= 0.15
    if (s.mode === INFALL && s.cloud) level *= 0.6 + 1.4 * smooth(0.5, 0.12, s.r * infallAt(s.cloud.age / s.cloud.dur))
    if (level < 0.01) return
    const size = (2.2 + 5 * s.size) * (0.55 + 0.6 * s.z) * (dark ? 1 : 0.8)
    if (s.mode === SPARK) {
      const len = Math.min(0.045, 14 / (Math.hypot(s.vx, s.vy) + 1))
      ctx.globalAlpha = clamp(level * 0.45)
      ctx.strokeStyle = rgba(tones[s.tone]!)
      ctx.lineWidth = size * 0.22
      ctx.beginPath()
      ctx.moveTo(s.x - s.vx * len, s.y - s.vy * len)
      ctx.lineTo(s.x, s.y)
      ctx.stroke()
    }
    ctx.globalAlpha = clamp(level)
    ctx.drawImage(sprites[s.tone]!, s.x - size, s.y - size, size * 2, size * 2)
    if (s.bright > 0.95 && s.size > 0.45 && s.mode !== SPARK) {
      const k = size * 2.6
      ctx.globalAlpha = clamp(level * 0.55)
      ctx.drawImage(spikes[s.tone]!, s.x - k, s.y - k, k * 2, k * 2)
    }
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx || !light) return stop()
    const dt = clamp((now - last) / 1000, 0.001, 0.04)
    last = now
    if (!reduced) time += dt
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = cv.offsetWidth
    const h = cv.offsetHeight
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
    }
    measure(cv)

    for (const c of clouds) c.age += dt
    keep(clouds, c => c.age < c.dur)
    const easing = drift !== driftGoal
    drift += (driftGoal - drift) * (1 - Math.exp(-dt * (reduced ? 6 : 2.2)))
    if (Math.abs(drift - driftGoal) < 0.003) drift = driftGoal
    if (drift > 0 && !reduced) tendField(dt)
    for (const s of stars) moveStar(s, dt)
    keep(stars, s => s.age < s.life && (s.life < 50 || drift > 0.003))

    shown.length = 0
    if (drift > 0.003) {
      driftCloud.power = drift
      driftCloud.age = reduced ? driftCloud.seed : time
      shown.push(driftCloud)
    }
    for (const c of clouds) {
      if (shown.length >= MAX_CLOUDS) break
      // Reduced motion: still gas round the outline that only brightens and fades
      if (c.kind === DRIFT) shown.push({ ...c, age: c.seed, power: c.power * smooth(0, 0.3, c.age) * (1 - smooth(0.6, CALM, c.age)) })
      else shown.push(c)
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = light.dark ? 'lighter' : 'source-over'
    if (shown.length) {
      const gas = gasRenderer()
      if (gas) gas.render(ctx, w, h, shown, light, shape, room, time)
      else plain(ctx)
    }
    ctx.lineCap = 'round'
    for (const s of stars) drawStar(ctx, s, light.dark)
    ctx.globalAlpha = 1

    const moving = clouds.length > 0 || stars.some(s => s.life < 50) || easing || (drift > 0 && !reduced)
    if (moving) raf = requestAnimationFrame(tick)
    // A still drift stays drawn without a loop
    else if (drift <= 0) stop()
  }

  /** Without WebGL 2: soft glows where the gas would be */
  function plain(ctx: CanvasRenderingContext2D) {
    for (const c of shown) {
      const level = c.kind === DRIFT ? c.power * 0.5 : c.power * Math.sin(Math.PI * clamp(c.age / c.dur)) * 0.7
      const x = c.kind === DRIFT ? shape.x + shape.w / 2 : c.x
      const y = c.kind === DRIFT ? shape.y + shape.h / 2 : c.y
      const r = c.kind === DRIFT ? Math.max(shape.w, shape.h) * 0.5 + 40 : c.reach
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, rgba(light!.gold, level * 0.6))
      g.addColorStop(0.4, rgba(light!.rose, level * 0.3))
      g.addColorStop(0.75, rgba(light!.violet, level * 0.15))
      g.addColorStop(1, rgba(light!.teal, 0))
      ctx.globalAlpha = 1
      ctx.fillStyle = g
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
  }

  function run() {
    active.value = true
    if (!themes) {
      // A theme switch recolours a drift that is already there
      themes = new MutationObserver(() => {
        const host = canvas.value?.parentElement
        if (!host || !light) return
        light = undefined
        useLight(host, driftColor ?? toValue(options).color)
        run()
      })
      themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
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
    themes = undefined
    clouds.length = stars.length = 0
    drift = driftGoal = 0
    light = undefined
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /** Fires an effect. `origin` is in client coordinates; without one it starts at the element's centre */
  function trigger(origin?: NebulaOrigin, burst: NebulaBurst = {}) {
    const cv = canvas.value
    const host = burst.target ?? target()
    if (!cv || !host || typeof window === 'undefined') return
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    if (!power) return
    el = host
    const box = measure(cv)
    if (!shape.w || !shape.h) return
    useLight(cv.parentElement ?? el, burst.color ?? opts.color)
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const at = origin
      ? { x: clamp(origin.x - box.left, shape.x, shape.x + shape.w), y: clamp(origin.y - box.top, shape.y, shape.y + shape.h) }
      : { x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 }
    if (clouds.length >= MAX_CLOUDS - 1) clouds.shift()
    if (reduced) clouds.push({ kind: DRIFT, x: 0, y: 0, age: 0, dur: CALM, power: power * 0.8, spin: 1, seed: rand(0, 40), reach: 0, tilt: 0, flat: 1 })
    else play(burst.preset ?? 'galaxy', at, 0.55 + power * 0.45)
    run()
  }

  /** Holds a slow drifting nebula round the element while above 0, up to 1; 0 lets it thin out */
  function setDrift(level: number, opts: Pick<NebulaBurst, 'color' | 'target'> = {}) {
    const cv = canvas.value
    if (!cv || typeof window === 'undefined') return
    driftGoal = clamp(level) * clamp(toValue(options).intensity ?? 1, 0, 2) ** 0.5
    if (!driftGoal && !active.value) return
    if (driftGoal) {
      el = opts.target ?? target() ?? el
      if (!el) return
      driftColor = opts.color ?? toValue(options).color
      measure(cv)
      useLight(cv.parentElement ?? el, driftColor)
      reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    }
    run()
  }

  onBeforeUnmount(stop)

  return { trigger, setDrift, stop, active }
}
