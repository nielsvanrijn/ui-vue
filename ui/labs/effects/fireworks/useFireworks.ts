import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { watchOnScreen } from '../../../motion'
import { createClipFade } from '../clip'
import { densityOf, pointOf, rectOf, scaleOf } from '../space'
import { FIREWORKS_SUPPORT } from './support'

export interface FireworksOptions {
  /** Any CSS colour, `var(--ui-primary)` included */
  color?: string
  /** Colours for the bursts of `celebrate`; the first one defaults to `color` */
  palette?: string[]
  /** Scales the number of stars and the size of the bursts, 0–2 */
  intensity?: number
}

export interface FireworksOrigin {
  x: number
  y: number
}

/**
 * - `rocket`: a rocket rises from the origin with a faint trail and bursts above the element into
 *   glittering stars that droop and twinkle out, with a crackle at the end
 * - `pop`: a small quick burst right at the origin, e.g. a checkbox or a tick
 * - `celebrate`: several staggered rockets from the top edge, peonies and rings in a few colours
 */
export type FireworksPreset = 'rocket' | 'pop' | 'celebrate'

export interface FireworksBurst {
  preset?: FireworksPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to launch from; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
  /** The element's real shape, for engines that throw light on it; false keeps it unlit */
  outline?: SVGPathElement | false
}

interface Rgb { r: number, g: number, b: number }
interface Paint { color: Rgb, core: Rgb }

type Shape = 'peony' | 'ring' | 'pop'

interface Shell {
  shape: Shape
  radius: number
  count: number
  paint: Paint
  crackle: boolean
}

const ROCKET = 0
const STAR = 1
const TRAIL = 2
const FLASH = 3

interface Particle {
  kind: number
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  drag: number
  gravity: number
  paint: Paint
  /** Glitter emitted per second, 0 for none */
  glitter: number
  carry: number
  crackle: boolean
  /** Rockets: the shell to burst into */
  shell?: Shell
}

interface Bloom {
  x: number
  y: number
  radius: number
  age: number
  life: number
  /** Fades in and out instead of flashing */
  soft: boolean
  paint: Paint
}

