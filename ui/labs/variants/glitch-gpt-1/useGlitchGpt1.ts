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

// Merge disjoint rows of the live element without copying any interactive DOM.
function tracking(host: HTMLElement, w: number, h: number, rows: number) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'
  const filter = document.createElementNS(ns, 'filter')
  filter.id = 'tracking-' + Math.random().toString(36).slice(2)
  filter.setAttribute('filterUnits', 'userSpaceOnUse')
  filter.setAttribute('x', '-36')
  filter.setAttribute('y', '-8')
  filter.setAttribute('width', String(w + 72))
  filter.setAttribute('height', String(h + 16))
  const merge = document.createElementNS(ns, 'feMerge')
  const strips = Array.from({ length: rows }, (_, i) => {
    const top = Math.round(i * h / rows)
    const bottom = Math.round((i + 1) * h / rows)
    const strip = document.createElementNS(ns, 'feOffset')
    strip.setAttribute('in', 'SourceGraphic')
    strip.setAttribute('result', 'row' + i)
    strip.setAttribute('x', '-36')
    strip.setAttribute('width', String(w + 72))
    strip.setAttribute('y', String(i ? top : -8))
    strip.setAttribute('height', String(bottom - top + (i === 0 || i === rows - 1 ? 8 : 0)))
    filter.append(strip)
    const node = document.createElementNS(ns, 'feMergeNode')
    node.setAttribute('in', 'row' + i)
    merge.append(node)
    return strip
  })
  filter.append(merge)
  svg.append(filter)
  host.append(svg)
  return { strips, svg, url: `url(#${filter.id})` }
}

export function useGlitchGpt1(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<GlitchOptions> = {},
) {
  const active = ref(false)
  let frame = 0
  let motion: Animation | undefined
  let release: (() => void) | undefined

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    motion?.cancel()
    motion = undefined
    release?.()
    release = undefined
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

      if (sweep) {
        const bands = Math.min(24, Math.max(8, Math.round(h / 3)))
        if (boot) {
          const mask = { maskImage: 'linear-gradient(black, black)', maskRepeat: 'no-repeat', maskPosition: 'bottom' }
          animate([
            { ...mask, maskSize: '100% 0%', easing: `steps(${bands}, jump-start)` },
            { ...mask, maskSize: '100% 100%', offset: 0.8 },
            { ...mask, maskSize: '100% 100%' },
          ])
        }
        return (t: number) => {
          const v = boot ? clamp(t / 0.8) : t
          const a = clamp(t * 9) * clamp((1 - t) * 4)
          const y = h * (boot ? 1 - v : v)
          ctx.save()
          ctx.clip(edge)
          for (let j = 0; j < h; j += Math.max(3, h / 96)) {
            const behind = boot ? j - y : y - j
            if (behind >= 0) bar(0, j, w, 1, cyan, a * (boot ? 0.32 : 0.19) * Math.exp(-behind / 24))
          }
          light(w / 2, y, w, 23, a * 0.3)
          ctx.restore()
          rim(cyan, 0.4 * a, 1)
          light(w / 2, y, w / 2 + 25, 6, 0.54 * a)
          light(px, y, 22, 10, 0.4 * a)
          bar(-4, y - 0.6, w + 8, 1.2, core, a * 0.85)
          for (let side = 0; side <= 1; side++) {
            const x = side * w
            light(x, y, 24, 9, a * 0.72)
            bar(x - 11, y - 0.5, 22, 1, cyan, a)
            bar(x - 2, y - 1, 4, 2, core, a)
          }
        }
      }

      const rows = crash ? 11 : 7
      const { svg, strips, url } = tracking(cv.parentElement!, w, h, rows)
      release = () => svg.remove()
      const split = (n: number) => `${url} drop-shadow(${n}px 0 ${cyan}) drop-shadow(${-n}px 0 ${pink})`
      const amount = power * (crash ? 3.5 : 2)
      animate([
        { filter: split(amount), opacity: 1 },
        { filter: split(-amount * 0.65), opacity: crash ? 0.8 : 1, offset: 0.26 },
        { filter: split(amount * 0.8), opacity: crash ? 0.32 : 1, offset: 0.38 },
        { filter: split(-amount * 0.5), opacity: 1, offset: 0.55 },
        { filter: 'none', opacity: 1, offset: 0.76 },
        { filter: 'none', opacity: 1 },
      ])
      const phase = Math.random() * 6
      const centre = Math.floor(py / h * rows)
      let lastStep = -1
      return (t: number) => {
        const step = Math.floor(t * (crash ? 10 : 7))
        const strength = clamp(1 - t / 0.76)
        const loss = crash ? clamp(1 - Math.abs(t - 0.38) * 7) : 0
        const a = (1 - t) ** 1.25
        for (let i = 0; i < rows; i++) {
          const y = Math.round(i * h / rows)
          const n = Math.sin(i * 83 + step * 31 + phase)
          const major = (i - centre - step) % 4 === 0
          const jump = major ? (step % 2 ? -1 : 1) : n ** 5 * 0.65
          const dx = Math.round(jump * Math.min(20, (crash ? 14 : 8) * power) * (strength + loss * 0.55))
          if (step !== lastStep) strips[i]!.dx.baseVal = dx
          const side = jump > 0 ? 1 : -1
          const x = (side > 0 ? w : 0) + strips[i]!.dx.baseVal
          const ink = side > 0 ? cyan : pink
          const len = 3 + Math.abs(n) * (w < 60 ? 5 : 10)
          if (major || Math.abs(n) > 0.65) {
            light(x, y + 1, 17, 7, a * 0.56, side > 0 ? cold : warm)
            bar(x - side * len, y, side * len * 2, major ? 2 : 1, ink, a * 0.92)
            bar(x - 3, y, 7, 1, core, a)
            bar(x + side * (len + 2), y, side * 2, 1, ink, a)
          }
          if (major) {
            const start = px + n * w * 0.25
            bar(start - w / 4, y, w / 2, 1, ink, 0.65 * a)
            light(start, y, w * 0.36, 4, 0.32 * a)
          }
          if (crash && Math.abs(n) > 0.45) {
            bar(w * (0.32 + n * 0.36) + dx, y, w * 0.32, Math.ceil(h / rows), ink, 0.26 * a + loss * 0.42)
          }
        }
        lastStep = step
        ctx.save()
        ctx.clip(edge)
        for (let j = 1; j < h; j += Math.max(3, h / 80)) bar(0, j, w, 1, cyan, 0.15 * a)
        for (let i = 0; i < (crash ? 120 : 40); i++) {
          const x = Math.random() * w
          const y = Math.floor(Math.random() * h)
          bar(x, y, 1 + Math.random() * (1 + loss * 6), 1, i % 2 ? core : pink, a * 0.32 + loss * 0.4)
        }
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
