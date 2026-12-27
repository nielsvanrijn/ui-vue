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

export function usePsychicForceGpt1(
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

  // Sample a family of thin wavefronts. Their folds concentrate light.
  function lens(g: Field, time: number, spread: number, strength: number, width: number,
    scale = 1, cx = g.x + g.w / 2, cy = g.y + g.h / 2) {
    const steps = Math.min(320, Math.round(76 + (g.w + g.h) * 0.55))
    const lobes = g.w > 140 ? 6 : 3
    for (let k = -4; k <= 4; k++) {
      const strip = k / 4
      ctx.beginPath()
      for (let i = 0; i < steps; i++) {
        const u = i / steps
        const a = u * tau
        const fold = Math.sin(lobes * a + time * 2.8 + strip * 1.8 + Math.sin(2 * a - time))
        const warp = Math.cos(2 * a - time * 2.2) + 0.4 * Math.sin(a * 5 + time * 4 + strip)
        const height = width * (strip * 0.78 + 0.39 * fold + 0.41 * warp)
        edge(g, u, spread)
        const curve = unit((1 - scale) * 2 + spread / 80)
        const ex = g.x + g.w / 2 + (g.w / 2 + spread) * Math.sin(a)
        const ey = g.y + g.h / 2 - (g.h / 2 + spread) * Math.cos(a)
        const px = cx + (x + (ex - x) * curve + nx * height - cx) * scale
        const py = cy + (y + (ey - y) * curve + ny * height - cy) * scale
        ctx.lineTo(px, py)
        if (!k && i % 4 === 0) {
          const shine = (0.5 + 0.5 * Math.cos(3 * a + time * 2)) ** 4
          glow(px, py, 11 + width * 1.4, strength * scale * (0.05 + 0.34 * shine))
        }
      }
      ctx.closePath()
      const a = strength * (1 - 0.55 * Math.abs(strip))
      if (k === 0) {
        stroke(paint.body, 6, 0.18 * a)
        stroke(paint.body, 2.6, 0.42 * a)
        stroke(paint.core, 1, 0.92 * a)
      }
      else {
        stroke(k < 0 ? paint.body : paint.fringe, 1.2, a * 0.32)
        if (k === 3 || k === -3) stroke(paint.core, 0.7, a * 0.44)
      }
    }
  }

  function orbit(g: Field, time: number, strength: number) {
    const count = Math.min(26, Math.ceil((g.w + g.h) / 18) + 5)
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + time * 3.2
      const gap = (0.17 + 0.12 * Math.sin(a)) * g.room
      edge(g, i / count + time * (i % 3 === 0 ? -0.084 : 0.064), gap)
      const shine = (0.5 + 0.5 * Math.cos(a * 1.2)) ** 2
      star(x, y, 0.55 + shine, strength * (0.25 + 0.75 * shine))
      glow(x, y, 12, strength * shine * 0.9, 1.5)
    }
  }

  function sustain(g: Field, time: number, power: number) {
    const wave = 0.5 + 0.5 * Math.sin(time * 2.7)
    rim(g, 0.72 * power)
    lens(g, time, 2 + (3 + 2 * wave) * power, power * 0.83, 1 + 4.5 * power)
    orbit(g, time, power)
  }

  function play(g: Cast, age: number, time: number) {
    if (g.preset === 'lift') {
      const level = smooth(age * 5) * smooth((1 - age) * 3.5) * g.power
      sustain(g, time * 1.6, level)
      for (let i = 0; i < 3; i++) {
        const v = (age * 2 + i / 3) % 1
        const a = Math.sin(v * Math.PI) * level
        const y = g.y + g.h + (1 - v) * 29
        const w = (g.w * 0.44 + 12) * (1 - v * 0.47)
        glow(g.x + g.w / 2, y, w, a * 0.36, 7)
        ctx.beginPath()
        ctx.ellipse(g.x + g.w / 2, y, w, 2 + w * 0.08, 0, 0, tau)
        stroke(paint.body, 3.5, 0.23 * a)
        stroke(paint.core, 0.85, 0.74 * a)
      }
      return
    }

    const focus = g.preset === 'focus'
    const cx = g.x + g.u * g.w
    const cy = g.y + g.v * g.h
    const t = focus ? (age - 0.48) / 0.52 : age
    if (t < 0) {
      const gather = smooth(age / 0.39)
      const light = smooth(age * 10) * g.power
      lens(g, time, 26 * (1 - gather), light * (1 - gather ** 3), 5, 1 - gather * 0.94, cx, cy)
      glow(cx, cy, 24, light * gather)
      glow(cx, cy, 44 * gather, light, 2)
      star(cx, cy, 1 + gather * 2.4, light)
      return
    }

    const flash = (1 - t) ** 4 * g.power
    glow(cx, cy, 38, flash)
    glow(cx, cy, 57, flash, 3)
    rim(g, flash)
    for (let i = 0; i < 3; i++) {
      const v = (t - i * 0.135) / (1 - i * 0.135)
      if (v <= 0) continue
      const progress = 1 - (1 - v) ** 2
      const gap = g.room * progress * (0.73 - i * 0.17)
      const level = (1 - v) ** 1.1 * g.power * (1 - i * 0.29)
      lens(g, time + i, gap, level, 3 + 6 * progress, focus ? smooth(v * 3.5) : 1, cx, cy)
    }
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
