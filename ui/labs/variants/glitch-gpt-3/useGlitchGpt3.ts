import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export type GlitchPreset = 'glitch' | 'boot' | 'crash' | 'scan'
export interface GlitchOrigin { x: number, y: number }
export interface GlitchOptions { preset?: GlitchPreset, color?: string, intensity?: number }
export interface GlitchBurst extends GlitchOptions { target?: HTMLElement }

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const durations = { glitch: 320, crash: 460, boot: 570, scan: 760 }

function palette(host: HTMLElement, tint: string, ctx: CanvasRenderingContext2D) {
  const probe = document.createElement('span')
  probe.hidden = true
  host.append(probe)
  function resolve(css: string) {
    probe.style.color = css
    return getComputedStyle(probe).color
  }
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg')
  let dark = matchMedia('(prefers-color-scheme: dark)').matches
  if (bg) {
    ctx.fillStyle = resolve(bg)
    ctx.fillRect(0, 0, 1, 1)
    const rgb = ctx.getImageData(0, 0, 1, 1).data
    dark = rgb[0]! * 0.21 + rgb[1]! * 0.72 + rgb[2]! * 0.07 < 128
  }
  const primary = resolve(tint)
  const cyan = dark ? primary : resolve(`color-mix(in srgb, ${primary} 76%, black)`)
  const pink = dark ? '#e879f9' : '#b631d0'
  const core = resolve(`color-mix(in srgb, ${primary} ${dark ? '18%, white' : '56%, black'})`)
  probe.remove()
  return { dark, cyan, pink, core }
}

// Short, discontinuous notches along alternating sides of the projected image.
function tear(y: number, bite: number) {
  return `polygon(-4% -8%, 104% -8%, 104% ${y}%, ${100 - bite}% ${y}%, ${100 - bite}% ${y + 10}%, 104% ${y + 10}%, 104% 108%, -4% 108%, -4% ${y + 25}%, ${bite}% ${y + 25}%, ${bite}% ${y + 18}%, -4% ${y + 18}%)`
}

