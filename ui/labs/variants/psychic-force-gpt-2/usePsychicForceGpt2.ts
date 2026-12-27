import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export type PsychicPreset = 'pulse' | 'lift' | 'focus'
export interface PsychicOrigin { x: number, y: number }
export interface PsychicOptions {
  color?: string
  intensity?: number
  /** Optional motion layer containing both the canvas and the target. */
  wrapper?: HTMLElement | null
}
export interface PsychicBurst {
  preset?: PsychicPreset
  color?: string
  target?: HTMLElement
  intensity?: number
}

const tau = 2 * Math.PI
const unit = (v: number) => Math.min(1, Math.max(0, v))
function smooth(v: number) {
  const x = unit(v)
  return x * x * (3 - 2 * x)
}

function palette(host: HTMLElement, css: string) {
  const probe = document.createElement('span')
  probe.hidden = true
  host.append(probe)
  function resolve(value: string) {
    probe.style.color = value
    return getComputedStyle(probe).color
  }
  const theme = host.closest('.dark, .light')
  const dark = theme ? theme.classList.contains('dark') : matchMedia('(prefers-color-scheme: dark)').matches
  const body = resolve(css)
  const core = resolve(`color-mix(in oklab, ${body} ${dark ? '18%, white' : '75%, black'})`)
  const fringe = resolve(`oklch(from ${body} l c calc(h + 28))`)
  probe.remove()

  const bloom = document.createElement('canvas')
  bloom.width = bloom.height = 96
  const pen = bloom.getContext('2d')!
  const falloff = pen.createRadialGradient(48, 48, 0, 48, 48, 48)
  falloff.addColorStop(0, body)
  falloff.addColorStop(0.2, `color-mix(in srgb, ${body} 60%, transparent)`)
  falloff.addColorStop(0.52, `color-mix(in srgb, ${fringe} 16%, transparent)`)
  falloff.addColorStop(1, `color-mix(in srgb, ${fringe} 0%, transparent)`)
  pen.fillStyle = falloff
  pen.fillRect(0, 0, 96, 96)
  return { css, dark, body, core, fringe, bloom }
}

interface Field {
  el: HTMLElement
  paint: ReturnType<typeof palette>
  x: number
  y: number
  w: number
  h: number
  r: number
  room: number
  power: number
}

interface Cast extends Field {
  preset: PsychicPreset
  start: number
  duration: number
  u: number
  v: number
}

