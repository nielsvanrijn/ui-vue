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

export function usePsychicForceGpt3(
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

  // Flatten the orbit near the middle of each long side.
  function arcX(angle: number) {
    const x = Math.cos(angle)
    return x * (1.32 - 0.32 * x * x)
  }

  function arcY(angle: number) {
    const y = Math.sin(angle)
    return y * (1.36 - 0.36 * y * y)
  }

  // Project inclined elliptical orbits, with the far side hidden by the target.
  function disc(g: Field, time: number, power: number, push = 0, focus?: Cast, contraction = 0) {
    const scale = 1 - contraction
    const cx = g.x + g.w * 0.5 + (focus ? (focus.u - 0.5) * g.w * contraction : 0)
    const cy = g.y + g.h * 0.5 + (focus ? (focus.v - 0.5) * g.h * contraction : 0)
    const wide = g.w > 140
    const reach = g.room * (0.32 + push * 0.40)
    const count = wide ? 106 : 55
    const orbs = wide ? 7 : 4
    const tilt = Math.sin(time * 0.79) * (wide ? 0.125 : 0.22)
    ctx.save()
    if (!focus) {
      ctx.beginPath()
      ctx.rect(g.x - g.room, g.y - g.room, g.w + 2 * g.room, g.h + 2 * g.room)
      ctx.roundRect(g.x, g.y, g.w, g.h, g.r)
      ctx.clip('evenodd')
    }
    for (let i = 0; i < count; i++) {
      const sun = i < orbs
      const lane = i % 3
      const seed = i * 2.399963
      const scatter = 0.5 + 0.5 * Math.sin(seed * 19.2)
      const band = (lane === 0 ? 0.93 : lane === 1 ? 0.56 : 0.8) + (scatter - 0.5) * 0.21
      const rx = (g.w / 2 + reach * band) * scale
      const ry = (g.h / 2 + reach * (1.03 - band * 0.28)) * scale
      const skew = lane === 0 ? tilt : lane === 1 ? -tilt * 1.25 : 0.08
      const speed = (lane === 1 ? -1 : 1) * (1.55 + scatter * 0.44) / band
      const angle = seed + speed * time
      const depth = 0.5 + 0.5 * Math.sin(angle)
      const shine = (0.5 + 0.5 * Math.sin(time * 4 + seed)) ** 3
      const heat = power * (0.38 + depth * 0.62) * (sun ? 1 : 0.4 + 0.6 * shine)
      const x = cx + rx * arcX(angle)
      const y = cy + ry * arcY(angle) + skew * (x - cx)
      if (sun) {
        for (let part = 0; part < 10; part++) {
          const fade = 1 - part / 10
          ctx.beginPath()
          for (let j = 0; j <= 4; j++) {
            const a = angle - (part + j / 4) * speed * 0.057
            const px = cx + rx * arcX(a)
            ctx.lineTo(px, cy + ry * arcY(a) + skew * (px - cx))
          }
          stroke(lane === 1 ? paint.fringe : paint.body, 4.5 * fade, 0.21 * heat * fade)
          stroke(paint.core, 0.35 + fade, 0.88 * heat * fade ** 2)
        }
        glow(x, y, 22, heat, 12)
        glow(x, y, 16, heat, 1.8)
      }
      const radius = sun ? 1.35 + depth : 0.48 + 0.8 * shine
      star(x, y, radius, heat)
    }
    ctx.restore()
  }

  function sustain(g: Field, time: number, power: number) {
    rim(g, 0.6 * power)
    disc(g, time * 0.51, power)
  }

  // A second, shallow orbit crosses the front as the object leaves the ground.
  function sling(g: Field, time: number, power: number, push: number) {
    const w = g.w / 2 + (0.33 + 0.43 * push) * g.room
    const h = g.h * 0.35 + 8 + push * 11
    const slope = (g.w > 140 ? 0.24 : 0.34) * Math.cos(time * 2)
    for (let i = 0; i < 3; i++) {
      const head = time * 5 + i * tau / 3
      const tilt = slope + 0.12 * (i - 1)
      for (let k = 0; k < 36; k++) {
        const a = head - k * 0.047
        const depth = Math.sin(a)
        if (depth < 0 && Math.abs(Math.cos(a) * w) < g.w / 2) continue
        const x = g.x + g.w / 2 + w * Math.cos(a)
        const y = g.y + g.h / 2 + h * depth + tilt * (x - g.x - g.w / 2)
        const level = power * (1 - k / 36) * (0.6 + 0.4 * depth)
        glow(x, y, 12, level * 0.32)
        if (k === 0) star(x, y, 1.85, level)
        ctx.beginPath()
        ctx.moveTo(x, y)
        const dx = w * Math.cos(a - 0.048)
        ctx.lineTo(g.x + g.w / 2 + dx, g.y + g.h / 2 + h * Math.sin(a - 0.048) + tilt * dx)
        stroke(paint.body, 2.5, 0.39 * level)
        stroke(paint.core, 1, level)
      }
    }
  }

  function play(g: Cast, age: number, time: number) {
    if (g.preset === 'lift') {
      const strength = smooth(age * 5) * smooth(3.5 * (1 - age)) * g.power
      rim(g, strength * 0.77)
      glow(g.x + g.w / 2, g.y + g.h + 13, g.w * 0.74, strength, 7)
      disc(g, time, strength)
      sling(g, time, strength, 0)
      return
    }

    const focus = g.preset === 'focus'
    const cx = g.x + g.u * g.w
    const cy = g.y + g.v * g.h
    const t = focus ? (age - 0.5) * 2 : age
    if (t < 0) {
      const gather = smooth(age / 0.42)
      const energy = g.power * smooth(age * 9)
      disc(g, time + gather * 0.65, energy * (1 - gather ** 5), 0.55, g, gather * 0.95)
      glow(cx, cy, 27, energy * gather)
      glow(cx, cy, 3.5, energy, 32 * gather)
      star(cx, cy, 2.8 * gather, energy)
      return
    }

    const spread = 1 - (1 - t) ** 3
    const strength = g.power * (1 - t) ** 1.25
    const flash = strength * (1 - t) ** 4
    glow(cx, cy, 44, flash)
    glow(cx, cy, 70, flash, 4)
    rim(g, flash)
    disc(g, time + spread * 0.4, strength * 1.4, spread, focus ? g : undefined, focus ? 1 - spread : 0)
    sling(g, time, strength * (focus ? spread : 1), spread)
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