const GRAVITY = 140
const ROCKET_GRAVITY = 900
const MAX_PARTICLES = 900
const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`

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

/**
 * Draws fireworks on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it, above all, for the bursts.
 */
export function useFireworks(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireworksOptions> = {},
) {
  const active = ref(false)
  const fade = createClipFade()
  let particles: Particle[] = []
  let blooms: Bloom[] = []
  let dark = true
  let raf = 0
  let sight: (() => void) | undefined
  let last = 0
  let zoom = 1
  let dpr = 1
  /** A slow device gets fewer and larger stars on a coarser canvas; decided per show */
  let sparse = false
  let unwatch: (() => void) | undefined

  function sizeCanvas(cv: HTMLCanvasElement) {
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    dpr = densityOf(zoom, sparse ? 1.5 : 3)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    return host
  }

  function paintOf(color: Rgb): Paint {
    return { color, core: dark ? mix(color, WHITE, 0.75) : mix(color, BLACK, 0.2) }
  }

  function particle(kind: number, x: number, y: number, vx: number, vy: number, life: number, size: number, paint: Paint): Particle {
    return { kind, x, y, vx, vy, age: 0, life, size, drag: 0, gravity: 0, paint, glitter: 0, carry: 0, crackle: false }
  }

  /** A rocket from (x, y) that peaks at (tx, ty) and bursts there */
  function launch(x: number, y: number, tx: number, ty: number, shell: Shell, delay: number) {
    const v0 = Math.sqrt(2 * ROCKET_GRAVITY * Math.max(12, y - ty))
    const flight = v0 / ROCKET_GRAVITY
    const p = particle(ROCKET, x, y, (tx - x) / flight, -v0, flight + 0.2, 1.6, shell.paint)
    p.gravity = ROCKET_GRAVITY
    p.age = -delay
    p.shell = shell
    particles.push(p)
  }

  /** Stars flying out of (x, y); their drag sets how far they get, so `radius` is where they stop */
  function explode(x: number, y: number, s: Shell) {
    const drag = s.shape === 'pop' ? 6 : 3.6
    const tilt = rand(0, Math.PI)
    const squash = rand(0.45, 0.8)
    const count = sparse ? Math.ceil(s.count * 0.75) : s.count
    for (let i = 0; i < count; i++) {
      let dx: number
      let dy: number
      let speed = s.radius * drag
      if (s.shape === 'ring') {
        // A tilted circle, seen at an angle
        const a = (i / count) * Math.PI * 2 + rand(-0.04, 0.04)
        const u = Math.cos(a)
        const v = Math.sin(a) * squash
        dx = u * Math.cos(tilt) - v * Math.sin(tilt)
        dy = u * Math.sin(tilt) + v * Math.cos(tilt)
        speed *= rand(0.97, 1.03)
      }
      else {
        // Directions on a sphere, biased to its rim when projected, so the peony reads as a shell
        const z = rand(-1, 1) ** 3
        const a = rand(0, Math.PI * 2)
        const r = Math.sqrt(1 - z * z)
        dx = r * Math.cos(a)
        dy = r * Math.sin(a)
        speed *= rand(0.9, 1)
      }
      const pale = Math.random() < 0.2
      const paint = pale ? { color: mix(s.paint.color, dark ? WHITE : s.paint.core, 0.45), core: s.paint.core } : s.paint
      const life = s.shape === 'pop' ? rand(0.38, 0.6) : rand(0.95, 1.45)
      // A pop starts a little out from the centre, clear of the control it bursts from
      const r0 = s.shape === 'pop' ? s.radius * 0.3 : 0
      const p = particle(STAR, x + dx * r0, y + dy * r0, dx * speed, dy * speed, life, (s.shape === 'pop' ? rand(1, 1.5) : rand(1.2, 1.9)) * (sparse ? 1.15 : 1), paint)
      p.drag = drag
      p.gravity = s.shape === 'pop' ? 0.4 : 1
      p.age = -rand(0, 0.02)
      p.glitter = s.shape !== 'pop' && Math.random() < 0.4 ? sparse ? 18 : 22 : 0
      p.crackle = s.crackle && Math.random() < 0.4
      particles.push(p)
    }
    blooms.push({ x, y, radius: s.radius * (s.shape === 'pop' ? 0.9 : 0.6), age: 0, life: s.shape === 'pop' ? 0.14 : 0.2, soft: false, paint: s.paint })
  }

  function drawBloom(ctx: CanvasRenderingContext2D, b: Bloom) {
    const t = b.age / b.life
    const a = b.soft ? Math.sin(Math.PI * t) * 0.7 : (1 - t) ** 2
    const r = b.radius * (b.soft ? 0.7 + 0.3 * t : 0.6 + 0.4 * t)
    const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r)
    grad.addColorStop(0, rgba(dark ? b.paint.core : b.paint.color, a * (dark ? 0.9 : 0.35)))
    grad.addColorStop(0.4, rgba(b.paint.color, a * (dark ? 0.35 : 0.15)))
    grad.addColorStop(1, rgba(b.paint.color, 0))
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  function drawStar(ctx: CanvasRenderingContext2D, p: Particle) {
    const t = p.age / p.life
    let alpha = t < 0.7 ? 1 : (1 - (t - 0.7) / 0.3) ** 1.5
    // Twinkle out: the dying stars blink
    if (t > 0.55 && Math.random() < 0.35) alpha *= 0.15
    // A fading tail along the path, a soft halo in dark and a bright head
    const tail = 0.08
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(p.x - p.vx * tail, p.y - p.vy * tail)
    ctx.strokeStyle = rgba(p.paint.color, alpha * (dark ? 0.5 : 0.45))
    ctx.lineWidth = p.size * 0.9
    ctx.stroke()
    if (dark) {
      ctx.fillStyle = rgba(p.paint.color, alpha * 0.2)
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size * 2.6, 0, Math.PI * 2)
      ctx.fill()
    }
    // Hot white early, the colour later, as a shell burns
    const head = dark ? (t < 0.25 ? p.paint.core : mix(p.paint.core, p.paint.color, Math.min(1, (t - 0.25) * 2))) : p.paint.color
    ctx.fillStyle = rgba(head, alpha)
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size * (1 - t * 0.4), 0, Math.PI * 2)
    ctx.fill()
  }

  function drawDot(ctx: CanvasRenderingContext2D, p: Particle, alpha: number, color: Rgb) {
    ctx.fillStyle = rgba(color, alpha)
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
    ctx.fill()
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
    const cv = ctx.canvas
    ctx.clearRect(0, 0, cv.width / dpr, cv.height / dpr)
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    ctx.lineCap = 'round'

    for (const b of blooms) {
      b.age += dt
      if (b.age >= 0 && b.age <= b.life) drawBloom(ctx, b)
    }

    // Spawns during the loop land at the end and get their first step this frame
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]!
      p.age += dt
      if (p.age < 0 || p.age > p.life) continue
      const k = p.drag ? Math.exp(-p.drag * dt) : 1
      p.vx *= k
      p.vy = p.vy * k + (p.kind === ROCKET ? p.gravity : GRAVITY * p.gravity) * dt
      p.x += p.vx * dt
      p.y += p.vy * dt

      if (p.kind === ROCKET) {
        if (p.vy >= -20 || p.age >= p.life) {
          explode(p.x, p.y, p.shell!)
          p.age = p.life + 1
          continue
        }
        if (particles.length < MAX_PARTICLES) {
          const s = particle(TRAIL, p.x + rand(-0.8, 0.8), p.y, rand(-12, 12), rand(10, 50), rand(0.2, 0.42), rand(0.6, 1), p.paint)
          s.gravity = 0.6
          s.drag = 2
          particles.push(s)
        }
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022)
        ctx.strokeStyle = rgba(p.paint.color, dark ? 0.35 : 0.25)
        ctx.lineWidth = 4
        ctx.stroke()
        ctx.strokeStyle = rgba(p.paint.core, 1)
        ctx.lineWidth = 1.6
        ctx.stroke()
      }
      else if (p.kind === STAR) {
        drawStar(ctx, p)
        if (p.glitter && particles.length < MAX_PARTICLES) {
          p.carry += dt * p.glitter
          while (p.carry >= 1) {
            p.carry--
            const g = particle(FLASH, p.x + rand(-1.5, 1.5), p.y + rand(-1.5, 1.5), p.vx * 0.1, p.vy * 0.1, rand(0.18, 0.4), rand(0.5, 0.85), p.paint)
            g.gravity = 0.5
            g.drag = 3
            particles.push(g)
          }
        }
        // Crackle: a dying star pops into a few tiny flashes
        if (p.crackle && p.age + dt > p.life * 0.88) {
          p.crackle = false
          for (let j = 0; j < 3 && particles.length < MAX_PARTICLES; j++) {
            const c = particle(FLASH, p.x + rand(-7, 7), p.y + rand(-7, 7), 0, 0, rand(0.05, 0.11), rand(1, 1.6), p.paint)
            c.age = -rand(0, 0.12)
            particles.push(c)
          }
        }
      }
      else if (p.kind === TRAIL) {
        const t = p.age / p.life
        drawDot(ctx, p, (1 - t) * (dark ? 0.6 : 0.45), dark ? mix(p.paint.core, p.paint.color, t) : p.paint.color)
      }
      else {
        const t = p.age / p.life
        const blink = Math.random() < 0.3 ? 0.3 : 1
        drawDot(ctx, p, (1 - t * t) * blink, dark ? (t < 0.5 ? WHITE : p.paint.core) : p.paint.core)
      }
    }

    // Compact in place
    let w = 0
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]!
      if (p.age <= p.life) particles[w++] = p
    }
    particles.length = w
    if (blooms.some(b => b.age > b.life)) blooms = blooms.filter(b => b.age <= b.life)
    return particles.length + blooms.length > 0
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (sparse && now - last < 12) return void (raf = requestAnimationFrame(tick))
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    const busy = draw(ctx, dt)
    fade.apply(ctx)
    if (busy) raf = requestAnimationFrame(tick)
    else stop()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    unwatch = void unwatch?.()
    sight?.()
    sight = undefined
    particles = []
    blooms = []
    fade.reset()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /**
   * Fires fireworks. `origin` is in client coordinates: a rocket launches from it (from the top centre
   * of the element without one; a press inside lifts to its top edge), a pop bursts there (at the element's centre without one).
   */
  function trigger(origin?: FireworksOrigin, burst: FireworksBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    if (!raf) sparse = levelOf(FIREWORKS_SUPPORT) !== 'full'
    const opts = toValue(options)
    const preset = burst.preset ?? 'rocket'
    const intensity = Math.max(0, Math.min(2, burst.intensity ?? opts.intensity ?? 1))
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const host = cv.parentElement ?? el
    dark = isDark(host)
    const css = burst.color ?? opts.color ?? 'var(--ui-primary)'
    const fallback = { r: 96, g: 165, b: 250 }
    const paint = paintOf(resolveColor(host, css) ?? fallback)

    const hostRect = sizeCanvas(cv)
    const rect = rectOf(el, zoom)
    const ox = rect.left - hostRect.left
    const oy = rect.top - hostRect.top
    const w = rect.width
    const h = rect.height
    const { left, right } = fade.room(cv)
    // Room above the element, where the shells burst
    const room = Math.max(24, oy)
    const from = origin && pointOf(origin, zoom)
    const at = from
      ? { x: from.x - hostRect.left, y: from.y - hostRect.top }
      : undefined
    const size = 0.75 + 0.25 * intensity

    if (preset === 'pop') {
      const x = at?.x ?? ox + w / 2
      const y = at?.y ?? oy + h / 2
      const radius = 34 * size
      if (reduced) blooms.push({ x, y, radius, age: 0, life: 0.45, soft: true, paint })
      else explode(x, y, { shape: 'pop', radius, count: Math.max(6, Math.round(18 * intensity)), paint, crackle: false })
    }
    else if (preset === 'celebrate') {
      const list = opts.palette?.length ? opts.palette : [css, 'var(--ui-warning)', 'var(--ui-success)', 'var(--ui-error)']
      const paints = list.map((c, i) => i === 0 && !opts.palette?.length ? paint : paintOf(resolveColor(host, c) ?? fallback))
      const shells = Math.max(2, Math.round(4 * Math.min(1.5, intensity)))
      // Spread the launches over the width in a shuffled order, so neighbours don't fire in turn
      const slots = Array.from({ length: shells }, (_, i) => i).sort(() => Math.random() - 0.5)
      for (let i = 0; i < shells; i++) {
        const f = (slots[i]! + 0.5) / shells
        const radius = Math.min(rand(26, 40) * size, room * 0.45)
        const tx = Math.max(left + radius, Math.min(right - radius, ox - radius * 0.4 + f * (w + radius * 0.8) + rand(-8, 8)))
        const ty = Math.max(radius + 4, oy - room * rand(0.35, 0.7))
        const p = paints[i % paints.length]!
        if (reduced) {
          blooms.push({ x: tx, y: ty, radius: radius * 1.2, age: -i * 0.12, life: 0.6, soft: true, paint: p })
          continue
        }
        const x = ox + w * (0.15 + 0.7 * f)
        launch(x, oy + 2, tx, ty, { shape: i % 3 === 1 ? 'ring' : 'peony', radius, count: Math.round(rand(26, 34) * intensity) + 4, paint: p, crackle: i % 2 === 0 }, i * 0.16 + rand(0, 0.06))
      }
    }
    else {
      // From above the press point, so the rocket doesn't cross the element's content
      const x = at ? Math.max(ox, Math.min(ox + w, at.x)) : ox + w / 2
      const y = oy
      const radius = Math.min(52 * size, room * 0.5)
      const tx = Math.max(left + radius, Math.min(right - radius, x + rand(-10, 10)))
      const ty = Math.max(radius + 4, oy - room * 0.62)
      if (reduced) blooms.push({ x: tx, y: ty, radius: radius * 1.3, age: 0, life: 0.6, soft: true, paint })
      else launch(x, y, tx, ty, { shape: 'peony', radius, count: Math.round(44 * intensity) + 6, paint, crackle: true }, 0)
    }
    active.value = true
    // Out of view it ends at once
    sight ??= watchOnScreen(cv, on => on || stop())
    if (!raf) {
      last = performance.now()
      unwatch = watchPace()
      raf = requestAnimationFrame(tick)
    }
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}