export function usePsychicForceGpt2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<PsychicOptions> = {},
) {
  const active = ref(false)
  let aura: Field | undefined
  let cast: Cast | undefined
  let ctx: CanvasRenderingContext2D
  let paint: Field['paint']
  let raf = 0
  let move: Animation | undefined
  let motion: MediaQueryList | undefined
  let resize: ResizeObserver | undefined
  let theme: MutationObserver | undefined

  function stroke(color: string, width: number, alpha: number) {
    ctx.globalAlpha = unit(alpha)
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }

  function glow(x: number, y: number, radius: number, alpha: number, height = radius) {
    if (alpha < 0.005) return
    ctx.globalAlpha = unit(alpha * (paint.dark ? 1 : 0.62))
    ctx.drawImage(paint.bloom, x - radius, y - height, 2 * radius, 2 * height)
  }

  function star(x: number, y: number, size: number, alpha: number) {
    glow(x, y, 7 * size, alpha)
    ctx.globalAlpha = unit(alpha)
    ctx.fillStyle = paint.core
    ctx.beginPath()
    ctx.arc(x, y, size, 0, tau)
    ctx.fill()
  }

  function rim(g: Field, alpha: number) {
    ctx.beginPath()
    ctx.roundRect(g.x, g.y, g.w, g.h, g.r)
    stroke(paint.body, 20, alpha * 0.045)
    stroke(paint.body, 11, alpha * 0.095)
    stroke(paint.body, 5, alpha * 0.23)
    stroke(paint.body, 2.4, alpha * 0.45)
    stroke(paint.core, 1.1, alpha)
  }

  // Reflect a quarter of the parallel curve to walk the rim at constant speed.
  let x = 0
  let y = 0
  let nx = 0
  let ny = 0
  function edge(g: Field, turn: number, offset: number) {
    const a = g.w / 2 - g.r
    const b = g.h / 2 - g.r
    const r = g.r + offset
    const quarter = a + b + r * tau / 4
    const q = (turn - Math.floor(turn)) * 4
    const sx = q < 2 ? 1 : -1
    const sy = q < 1 || q >= 3 ? -1 : 1
    const d = (1 - Math.abs(q % 2 - 1)) * quarter
    const angle = unit((d - a) / (r * tau / 4 || 1)) * tau / 4
    nx = sx * Math.sin(angle)
    ny = sy * Math.cos(angle)
    x = g.x + g.w / 2 + sx * Math.min(a, d) + nx * r
    y = g.y + g.h / 2 + sy * Math.min(b, quarter - d) + ny * r
  }

  // Advect bundles along the local normal, curling them back over their roots.
  function silk(g: Field, time: number, power: number, push = 0, lift = 0) {
    const count = Math.min(32, Math.ceil((g.w + g.h) / 15) + 3)
    const length = Math.min(1, g.room / 62)
    const ceiling = Math.min(1, power)
    for (let i = 0; i < count; i++) {
      const seed = i * 2.39996
      const phase = time * 3.1 + seed
      const root = (i + 0.22 * Math.sin(phase * 0.57)) / count
      edge(g, root, 0)
      const energy = 0.52 + 0.28 * Math.sin(phase) + 0.2 * Math.sin(time * 4 - seed * 3)
      const rise = 0.62 - ny * 0.38
      const h = length * (7 + ceiling * (14 + 31 * energy) * rise + 19 * push)
      const strength = power * (0.24 + 0.76 * energy)
      const wind = Math.sin(phase * 0.61) * 0.6
      const curl = Math.cos(phase * 0.48 + seed) * (1.65 + 0.68 * push)
      const foot = 0.5 + 0.46 * Math.cos(seed * 3.2)
      const radius = 0.73 + 0.33 * Math.sin(phase * 0.8)
      for (let s = -5; s <= 5; s++) {
        const f = s / 5
        const reach = 1 - 0.38 * f * f + 0.085 * Math.sin(phase + f * 3.2)
        edge(g, root + f * (0.35 + foot * 0.3) / count, 1)
        const tilt = 0.12 * f
        let dx = 0
        let dy = 0
        const ds = h * reach / 16
        const bead = (0.75 * time + i * 0.38) % 1
        let moteX = 0
        let moteY = 0
        let opacity = 0
        let lastX = 0
        let lastY = 0
        ctx.beginPath()
        for (let j = 0; j <= 16; j++) {
          const u = j / 16
          const v = u * reach
          const roll = 0.86 * Math.sin(v * 6.6 - phase + f * 0.53) + curl * v ** 2 * 1.8
          const angle = tilt + wind + roll + 0.12 * Math.sin(v * 12 - phase * 1.48)
          const out = Math.cos(angle)
          const side = Math.sin(angle)
          const front = length * push * (7 + 11 * energy)
          const px = x + dx + nx * front
          const py = y + dy + ny * front - (lift * 7 + 6 * (1 - ny) * (1 - push)) * v
          const mask = unit((g.room - Math.max(g.x - px, px - g.x - g.w, g.y - py, py - g.y - g.h)) / 12)
          ctx.lineTo(px, py)
          if (j && j % 4 === 0) {
            const alpha = mask * strength * (1 - 0.72 * Math.abs(f)) * (1.24 - u)
            stroke(s > 1 ? paint.fringe : paint.body, 2.5 - u, alpha * 0.28)
            if (s === 0 || s === -2) stroke(paint.core, 1.2 - 0.6 * u, alpha * 0.8)
            ctx.beginPath()
            ctx.moveTo(px, py)
          }
          if (s === 0 && j % 3 === 0) {
            glow(px, py, 14 - v * 4, strength * (0.54 - v * 0.31) * mask)
          }
          if (s === 2 && j === Math.ceil(bead * 16)) {
            const t = j - bead * 16
            moteX = px + t * (lastX - px)
            moteY = py + t * (lastY - py)
            opacity = strength * Math.sin(bead * Math.PI) * mask
          }
          lastX = px
          lastY = py
          dx += ds * (nx * out - ny * side)
          dy += ds * (ny * out + nx * side)
        }
        if (opacity > 0) star(moteX, moteY, radius, opacity)
      }
    }
  }

  function sustain(g: Field, time: number, power: number) {
    rim(g, 0.7 * power)
    silk(g, time, power)
  }

  function vortex(g: Cast, age: number, time: number) {
    const cx = g.x + g.w * g.u
    const cy = g.y + g.h * g.v
    const gather = smooth(age / 0.42)
    const power = g.power * smooth(age * 9)
    const size = 1 - 0.97 * gather
    for (let i = 0; i < 10; i++) {
      for (let s = 0; s < 7; s++) {
        edge(g, i / 10 + s * 0.008 + time * 0.15, 23 + Math.sin(i * 4) * 10)
        const dx = x - cx
        const dy = y - cy
        ctx.beginPath()
        for (let j = 0; j <= 24; j++) {
          const u = j / 24
          const angle = u * (1.6 + Math.sin(i * 5 + time * 4) * 0.68 + s * 0.061)
          const cos = Math.cos(angle)
          const sin = Math.sin(angle)
          const r = (1 - u) * size
          const px = cx + r * (dx * cos - dy * sin)
          const py = cy + r * (dx * sin * 0.65 + dy * cos)
          ctx.lineTo(px, py)
          if (!s && j % 4 === 1) glow(px, py, 14, 0.52 * power * size)
          if (j && j % 4 === 0) {
            stroke(s === 2 ? paint.core : paint.body, s === 2 ? 0.95 : 2, power * size * u * (s === 2 ? 1.2 : 0.31))
            ctx.beginPath()
            ctx.moveTo(px, py)
          }
        }
      }
    }
    glow(cx, cy, 29, power * gather)
    star(cx, cy, 1 + 2.7 * gather, power)
  }

  function play(g: Cast, age: number, time: number) {
    if (g.preset === 'lift') {
      const power = g.power * smooth(age * 4.5) * smooth(3.2 * (1 - age))
      rim(g, power)
      silk(g, time, power, 0, 1)
      for (let i = 0; i < 11; i++) {
        const angle = i * 2.4 + age * 8
        edge(g, angle / tau, 12 + 6 * Math.sin(i + age * 6))
        star(x, y, 0.95 + 0.44 * Math.cos(angle), power)
      }
      return
    }
    const focus = g.preset === 'focus'
    if (focus && age < 0.48) return vortex(g, age, time)
    const t = focus ? (age - 0.48) / 0.52 : age
    const strength = (1 - t) ** 1.35 * g.power
    const push = 1 - (1 - t) ** 3
    glow(g.x + g.w * g.u, g.y + g.h * g.v, 45, strength * (1 - t) ** 5)
    if (focus && t < 0.34) vortex(g, (0.34 - t) * 1.3, time)
    rim(g, strength)
    const release = focus ? smooth(t * 5) : 1
    const front = g.room * push * 0.52
    ctx.beginPath()
    for (let i = 0; i < 160; i++) {
      const phase = i / 160 * tau
      const fold = Math.sin(phase * 9 + time * 5) + Math.cos(phase * 6 - time * 4)
      edge(g, i / 160, front * (1 + 0.09 * fold))
      ctx.lineTo(x, y)
    }
    ctx.closePath()
    stroke(paint.body, 6, 0.16 * strength * release)
    stroke(paint.core, 1, 0.6 * strength * release)
    silk(g, time + t * 0.3, strength * 1.28 * release, push)
  }

  function geometry(f: Field, bounds: DOMRect) {
    const rect = f.el.getBoundingClientRect()
    f.x = rect.left - bounds.left
    f.y = rect.top - bounds.top
    f.w = rect.width
    f.h = rect.height
    const radius = getComputedStyle(f.el).borderTopLeftRadius
    const limit = Math.min(f.w, f.h) / 2
    f.r = Math.min(limit, (parseFloat(radius) || 0) * (radius.endsWith('%') ? limit / 50 : 1))
    f.room = Math.max(0, Math.min(64, f.x, f.y, bounds.width - f.x - f.w, bounds.height - f.y - f.h))
  }

  function fit() {
    const cv = canvas.value
    if (!cv || (!aura && !cast)) return
    const bounds = cv.getBoundingClientRect()
    const ratio = Math.min(3, window.devicePixelRatio || 1)
    const w = Math.round(bounds.width * ratio)
    const h = Math.round(bounds.height * ratio)
    if (cv.width !== w) cv.width = w
    if (cv.height !== h) cv.height = h
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    if (aura) geometry(aura, bounds)
    if (cast) geometry(cast, bounds)
    wake()
  }

  function refresh() {
    const cv = canvas.value
    if (!cv) return
    if (motion?.matches) move?.cancel()
    if (aura) aura.paint = palette(cv, aura.paint.css)
    if (cast) cast.paint = palette(cv, cast.paint.css)
    fit()
  }

  function prepare(el: HTMLElement, color?: string) {
    const cv = canvas.value
    const context = cv?.getContext('2d')
    if (!cv || !context || typeof window === 'undefined') return
    ctx = context
    if (!active.value) {
      motion = matchMedia('(prefers-reduced-motion: reduce)')
      motion.addEventListener('change', refresh)
      resize = new ResizeObserver(fit)
      resize.observe(cv)
      theme = new MutationObserver(refresh)
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
      active.value = true
    }
    const css = color ?? toValue(options).color ?? '#8b5cf6'
    const ink = aura?.paint.css === css ? aura.paint : palette(cv, css)
    return { el, paint: ink, x: 0, y: 0, w: 0, h: 0, r: 0, room: 0, power: 1 }
  }

  function wake() {
    if (!raf) raf = requestAnimationFrame(tick)
  }

  function tick(now: number) {
    raf = 0
    if (!canvas.value) return stop()
    const still = motion?.matches
    const age = cast ? Math.max(0, now - cast.start) / (still ? 420 : cast.duration) : 0
    if (age >= 1) cast = undefined
    if (!aura && !cast) return stop()
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.lineJoin = ctx.lineCap = 'round'
    if (aura && aura.w && aura.h) {
      paint = aura.paint
      ctx.globalCompositeOperation = paint.dark ? 'lighter' : 'source-over'
      if (still) rim(aura, 0.8 * aura.power)
      else sustain(aura, now / 1000, aura.power)
    }
    if (cast && cast.w && cast.h) {
      paint = cast.paint
      ctx.globalCompositeOperation = paint.dark ? 'lighter' : 'source-over'
      if (still) rim(cast, cast.power * Math.sin(Math.PI * age) * 0.72)
      else play(cast, age, now / 1000)
    }
    if (cast || !still) wake()
  }

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
    move?.cancel()
    move = undefined
    motion?.removeEventListener('change', refresh)
    resize?.disconnect()
    theme?.disconnect()
    if (paint) paint.bloom.width = paint.bloom.height = 0
    aura = cast = undefined
    if (canvas.value) canvas.value.width = canvas.value.height = 0
    active.value = false
  }

  function trigger(origin?: PsychicOrigin, burst: PsychicBurst = {}) {
    const el = burst.target ?? target()
    const opts = toValue(options)
    const power = Math.min(2, burst.intensity ?? opts.intensity ?? 1)
    if (!el || !(power > 0)) return
    const field = prepare(el, burst.color)
    if (!field) return
    const preset = burst.preset ?? 'pulse'
    const duration = preset === 'lift' ? 1460 : preset === 'focus' ? 1080 : 820
    const rect = el.getBoundingClientRect()
    cast = {
      ...field, preset, duration, power, start: performance.now(),
      u: origin && rect.width ? unit((origin.x - rect.left) / rect.width) : 0.5,
      v: origin && rect.height ? unit((origin.y - rect.top) / rect.height) : 0.5,
    }
    move?.cancel()
    if (opts.wrapper && !motion?.matches) {
      const heights = preset === 'lift' ? [0, -7, -10, -8, -9, -6, 0]
        : preset === 'focus' ? [0, 0.5, 1, 2, -3, 0.6, 0] : [0, -3, 1.2, -0.5, 0, 0, 0]
      move = opts.wrapper.animate(heights.map(y => ({
        transform: `translateY(${y * Math.sqrt(power)}px)`, easing: 'ease-in-out',
      })), { duration, composite: 'add' })
    }
    fit()
  }

  function setAura(level: number, opts: Pick<PsychicBurst, 'target' | 'color'> = {}) {
    const el = opts.target ?? target()
    if (!el || !(level > 0)) {
      if (!aura) return
      aura = undefined
      if (!cast) stop()
      else wake()
      return
    }
    const css = opts.color ?? toValue(options).color ?? '#8b5cf6'
    if (aura?.el !== el || aura.paint.css !== css) aura = prepare(el, css)
    if (!aura) return
    aura.power = unit(level)
    fit()
  }

  onBeforeUnmount(stop)
  return { trigger, setAura, active, stop }
}
