import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface WaterSplashOptions {
  /** Any CSS colour, `var(--ui-info)` included */
  color?: string
  /** Scales the number of drops, 0–2 */
  intensity?: number
}

export interface WaterSplashOrigin {
  x: number
  y: number
}

/**
 * - `splash`: a crown of drops thrown up from the origin that fall and ripple on the element's bottom edge
 * - `drip`: drops bead on the outline, run down the sides and drip off the bottom
 * - `ripple`: calm concentric rings from the origin
 * - `rain`: a short shower onto the element's top edge, splatting, with a few drops running down
 */
export type WaterSplashPreset = 'splash' | 'drip' | 'ripple' | 'rain'

export interface WaterSplashBurst {
  preset?: WaterSplashPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to draw around; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

interface Rgb { r: number, g: number, b: number }
interface Paint { body: Rgb, rim: Rgb, hi: Rgb, shade: Rgb }
interface EdgePoint { x: number, y: number, nx: number, ny: number }

interface Geometry {
  w: number
  h: number
  radius: number
  perimeter: number
  /** Offset of the element inside the canvas, in CSS px */
  ox: number
  oy: number
}

interface Drop {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  age: number
  life: number
  /** Canvas y where the drop lands and ripples, NaN for none */
  floor: number
  x0: number
  x1: number
  /** Throws up tiny drops when it lands */
  spray: boolean
  /** Set for rain: the element it falls on, which can get a runner */
  host?: Geometry
  paint: Paint
}

interface Bead {
  g: Geometry
  s: number
  s0: number
  dir: 1 | -1
  v: number
  r: number
  age: number
  /** Time spent hanging from the bottom edge, -1 while still running */
  hang: number
  /** Age at which a bead that stays put has dried up, 0 for a runner */
  dry: number
  paint: Paint
}

interface Ring {
  x: number
  y: number
  radius: number
  /** Vertical squash, 1 for a circle */
  flat: number
  width: number
  age: number
  life: number
  paint: Paint
}

interface Shower {
  g: Geometry
  paint: Paint
  age: number
  life: number
  rate: number
  carry: number
}

interface Glow {
  g: Geometry
  age: number
  life: number
  paint: Paint
}

const GRAVITY = 900
const DRAG = 0.5
const MAX_DROPS = 260
const MAX_BEADS = 24
const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${Math.max(0, Math.min(1, a))})`
const easeOut = (t: number) => 1 - (1 - t) ** 3

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolveColor(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  if (!computed) return undefined
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c) return undefined
  c.fillStyle = '#000'
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? { r: r!, g: g!, b: b! } : undefined
}

function isDark(host: Element) {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg').trim()
  const rgb = bg ? resolveColor(host, bg) : undefined
  if (rgb) return 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b < 128
  return matchMedia('(prefers-color-scheme: dark)').matches
}

/** Point and outward normal at arc length `s` along a rounded rect, clockwise from the top-left */
function edgeAt(g: Geometry, s: number): EdgePoint {
  const { w, h, radius: r } = g
  const arc = (Math.PI / 2) * r
  const segs = [w - 2 * r, arc, h - 2 * r, arc, w - 2 * r, arc, h - 2 * r, arc]
  let d = ((s % g.perimeter) + g.perimeter) % g.perimeter
  let i = 0
  while (i < 7 && d > segs[i]!) d -= segs[i++]!
  const corner = (cx: number, cy: number, from: number) => {
    const a = from + (r ? d / r : 0)
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }
  }
  switch (i) {
    case 0: return { x: r + d, y: 0, nx: 0, ny: -1 }
    case 1: return corner(w - r, r, -Math.PI / 2)
    case 2: return { x: w, y: r + d, nx: 1, ny: 0 }
    case 3: return corner(w - r, h - r, 0)
    case 4: return { x: w - r - d, y: h, nx: 0, ny: 1 }
    case 5: return corner(r, h - r, Math.PI / 2)
    case 6: return { x: 0, y: h - r - d, nx: -1, ny: 0 }
    default: return corner(r, r, Math.PI)
  }
}

/** Arc length of the outline point nearest to (x, y), in element coordinates */
function nearestEdge(g: Geometry, x: number, y: number) {
  let best = 0
  let dist = Infinity
  for (let i = 0; i < 96; i++) {
    const s = (i / 96) * g.perimeter
    const p = edgeAt(g, s)
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d < dist) {
      dist = d
      best = s
    }
  }
  return best
}

/** Height of the top edge at x (element coordinates), following the corner radius */
function topAt(g: Geometry, x: number) {
  const r = g.radius
  const d = x < r ? r - x : x > g.w - r ? x - (g.w - r) : 0
  return d ? r - Math.sqrt(Math.max(0, r * r - d * d)) : 0
}

/**
 * Draws water drops, ripples and drips on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it for the drops.
 */
export function useWaterSplash(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<WaterSplashOptions> = {},
) {
  const active = ref(false)
  let drops: Drop[] = []
  let beads: Bead[] = []
  let rings: Ring[] = []
  let showers: Shower[] = []
  let glows: Glow[] = []
  let dark = true
  let dpr = 1
  let cw = 0
  let ch = 0
  let raf = 0
  let last = 0

  function sizeCanvas(cv: HTMLCanvasElement) {
    const host = cv.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, 3)
    cw = host.width
    ch = host.height
    const pw = Math.round(cw * dpr)
    const ph = Math.round(ch * dpr)
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw
      cv.height = ph
    }
    return host
  }

  function measure(el: HTMLElement, host: DOMRect): Geometry {
    const rect = el.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
    const perimeter = 2 * (w + h - 4 * radius) + 2 * Math.PI * radius
    return { w, h, radius, perimeter, ox: rect.left - host.left, oy: rect.top - host.top }
  }

  function paintOf(c: Rgb): Paint {
    return dark
      ? { body: mix(c, WHITE, 0.12), rim: mix(c, WHITE, 0.5), hi: WHITE, shade: mix(c, BLACK, 0.5) }
      : { body: c, rim: mix(c, BLACK, 0.32), hi: WHITE, shade: mix(c, BLACK, 0.55) }
  }

  function drop(d: Omit<Drop, 'age' | 'x0' | 'x1' | 'floor' | 'spray'> & Partial<Drop>) {
    if (drops.length >= MAX_DROPS) return
    drops.push({ age: 0, floor: NaN, x0: -Infinity, x1: Infinity, spray: false, ...d })
  }

  function ring(x: number, y: number, radius: number, flat: number, life: number, paint: Paint, delay = 0, width = 1.2) {
    rings.push({ x, y, radius, flat, width, age: -delay, life, paint })
  }

  /** A bead at arc length `s` that runs down the outline and drips off the bottom */
  function bead(g: Geometry, s: number, paint: Paint, r: number, delay = 0) {
    if (beads.length >= MAX_BEADS) return
    const p = edgeAt(g, s)
    // Tangent of the clockwise outline is (-ny, nx): pick the way that goes down, or outwards along the top
    const ty = p.nx
    const tx = -p.ny
    const dir: 1 | -1 = Math.abs(ty) > 0.2 ? (ty > 0 ? 1 : -1) : (tx * (p.x - g.w / 2) >= 0 ? 1 : -1)
    // Out on the flat top, away from a corner, a bead just sits and dries up
    const flat = p.ny < -0.85 && Math.min(p.x, g.w - p.x) > g.radius + 22
    beads.push({ g, s, s0: s, dir, v: 0, r, age: -delay, hang: p.ny > 0.85 ? 0 : -1, dry: flat ? rand(0.7, 1.2) : 0, paint })
  }

  /** The highest a drop thrown up from canvas y can go without leaving the canvas */
  const maxUp = (y: number) => Math.sqrt(2 * GRAVITY * Math.max(8, y - 8))

  function spawnSplash(g: Geometry, x: number, y: number, paint: Paint, intensity: number) {
    const floor = g.oy + g.h
    const count = Math.max(6, Math.round(22 * intensity))
    const cap = maxUp(y)
    for (let i = 0; i < count; i++) {
      // Bigger drops fly slower and lower
      const r = rand(1.2, 3.4)
      const a = -Math.PI / 2 + (Math.random() + Math.random() - 1) * 1.15
      const v = Math.min(cap, rand(200, 380) * (1.25 - r / 6))
      drop({
        x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 2,
        vx: Math.cos(a) * v * 1.15, vy: Math.sin(a) * v,
        r, life: 1.6, paint,
        floor, x0: g.ox - 4, x1: g.ox + g.w + 4, spray: r > 2.4,
        age: -rand(0, 0.04),
      })
    }
    // Fine mist that slows quickly
    for (let i = 0; i < Math.round(8 * intensity); i++) {
      const a = -Math.PI / 2 + rand(-1.4, 1.4)
      const v = rand(120, 260)
      drop({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(0.6, 1), life: rand(0.35, 0.6), paint })
    }
    ring(x, y, 16 + 6 * intensity, 0.42, 0.5, paint, 0, 1.6)
    ring(x, y, 26 + 8 * intensity, 0.42, 0.7, paint, 0.08, 1)
  }

  function spawnDrip(g: Geometry, paint: Paint, origin: number | undefined, intensity: number) {
    const count = Math.max(3, Math.round(7 * intensity))
    for (let i = 0; i < count; i++) {
      const s = origin === undefined ? rand(0, g.perimeter) : origin + (Math.random() + Math.random() - 1) * g.perimeter * 0.2
      bead(g, s, paint, rand(1.8, 3.2), rand(0, 0.18))
    }
    // A brief sheen on the outline as the water wets it
    glows.push({ g, age: 0, life: 0.5, paint })
  }

  function spawnRipple(x: number, y: number, g: Geometry, paint: Paint, intensity: number) {
    // Rings stop short of the canvas edge rather than being cut off by it
    const room = Math.min(x, cw - x, y, ch - y) - 6
    const reach = Math.max(12, Math.min(Math.max(g.w, g.h) * 0.5 + 18, room))
    const n = intensity > 1.3 ? 4 : 3
    for (let i = 0; i < n; i++) ring(x, y, reach * (1 - i * 0.14), 1, 1.1 - i * 0.12, paint, i * 0.16, 1.6 - i * 0.25)
  }

  function spawnRain(g: Geometry, paint: Paint, intensity: number) {
    showers.push({ g, paint, age: 0, life: 0.5 + 0.35 * intensity, rate: 36 + 44 * intensity, carry: 0 })
  }

  function rainDrop(sh: Shower) {
    const { g } = sh
    const lx = rand(2, g.w - 2)
    const vx = rand(-20, 10)
    drop({
      x: g.ox + lx - vx * 0.12, y: rand(-8, 4),
      vx, vy: rand(420, 560),
      r: rand(1.2, 2.1), life: 1.2, paint: sh.paint,
      floor: g.oy + topAt(g, lx), x0: g.ox, x1: g.ox + g.w, spray: true, host: g,
    })
  }

  /** A drop reached its floor: ripple, a few tiny drops, and on the top edge sometimes a runner */
  function land(d: Drop) {
    const top = !!d.host
    ring(d.x, d.floor, d.r * 3.5 + 5, 0.3, 0.45, d.paint, 0, Math.min(1.4, 0.5 + d.r * 0.3))
    if (d.spray) {
      const n = top ? 2 + (Math.random() < 0.5 ? 1 : 0) : 2
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1
        drop({
          x: d.x, y: d.floor - 0.5,
          vx: side * rand(30, 90), vy: -rand(70, top ? 150 : 120),
          r: Math.max(0.6, d.r * rand(0.3, 0.45)), life: 0.6, paint: d.paint,
          floor: d.floor, x0: d.x0, x1: d.x1,
        })
      }
    }
    if (d.host && Math.random() < 0.16) bead(d.host, nearestEdge(d.host, d.x - d.host.ox, d.floor - d.host.oy), d.paint, rand(1.6, 2.4))
  }

  /** A teardrop: round head towards `angle`, the tail stretched behind it by speed */
  function drawDrop(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, r: number, len: number, paint: Paint, alpha: number) {
    if (alpha <= 0.01 || r <= 0) return
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const shape = (dx: number, dy: number) => {
      ctx.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, dpr * (x + dx), dpr * (y + dy))
      ctx.beginPath()
      if (len < r * 1.15) ctx.arc(0, 0, r, 0, Math.PI * 2)
      else {
        ctx.moveTo(0, -r)
        ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2)
        ctx.quadraticCurveTo(-len * 0.45, r * 0.9, -len, 0)
        ctx.quadraticCurveTo(-len * 0.45, -r * 0.9, 0, -r)
      }
    }
    if (!dark && r > 1.4) {
      shape(0.5, 1.2)
      ctx.fillStyle = rgba(paint.shade, alpha * 0.16)
      ctx.fill()
    }
    shape(0, 0)
    ctx.fillStyle = rgba(paint.body, alpha * (dark ? 0.42 : 0.3))
    ctx.fill()
    ctx.strokeStyle = rgba(paint.rim, alpha * (dark ? 0.85 : 0.9))
    ctx.lineWidth = r > 1.4 ? Math.min(1, 0.35 + r * 0.16) : 0.6
    ctx.stroke()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (r < 1) return
    // Light from the top left: a specular dot, and a caustic glint on the far side
    ctx.fillStyle = rgba(paint.hi, alpha * 0.95)
    ctx.beginPath()
    ctx.arc(x - r * 0.38, y - r * 0.38, Math.max(0.5, r * 0.3), 0, Math.PI * 2)
    ctx.fill()
    if (r > 1.8) {
      ctx.strokeStyle = rgba(dark ? paint.hi : paint.rim, alpha * (dark ? 0.45 : 0.35))
      ctx.lineWidth = Math.max(0.5, r * 0.18)
      ctx.beginPath()
      ctx.arc(x, y, r * 0.62, 0.2 * Math.PI, 0.65 * Math.PI)
      ctx.stroke()
    }
  }

  /** Fades drops out near the canvas edge instead of cutting them off */
  const edgeFade = (x: number, y: number) => Math.max(0, Math.min(1, x / 14, (cw - x) / 14, y / 14, (ch - y) / 14))

  function drawBead(ctx: CanvasRenderingContext2D, b: Bead, dt: number) {
    const { g } = b
    b.age += dt
    if (b.age < 0) return
    const grow = Math.min(1, b.age / 0.18)
    if (b.dry) {
      const k = Math.max(0, 1 - Math.max(0, b.age - b.dry + 0.35) / 0.35)
      if (b.age >= b.dry) b.age = Infinity
      const p = edgeAt(g, b.s)
      const r = b.r * (0.4 + 0.6 * grow) * (0.5 + 0.5 * k)
      drawDrop(ctx, g.ox + p.x + p.nx * r * 0.5, g.oy + p.y + p.ny * r * 0.5, 0, r, r, b.paint, k)
      return
    }
    if (b.hang < 0 && grow >= 1) {
      const p = edgeAt(g, b.s)
      // Pulled along by the downward part of the tangent, with a little creep on the flat top
      const pull = Math.max(0.18, Math.abs(p.nx))
      b.v += (GRAVITY * 0.32 * pull - b.v * 2.2) * dt
      b.s += b.dir * b.v * dt
      if (edgeAt(g, b.s).ny > 0.85) b.hang = 0
      else if (b.age > 2.4) b.dry = b.age + 0.35
    }
    else if (b.hang >= 0) b.hang += dt

    // Wet trail behind a runner, drying from the start
    const run = (b.s - b.s0) * b.dir
    if (run > 2) {
      const dry = b.hang > 0 ? Math.min(1, b.hang / 0.6) : 0
      ctx.beginPath()
      const steps = Math.ceil(run / 4)
      for (let i = 0; i <= steps; i++) {
        const p = edgeAt(g, b.s0 + (b.dir * run * i) / steps)
        const x = g.ox + p.x + p.nx * 0.6
        const y = g.oy + p.y + p.ny * 0.6
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      ctx.strokeStyle = rgba(b.paint.rim, (dark ? 0.35 : 0.3) * (1 - dry))
      ctx.lineWidth = b.r * 0.7
      ctx.stroke()
    }

    const p = edgeAt(g, b.s)
    if (b.hang < 0) {
      const tx = -p.ny * b.dir
      const ty = p.nx * b.dir
      const r = b.r * (0.4 + 0.6 * grow)
      const lift = r * 0.55
      drawDrop(ctx, g.ox + p.x + p.nx * lift, g.oy + p.y + p.ny * lift, Math.atan2(ty, tx), r, r * (1.2 + Math.min(1.2, b.v / 90)), b.paint, 1)
      return
    }
    // Hanging: swells and stretches down, then lets go
    const t = Math.min(1, b.hang / 0.35)
    const r = b.r * (1 + 0.25 * t)
    const x = g.ox + p.x
    const y = g.oy + p.y + r * (0.5 + 0.9 * t * t)
    if (b.hang >= 0.35) {
      drop({ x, y: y + 1, vx: 0, vy: 50, r, life: 1.2, paint: b.paint })
      b.age = Infinity
      return
    }
    // Neck back up to the edge
    drawDrop(ctx, x, y, Math.PI / 2, r, r + (y - g.oy - p.y), b.paint, 1)
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    for (const gl of glows) {
      gl.age += dt
      const k = Math.max(0, 1 - gl.age / gl.life)
      if (k <= 0) continue
      const { g } = gl
      ctx.beginPath()
      ctx.roundRect(g.ox, g.oy, g.w, g.h, g.radius)
      ctx.strokeStyle = rgba(gl.paint.body, k * k * (dark ? 0.28 : 0.2))
      ctx.lineWidth = 6
      ctx.stroke()
      ctx.strokeStyle = rgba(gl.paint.rim, k * k * 0.7)
      ctx.lineWidth = 1.1
      ctx.stroke()
    }

    for (const rg of rings) {
      rg.age += dt
      if (rg.age < 0 || rg.age > rg.life) continue
      const t = rg.age / rg.life
      const rx = rg.radius * easeOut(t)
      const a = (1 - t) ** 1.6
      ctx.beginPath()
      ctx.ellipse(rg.x, rg.y, Math.max(0.5, rx), Math.max(0.3, rx * rg.flat), 0, 0, Math.PI * 2)
      ctx.strokeStyle = rgba(rg.paint.rim, a * (dark ? 0.8 : 0.75))
      ctx.lineWidth = rg.width * (1 - 0.5 * t)
      ctx.stroke()
      if (rx > 4) {
        // A faint lit inner edge gives the ring some depth
        ctx.beginPath()
        ctx.ellipse(rg.x, rg.y + rx * rg.flat * 0.12, rx * 0.86, rx * rg.flat * 0.86, 0, Math.PI * 1.05, Math.PI * 1.95)
        ctx.strokeStyle = rgba(dark ? rg.paint.hi : rg.paint.body, a * (dark ? 0.3 : 0.4))
        ctx.lineWidth = rg.width * 0.7
        ctx.stroke()
      }
    }

    for (const sh of showers) {
      sh.age += dt
      if (sh.age > sh.life) continue
      // Eases in and out, so the shower starts and stops softly
      const k = Math.sin(Math.PI * Math.min(1, sh.age / sh.life))
      sh.carry += dt * sh.rate * (0.35 + 0.65 * k)
      while (sh.carry >= 1) {
        sh.carry--
        rainDrop(sh)
      }
    }

    for (const b of beads) drawBead(ctx, b, dt)

    const drag = Math.exp(-DRAG * dt)
    for (const d of drops) {
      d.age += dt
      if (d.age < 0 || d.age > d.life) continue
      const py = d.y
      d.vx *= d.r < 1.1 ? drag * drag * drag : drag
      d.vy = d.vy * drag + GRAVITY * dt
      d.x += d.vx * dt
      d.y += d.vy * dt
      if (d.vy > 0 && py <= d.floor && d.y >= d.floor && d.x >= d.x0 && d.x <= d.x1) {
        land(d)
        d.age = Infinity
        continue
      }
      if (d.y > ch + 10) {
        d.age = Infinity
        continue
      }
      const speed = Math.hypot(d.vx, d.vy)
      const life = d.age / d.life
      const alpha = Math.min(1, (1 - life) * 3) * edgeFade(d.x, d.y)
      drawDrop(ctx, d.x, d.y, Math.atan2(d.vy, d.vx), d.r, d.r * (1 + Math.min(2.6, speed / 160)), d.paint, alpha)
    }

    drops = drops.filter(d => d.age <= d.life)
    beads = beads.filter(b => b.age !== Infinity)
    rings = rings.filter(r => r.age <= r.life)
    showers = showers.filter(s => s.age <= s.life)
    glows = glows.filter(g => g.age <= g.life)
    return drops.length + beads.length + rings.length + showers.length + glows.length > 0
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    if (draw(ctx, dt)) raf = requestAnimationFrame(tick)
    else stop()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    drops = []
    beads = []
    rings = []
    showers = []
    glows = []
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /**
   * Fires an effect. `origin` is in client coordinates: a splash or ripple starts at the point itself,
   * a drip from the nearest stretch of outline. Without one: the element's centre, or all round.
   */
  function trigger(origin?: WaterSplashOrigin, burst: WaterSplashBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const preset = burst.preset ?? 'splash'
    const intensity = Math.max(0, Math.min(2, burst.intensity ?? opts.intensity ?? 1))
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const host = cv.parentElement ?? el
    dark = isDark(host)
    const color = resolveColor(host, burst.color ?? opts.color ?? 'var(--ui-info)') ?? { r: 56, g: 152, b: 236 }
    const paint = paintOf(color)
    const hostRect = sizeCanvas(cv)
    const g = measure(el, hostRect)
    const local = origin
      ? { x: origin.x - hostRect.left - g.ox, y: origin.y - hostRect.top - g.oy }
      : { x: g.w / 2, y: g.h / 2 }
    const at = { x: g.ox + local.x, y: g.oy + local.y }

    if (reduced) {
      // No moving drops: a soft sheen on the outline, and one slow ring for a ripple
      glows.push({ g, age: 0, life: 0.45, paint })
      if (preset === 'ripple') ring(at.x, at.y, 14, 1, 0.5, paint)
    }
    else if (preset === 'drip') spawnDrip(g, paint, origin ? nearestEdge(g, local.x, local.y) : undefined, intensity)
    else if (preset === 'ripple') spawnRipple(at.x, at.y, g, paint, intensity)
    else if (preset === 'rain') spawnRain(g, paint, intensity)
    else spawnSplash(g, at.x, at.y, paint, intensity)

    active.value = true
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}
