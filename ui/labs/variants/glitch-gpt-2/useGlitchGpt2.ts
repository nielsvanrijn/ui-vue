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

// A staircase cut down one edge of the live control, in local pixels.
function cut(widths: number[], cell: number, height: number) {
  let path = 'M-4 -4'
  for (let j = 0; j < widths.length; j++)
    path += `H${widths[j]}V${j === widths.length - 1 ? height + 4 : (j + 1) * cell}`
  return `path("${path}H-4Z")`
}

export function useGlitchGpt2(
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

      const unit = Math.max(4, Math.ceil(w / 40), Math.ceil(h / 20))
      const columns = Math.ceil(w / unit)
      const rows = Math.ceil(h / unit)
      const offsets = Array.from({ length: rows }, () => Math.floor(Math.random() * 4))
      const noise = Float32Array.from({ length: rows * columns }, () => Math.random())
      const band = (row: number, t: number) => (columns + 5) * t - offsets[row]!
      if (sweep) {
        const steps = columns + 5
        if (boot) {
          const maskImage = offsets.map(() => 'linear-gradient(black, black)').join(',')
          const maskPosition = offsets.map((_, j) => `0 ${j * unit}px`).join(',')
          animate(Array.from({ length: steps + 1 }, (_, i) => ({
            offset: i / steps * 0.8,
            maskImage,
            maskPosition,
            maskRepeat: 'no-repeat',
            maskSize: offsets.map(o => `${Math.max(0, i - o) * unit}px ${unit}px`).join(','),
            easing: 'steps(1, end)',
          })))
        }
        return (t: number) => {
          const v = boot ? clamp(t / 0.8) : t
          const a = clamp(t * 8) * clamp((1 - t) * 5)
          const line = Math.min(w + 8, Math.max(-6, ((columns + 5) * v - 1.5) * unit))
          light(line, h / 2, 20, h * 0.84, 0.34 * a)
          light(line, py, 14, 14, 0.3 * a)
          ctx.save()
          ctx.clip(edge)
          for (let j = 0; j < rows; j++) {
            const head = band(j, v)
            for (let i = Math.max(0, Math.floor(head) - 7); i <= Math.min(columns - 1, head + 2); i++) {
              const k = noise[j * columns + i]!
              const d = head - i
              const lit = Math.exp(-Math.abs(d) * (d < 0 ? 1.5 : 0.58))
              const x = i * unit
              const y = j * unit
              bar(x, y, unit - 0.7, unit - 0.7, cyan, lit * (0.25 + 0.75 * k) * a * (boot ? 1 : 0.74))
              if (k > 0.55) bar(x, y, unit - 1, 1, core, lit * 0.95 * a)
            }
          }
          for (let y = 1; y < h; y += unit) bar(line - unit * 3, y, unit * 4, 0.7, core, 0.2 * a)
          ctx.restore()
          for (let s = 0; s <= 1; s++) {
            const y = s * h
            light(line, y, 20, 12, 0.72 * a)
            bar(line - 9, y - 0.6, 18, 1.2, core, 0.95 * a)
            for (let i = 1; i <= 5; i++)
              bar(line - i * Math.min(unit, 6), y + (s ? 3 : -5), 2, 2, cyan, a * (1 - i / 6))
          }
          rim(cyan, 0.24 * a, 1.2)
        }
      }

      // Each row has a held packet delay. Its missing edge reappears as loose tiles.
      const beats = crash ? 8 : 5
      const strength = power * (crash ? 1.55 : 1)
      const delays = Array.from({ length: beats }, (_, k) => offsets.map((o, j) => {
        const hit = Math.abs(py - j * unit) < unit
        const lag = (o + j * 2 + k) % 4
        return lag < 2 && !hit ? 0 : (lag - 1.5 + (hit ? 1 : 0)) * (1 - k / beats)
      }))
      const frames: Keyframe[] = delays.map((row, i) => {
        const side = i % 2 ? -1 : 1
        const dx = strength * side * (1 - i / beats)
        const widths = row.map(n => w + 3 - Math.max(0, Math.round(n * strength * 2)) * unit)
        return {
          offset: i / beats * 0.72,
          clipPath: cut(widths, unit, h),
          transform: `translateX(${dx * 2}px) skewX(${dx * 3}deg)`,
          filter: `drop-shadow(${dx * 2}px 0 ${cyan}) drop-shadow(${-dx * 2}px 0 ${pink})`,
          opacity: crash && i === 3 ? 0.28 : 1,
          easing: 'steps(1, end)',
        }
      })
      const rest = { clipPath: 'none', transform: 'none', filter: 'none', opacity: 1 }
      animate([...frames, { ...rest, offset: 0.72 }, rest])
      return (t: number) => {
        const k = Math.min(beats - 1, Math.floor(t * beats / 0.72))
        const dropout = crash ? clamp(1 - Math.abs(t - 0.32) * 8) : 0
        const a = clamp((1 - t) * 1.42)
        const speed = 1 - (1 - t) ** 4
        for (let j = 0; j < rows; j++) {
          const delay = delays[k]![j]!
          const y = j * unit
          const dir = (j + offsets[j]!) % 2 ? 1 : -1
          const end = dir > 0 ? w : 0
          const ink = dir > 0 ? cyan : pink
          const dist = (3 + 15 * speed + 3 * delay) * (0.2 + offsets[j]! / 4)
          if (delay > 0) {
            bar(end - dir * unit * 2, y + 1, dir * (dist + unit * 2), 1, ink, 0.64 * a)
            light(end, y, 14, 9, 0.56 * a, dir > 0 ? cold : warm)
          }
          for (let i = 0; i < columns; i++) {
            const r = noise[j * columns + i]!
            const x = unit * i
            const hit = Math.abs(x - px) / w + Math.abs(y - py) / h
            const outer = i < 2 || i >= columns - 2
            const local = a * clamp((1 - t + r * 0.38 - 0.38) * 2)
            if (outer && r > 0.43) {
              const side = i < 2 ? -1 : 1
              const u = x + side * Math.round(dist * r)
              const size = r > 0.76 ? unit - 1 : 2
              bar(u, y, size, size, side > 0 ? cyan : pink, local * 0.93)
              bar(u + side * Math.min(unit * 1.5, 6), y + 1, 1.5, 1.5, core, local * 0.72)
            }
            if (r + 0.22 * delay + 0.32 * dropout < (crash ? 0.72 : 0.9) + hit * 0.09) continue
            const u = x + dir * Math.round(delay * strength) * unit
            const alpha = local * (outer ? 0.65 : 0.32) + 0.46 * dropout
            bar(u, y, unit - 0.6, unit - 0.6, ink, alpha)
            if (r > 0.84) bar(u, y, unit - 1, 1, core, alpha)
          }
        }
        light(px, py, w / 2, h, dropout * 0.35)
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