export function useGlitchGpt3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<GlitchOptions> = {},
) {
  const active = ref(false)
  let frame = 0
  let motion: Animation | undefined

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    motion?.cancel()
    motion = undefined
    if (canvas.value) canvas.value.width = canvas.value.height = 0
    active.value = false
  }

  function trigger(origin?: GlitchOrigin, burst: GlitchBurst = {}) {
    const cv = canvas.value
    if (!cv || typeof window === 'undefined') return
    const el = burst.target ?? target()
    const ctx = cv.getContext('2d')
    const opts = toValue(options)
    const power = Math.min(2, burst.intensity ?? opts.intensity ?? 1)
    if (!el || !ctx || !(power > 0)) return
    if (active.value) stop()

    const host = cv.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    const { width: w, height: h } = rect
    if (!w || !h || !host.width || !host.height) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    cv.width = Math.round(dpr * host.width)
    cv.height = Math.round(dpr * host.height)
    const { cyan, pink, core, dark } = palette(cv.parentElement ?? el, burst.color ?? opts.color ?? '#22d3ee', ctx)
    const px = origin ? w * clamp((origin.x - rect.left) / w) : w / 2
    const py = origin ? h * clamp((origin.y - rect.top) / h) : h / 2
    const radius = Math.min(w / 2, h / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
    const edge = new Path2D()
    edge.roundRect(0, 0, w, h, radius)
    const preset = burst.preset ?? opts.preset ?? 'glitch'
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = reduced ? 360 : durations[preset]
    const ox = rect.left - host.left
    const oy = rect.top - host.top
    ctx.setTransform(dpr, 0, 0, dpr, dpr * ox, dpr * oy)
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'

    const rim = (color: string, alpha: number, width: number) => {
      ctx.strokeStyle = color
      ctx.globalAlpha = clamp(alpha * power)
      ctx.lineWidth = width
      ctx.stroke(edge)
    }
    const fade = (t: number) => {
      const a = Math.sin(Math.PI * t)
      rim(cyan, 0.09 * a, 8)
      rim(cyan, 0.48 * a, 1.5)
    }

    const prepare = () => {
      const crash = preset === 'crash'
      const boot = preset === 'boot'
      const sweep = boot || preset === 'scan'
      const bar = (x: number, y: number, width: number, height: number, color: string, alpha: number) => {
        ctx.fillStyle = color
        ctx.globalAlpha = clamp(alpha * power)
        ctx.fillRect(x, y, width, height)
      }
      const halo = (color: string) => {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
        g.addColorStop(0, color)
        g.addColorStop(0.25, `color-mix(in srgb, ${color} 45%, transparent)`)
        g.addColorStop(1, `color-mix(in srgb, ${color} 0%, transparent)`)
        return g
      }
      const cold = halo(cyan)
      const warm = halo(pink)
      const light = (x: number, y: number, rx: number, ry: number, alpha: number, glow = cold) => {
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(rx, ry)
        ctx.fillStyle = glow
        ctx.globalAlpha = clamp(alpha * power * (dark ? 1 : 0.48))
        ctx.fillRect(-1, -1, 2, 2)
        ctx.restore()
      }
      // Scrub the temporary CSS effect on the same clock as the canvas.
      const animate = (frames: Keyframe[]) => {
        motion = el.animate(frames, { duration, fill: 'both' })
        motion.pause()
      }

      const centre = h / 2
      const samples = Math.min(140, Math.max(32, Math.ceil(w / 2)))
      const phase = Math.random() * Math.PI
      const wave = (base: number, time: number, amplitude: number, alpha: number, ink: string) => {
        ctx.beginPath()
        for (let j = 0; j <= samples; j++) {
          const x = w * j / samples
          const d = (x - px) / w
          const carrier = Math.sin(d * 10 + time) + 0.6 * Math.sin(d * 19 - time * 0.7)
          ctx.lineTo(x, base + amplitude * carrier * Math.sin(Math.PI * j / samples))
        }
        ctx.strokeStyle = ink
        ctx.globalAlpha = clamp(alpha * power)
        ctx.lineWidth = 1
        ctx.stroke()
      }

      if (sweep) {
        if (boot) {
          const mask = { maskImage: 'linear-gradient(black, black)', maskRepeat: 'no-repeat', maskPosition: 'center' }
          animate([
            { ...mask, maskSize: '100% 0%', easing: 'steps(10, jump-start)' },
            { ...mask, maskSize: '100% 100%', offset: 0.75 },
            { ...mask, maskSize: '100% 100%' },
          ])
        }
        return (t: number) => {
          const spread = boot ? clamp(t / 0.75) : (1 - Math.cos(t * Math.PI)) / 2
          const a = clamp(t * 9) * clamp((1 - t) * 5)
          const time = t * 5 + phase
          const depth = spread * centre
          for (let side = -1; side <= 1; side += 2) {
            const y = centre + side * depth
            const focus = w / 2 + side * (spread - 0.5) * (w - radius * 2)
            const tint = side === 1 && !boot ? pink : cyan
            const glow = side === 1 && !boot ? warm : cold
            light(focus, y, 34, 12, 0.64 * a, glow)
            light(w / 2, y, w / 2 + 12, 13, 0.25 * a, glow)
            ctx.save()
            ctx.clip(edge)
            for (let i = 5; i >= 0; i--) {
              const offset = y - side * i * 3
              const height = (boot ? 1.8 : 4.5) * (1 - spread) * side
              wave(offset, time + i * 0.45, height, a * 0.65 / (1 + i), tint)
            }
            wave(y, time, side * (boot ? 0.6 : 1.5) * (1 - spread), 0.68 * a, core)
            ctx.restore()
            bar(focus - 5, y - 0.5, 10, 1, core, a)
          }
          rim(cyan, 0.38 * a * spread, 1.3)
          rim(cyan, 0.08 * a * spread, 6)
        }
      }

      const lift = Math.min(1.35, power) * (crash ? 17 : 10)
      const lean = px < w / 2 ? 1 : -1
      const level = Math.min(62, Math.max(12, 100 * py / h - 10))
      const shift = (z: number, opacity: number, cut: number) => {
        const height = lift * z
        const dx = height * lean
        return {
          transform: `translate(${dx * 0.25}px, ${-height}px) skewX(${dx * 0.45}deg)`,
          filter: `drop-shadow(${dx * 0.29}px 1px ${cyan}) drop-shadow(${-dx * 0.29}px -1px ${pink})`,
          clipPath: tear(level, cut),
          opacity,
        }
      }
      animate([
        { ...shift(0.12, 1, 0), offset: 0 },
        { ...shift(0.54, 0.94, 18), offset: 0.15 },
        { ...shift(0.35, 0.9, 6), offset: 0.26 },
        { ...shift(-0.2, crash ? 0.26 : 0.94, crash ? 46 : 14), offset: 0.37 },
        { ...shift(0.13, 1, 5), offset: 0.5 },
        { ...shift(0, 1, -4), offset: 0.63 },
        { transform: 'none', filter: 'none', clipPath: 'none', opacity: 1, offset: 0.65 },
      ])
      const columns = Math.min(64, Math.ceil(w / 3))
      const rays = Float32Array.from({ length: columns }, () => Math.random())
      return (t: number) => {
        const a = clamp((1 - t) * 1.45)
        const z = lift * (0.32 + 0.82 * Math.sin(Math.PI * clamp(t * 2.7))) * a
        const loss = crash ? clamp(1 - Math.abs(t - 0.37) * 7) : 0
        const theta = phase + 10 * t
        for (let i = 0; i < columns; i++) {
          const k = rays[i]!
          const x = (i + 0.5) * w / columns
          const corner = Math.max(0, radius - Math.min(x, w - x))
          const y = radius - Math.sqrt(radius * radius - corner * corner)
          const peak = z * (0.8 + 0.18 * Math.sin(i + theta))
          const side = i % 2 ? 1 : -1
          const base = side > 0 ? h - y : y
          const ink = side > 0 ? pink : cyan
          bar(x, base, 1, side * peak, ink, 0.24 * k * a)
          if (k > 0.72) bar(x, base + side * peak, 1.5, 1.5, ink, 0.8 * a)
          if (loss > 0 && k > 0.3) bar(x, base, 3, -side * h * k, ink, 0.34 * loss)
        }
        for (let side = -1; side <= 1; side += 2) {
          const ink = side < 0 ? cyan : pink
          const glow = side < 0 ? cold : warm
          const y = side < 0 ? 0 : h
          for (let i = 1; i <= 3; i++) {
            const dy = side * z * i / 3
            ctx.save()
            ctx.translate(-lean * dy * 0.27, dy)
            rim(ink, a * (0.45 - 0.085 * i), 1)
            ctx.restore()
          }
          const focus = px + (w / 2 - px) * t
          light(focus, y + side * z * 0.5, w * 0.58, 15, 0.43 * a, glow)
          wave(y + side * z * 0.52, theta, side * z * 0.31, a * 0.86, ink)
          wave(y + side * z * 0.52, theta + 0.63, side * z * 0.25, a * 0.72, core)
          const dy = h * level / 100 + (side < 0 ? 0 : h * 0.18)
          const x = side < 0 ? w : 0
          light(x, dy, 18, 8, 0.56 * a, glow)
          bar(x + side * w * 0.2, dy, -side * (w * 0.2 + 9), 1 + loss * 3, ink, a * 0.86)
        }
        ctx.save()
        ctx.clip(edge)
        for (let y = 0; y < h; y += Math.max(3, h / 48))
          wave(y, theta + y * 0.1, a * 1.7, a * 0.15, cyan)
        ctx.restore()
      }
    }

    const draw = reduced ? fade : prepare()
    const start = performance.now()
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start)
      if (elapsed >= duration || !el.isConnected || cv !== canvas.value) return stop()
      if (motion) motion.currentTime = elapsed
      ctx.clearRect(-ox, -oy, host.width, host.height)
      draw(elapsed / duration)
      frame = requestAnimationFrame(tick)
    }
    active.value = true
    tick(start)
  }

  onBeforeUnmount(stop)
  return { active, trigger, stop }
}
