import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { watchOnScreen } from '../../../motion'
import { shade } from '../shades'
import { createClips, densityOf, openPart, pointOf, rectOf, scaleOf } from '../space'
import { FROST_SUPPORT } from './support'

export interface FrostOptions {
  /** Any CSS colour, `var(--ui-primary)` included; an icy blue by default */
  color?: string
  /** Amount of ice, 0–2 */
  intensity?: number
  /** Whether a freeze stays closed until it is thawed, shattered or released */
  hold?: boolean
}

export interface FrostOrigin {
  x: number
  y: number
}

/**
 * - `freeze`: ice grows over the element, holds a while and retreats, or stays with `hold`
 * - `shatter`: the ice cracks from the origin and bursts; bare elements freeze over in a snap first
 * - `thaw`: the ice melts away into drops
 */
export type FrostPreset = 'freeze' | 'shatter' | 'thaw'

export interface FrostBurst {
  preset?: FrostPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to act on; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
  /** Keeps this freeze closed until it is thawed, shattered or released; defaults to the options' hold */
  hold?: boolean
}

export interface Rgb { r: number, g: number, b: number }
export interface Ink { css: string, dark: boolean, deep: Rgb, base: Rgb, core: Rgb }
export interface Point { x: number, y: number }

/** The ice on one element. Positions are in CSS px from the element's centre. */
export interface Ice {
  el: HTMLElement
  ink: Ink
  w: number
  h: number
  r: number
  /** The element's centre on the canvas */
  x: number
  y: number
  /** Scale of the details: 1 on a card, under half on a switch */
  k: number
  /** Where the ice starts growing; none for an even start all round */
  from: Point | undefined
  /** Where it breaks */
  hit: Point
  power: number
  phase: 'rest' | 'freeze' | 'shatter' | 'thaw'
  /** A freeze that doesn't retreat by itself */
  held: boolean
  age: number
  /** Cover at the start of the phase */
  start: number
  /** Seconds before a chill grows back */
  wait: number
  /** How far the ice has grown, how far it has melted and cracked, 0–1 */
  cover: number
  melt: number
  crack: number
  /** Seconds since it burst, -1 when it hasn't */
  burst: number
  chill: number
  alpha: number
  reduced: boolean
}

export interface Frame {
  ctx: CanvasRenderingContext2D
  dt: number
  time: number
  w: number
  h: number
  dpr: number
  /** Part of the canvas that no clipping parent or window side cuts off: left, top, right, bottom */
  view: [number, number, number, number]
  /** Draws the lighter version */
  light: boolean
}

export interface Engine {
  /** New ice starts on a bare element, or its size changed */
  grow: (ice: Ice) => void
  crack: (ice: Ice) => void
  burst: (ice: Ice) => void
  melt: (ice: Ice) => void
  /** Draws one frame and says whether anything of its own is still alive */
  draw: (f: Frame, ices: Ice[]) => boolean
  clear: () => void
}

export const ICE = '#7dd3fc'
export const TAU = Math.PI * 2
const GROW = 1.7
const HOLD = 4.8
const STILL = 3
const LEAVE = 2
const SNAP = 0.5
const CRACK = 0.36
const MELT = 2.7
export const BURST = 1.7
/** Most px of one drawing, and in the lighter version */
const PIXELS = 1_300_000
const LIGHT_PIXELS = 600_000

const isLight = () => levelOf(FROST_SUPPORT) === 'lighter'

export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
export const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp(a).toFixed(3)})`
const WHITE = { r: 255, g: 255, b: 255 }

/** Point and outward normal at arc length `s` on a rounded rect round 0,0; clockwise from the top left */
export function edgeAt(g: { w: number, h: number, r: number }, s: number): Point & { nx: number, ny: number } {
  const a = g.w - 2 * g.r
  const b = g.h - 2 * g.r
  const arc = Math.PI / 2 * g.r
  const half = a + b + 2 * arc
  let d = ((s % (2 * half)) + 2 * half) % (2 * half)
  // The second half is the first one turned by 180°
  const sign = d >= half ? -1 : 1
  if (sign < 0) d -= half
  let x = -a / 2 + d
  let y = -g.h / 2
  let nx = 0
  let ny = -1
  if (d > a && (d <= a + arc || d > a + arc + b)) {
    const top = d <= a + arc
    const t = (top ? -Math.PI / 2 : 0) + (d - a - (top ? 0 : arc + b)) / (g.r || 1)
    nx = Math.cos(t)
    ny = Math.sin(t)
    x = a / 2 + nx * g.r
    y = (top ? -b / 2 : b / 2) + ny * g.r
  }
  else if (d > a) {
    x = g.w / 2
    y = -b / 2 + d - a - arc
    nx = 1
    ny = 0
  }
  return { x: x * sign, y: y * sign, nx: nx * sign, ny: ny * sign }
}

export const perimeter = (g: { w: number, h: number, r: number }) => 2 * (g.w + g.h - 4 * g.r) + TAU * g.r

/** Signed distance to the outline, negative inside */
export function distance(g: { w: number, h: number, r: number }, x: number, y: number) {
  const qx = Math.abs(x) - g.w / 2 + g.r
  const qy = Math.abs(y) - g.h / 2 + g.r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - g.r
}

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  if (!probe.style.color) return undefined
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c || !computed) return undefined
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? { r: r!, g: g!, b: b! } : undefined
}

function mixInk(host: Element, css: string): Ink {
  const bg = resolve(host, 'var(--ui-bg)')
  const dark = getComputedStyle(host).getPropertyValue('--ui-bg') && bg
    ? 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b < 128
    : matchMedia('(prefers-color-scheme: dark)').matches
  const color = resolve(host, css) ?? { r: 125, g: 211, b: 252 }
  const tone = (l: (l: number) => number, c: (c: number) => number, turn = 0): Rgb => {
    const [r, g, b] = shade([color.r, color.g, color.b], l, c, turn)
    return { r, g, b }
  }
  return dark
    ? { css, dark, base: color, deep: tone(l => l * 0.62, c => c * 1.1, 10), core: mix(color, WHITE, 0.88) }
    : { css, dark, base: tone(l => l * 0.83, c => c * 1.25, 4), deep: tone(l => l * 0.58, c => c * 1.2, 12), core: WHITE }
}

/** A drop of water lit as a small lens, to be scaled to size */
export function beadSprite(ink: Ink) {
  const n = 64
  const cv = document.createElement('canvas')
  cv.width = cv.height = n
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(n, n)
  const shadow = ink.dark ? mix(ink.deep, { r: 4, g: 14, b: 30 }, 0.5) : ink.deep
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) + 0.5) / n * 2 - 1
    const y = (((i / n) | 0) + 0.5) / n * 2 - 1
    const d = Math.hypot(x, y) / 0.94
    if (d > 1) continue
    const z = Math.sqrt(1 - d * d)
    // Light enters at the top left and is focused on the far side
    const far = clamp((x * 0.55 + y * 0.83) * 0.9 + 0.1) ** 2 * (1 - smooth(0.86, 1, d))
    const near = smooth(0.2, -0.9, x * 0.55 + y * 0.83)
    const glint = Math.exp(-((x + 0.34) ** 2 + (y + 0.42) ** 2) / 0.022)
    const rim = (1 - z) ** 2
    let c = mix(ink.base, shadow, clamp(near * 0.7 + rim * 0.6))
    c = mix(c, ink.core, clamp(far * 1.15))
    c = mix(c, WHITE, clamp(glint * 1.3))
    const a = clamp(0.2 + near * 0.3 + rim * 0.5 + far * 0.65 + glint) * smooth(1, 0.9, d)
    img.data.set([c.r, c.g, c.b, a * 255], i * 4)
  }
  ctx.putImageData(img, 0, 0)
  return cv
}

const VERTEX_FULL = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0., 1.); }`

export interface Program { id: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }

const kindsOf = (gl: WebGL2RenderingContext) => ({
  four: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
  two: [gl.RG16F, gl.RG, gl.HALF_FLOAT],
  bytes: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
} as const)

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
export class View {
  readonly cv = document.createElement('canvas')
  readonly gl: WebGL2RenderingContext | null
  users = 0
  private floats = false
  private programs = new Map<string, Program | undefined>()
  private quad: WebGLVertexArrayObject | null = null

  constructor() {
    this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false })
    this.floats = !!this.gl && !!(this.gl.getExtension('EXT_color_buffer_float') || this.gl.getExtension('EXT_color_buffer_half_float'))
  }

  get lost() {
    return !!this.gl?.isContextLost()
  }

  get ok() {
    return !!this.gl && !this.lost
  }

  /** Compiles on first use; `attributes` are bound to locations in order */
  program(name: string, fragment: string, vertex = VERTEX_FULL, attributes = ['at']): Program | undefined {
    if (this.programs.has(name)) return this.programs.get(name)
    const gl = this.gl!
    const id = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(id, shader)
    }
    attributes.forEach((a, i) => gl.bindAttribLocation(id, i, a))
    gl.linkProgram(id)
    let made: Program | undefined
    if (gl.getProgramParameter(id, gl.LINK_STATUS)) {
      made = { id, at: {} }
      const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
      for (let i = 0; i < n; i++) {
        const uniform = gl.getActiveUniform(id, i)!.name.replace('[0]', '')
        made.at[uniform] = gl.getUniformLocation(id, uniform)
      }
    }
    this.programs.set(name, made)
    return made
  }

  /** A vertex array over one interleaved buffer; `sizes` are the floats per attribute */
  array(data: Float32Array, sizes: number[], shape?: { data: Float32Array, size: number }) {
    const gl = this.gl!
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buffers: (WebGLBuffer | null)[] = []
    let at = 0
    const bind = (values: Float32Array, parts: number[], divisor: number) => {
      const buffer = gl.createBuffer()
      buffers.push(buffer)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW)
      const stride = parts.reduce((a, b) => a + b, 0) * 4
      let offset = 0
      for (const size of parts) {
        gl.enableVertexAttribArray(at)
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset)
        gl.vertexAttribDivisor(at++, divisor)
        offset += size * 4
      }
    }
    if (shape) bind(shape.data, [shape.size], 0)
    bind(data, sizes, shape ? 1 : 0)
    gl.bindVertexArray(null)
    return {
      vao,
      count: data.length / sizes.reduce((a, b) => a + b, 0),
      free: () => {
        for (const b of buffers) gl.deleteBuffer(b)
        gl.deleteVertexArray(vao)
      },
    }
  }

  /** Layers to draw a surface into, a number of half floats each or bytes; none where the browser can't */
  layers(w: number, h: number, kinds: (keyof ReturnType<typeof kindsOf>)[]) {
    const gl = this.gl!
    if (!this.floats) return undefined
    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    const all = kindsOf(gl)
    const textures = kinds.map((kind, i) => {
      const [format, layout, type] = all[kind]
      const t = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, layout, type, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)
      return t
    })
    gl.drawBuffers(kinds.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
    gl.activeTexture(gl.TEXTURE0)
    this.floats = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    const free = () => {
      for (const t of textures) gl.deleteTexture(t)
      gl.deleteFramebuffer(fbo)
    }
    if (this.floats) return { w, h, fbo, textures, free }
    free()
    return undefined
  }

  /** Covers the viewport with the program in use */
  fill() {
    const gl = this.gl!
    this.quad ??= this.array(new Float32Array([-1, -1, 3, -1, -1, 3]), [2]).vao
    gl.bindVertexArray(this.quad)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** Clears a part of the shared canvas for one frame; it grows only, so instances don't reallocate it in turn */
  open(f: Frame) {
    const gl = this.gl!
    const dpr = Math.min(f.dpr, 2, Math.sqrt((f.light ? LIGHT_PIXELS : PIXELS) / (f.w * f.h)))
    const w = Math.ceil(f.w * dpr)
    const h = Math.ceil(f.h * dpr)
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    return { w, h, dpr }
  }

  copy(f: Frame, size: { w: number, h: number, dpr: number }) {
    f.ctx.drawImage(this.cv, 0, this.cv.height - size.h, size.w, size.h, 0, 0, size.w / size.dpr, size.h / size.dpr)
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

export const colour = (gl: WebGL2RenderingContext, at: WebGLUniformLocation | null | undefined, c: Rgb) => gl.uniform3f(at ?? null, c.r / 255, c.g / 255, c.b / 255)

/** Without WebGL: a cold outline and nothing else */
export function plainIce(f: Frame, ice: Ice) {
  const level = ice.cover * (1 - ice.melt) * ice.alpha
  for (const [width, alpha] of [[12, 0.12], [5, 0.25], [1.5, 0.9]] as const) {
    f.ctx.beginPath()
    f.ctx.roundRect(ice.x - ice.w / 2, ice.y - ice.h / 2, ice.w, ice.h, ice.r)
    f.ctx.lineWidth = width
    f.ctx.strokeStyle = rgba(ice.ink.base, alpha * level)
    f.ctx.stroke()
  }
}

/**
 * Everything around the drawing: canvas, loop, colours, the timing of freezing, breaking and melting,
 * and the still picture for reduced motion. The engine only draws the ice.
 */
export function useFrostStage(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FrostOptions>,
  engine: Engine,
) {
  const active = ref(false)
  const ices: Ice[] = []
  let raf = 0
  let last = 0
  let time = 0
  let calm = false
  let light = false
  let unwatch: (() => void) | undefined
  let seen = true
  const clips = createClips()
  let zoom = 1
  let themes: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: (() => void) | undefined

  /** Times the frames while the ice changes, not while it only glints */
  function pace(on: boolean) {
    if (on) unwatch ??= watchPace()
    else {
      unwatch?.()
      unwatch = undefined
    }
  }

  /** Reads the element's place; true when its size changed */
  function measure(ice: Ice, cv: HTMLCanvasElement) {
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    const rect = rectOf(ice.el, zoom)
    ice.x = rect.left + rect.width / 2 - host.left
    ice.y = rect.top + rect.height / 2 - host.top
    if (Math.abs(rect.width - ice.w) < 0.6 && Math.abs(rect.height - ice.h) < 0.6) return false
    ice.w = rect.width
    ice.h = rect.height
    ice.r = Math.min(parseFloat(getComputedStyle(ice.el).borderTopLeftRadius) || 0, ice.w / 2, ice.h / 2)
    ice.k = clamp(Math.sqrt(Math.min(ice.w, ice.h) / 150), 0.45, 1)
    return true
  }

  function iceFor(cv: HTMLCanvasElement, el: HTMLElement, css: string) {
    let ice = ices.find(o => o.el === el)
    const host = cv.parentElement ?? el
    if (!ice) {
      ice = {
        el, ink: mixInk(host, css), w: 0, h: 0, r: 0, x: 0, y: 0, k: 1, from: undefined, hit: { x: 0, y: 0 }, power: 1, phase: 'rest', held: false,
        age: 0, start: 0, wait: 0, cover: 0, melt: 0, crack: 0, burst: -1, chill: 0, alpha: 1, reduced: false,
      }
      ices.push(ice)
      measure(ice, cv)
      sizes?.observe(el)
    }
    else if (ice.ink.css !== css) ice.ink = mixInk(host, css)
    ice.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    return ice
  }

  /** Moves the ice on; false when nothing about it is changing */
  function advance(ice: Ice, dt: number) {
    const rest = ice.chill ? 0.14 + 0.48 * ice.chill : 0
    const before = ice.cover
    ice.age += dt
    if (ice.burst >= 0 && (ice.burst += dt) > BURST) ice.burst = -1
    if (ice.reduced) {
      const hold = ice.phase === 'freeze' ? STILL : 0.7
      const shown = ice.phase === 'rest' ? 0 : smooth(0, 0.4, ice.age) * (ice.held ? 1 : 1 - smooth(hold, hold + 0.8, ice.age))
      if (ice.phase !== 'rest' && !ice.held && ice.age > hold + 0.8) ice.phase = 'rest'
      if (!ice.cover) {
        ice.cover = 0.8
        engine.grow(ice)
      }
      ice.alpha = Math.max(shown, rest * 1.2)
      if (!ice.alpha && ice.phase === 'rest') ice.cover = 0
      return ice.phase !== 'rest' && !(ice.held && ice.age > 0.4)
    }
    ice.alpha = 1
    const bare = ice.cover < 0.001
    const { phase, start } = ice
    if (phase !== 'thaw') ice.melt = Math.max(0, ice.melt - dt * 3)
    if (phase !== 'shatter') ice.crack = 0
    if (phase === 'freeze') {
      const t = clamp(ice.age / GROW)
      ice.cover = ice.held || ice.age < HOLD ? start + (1 - start) * (1 - (1 - t) ** 1.7) : 1 + (rest - 1) * smooth(HOLD, HOLD + LEAVE, ice.age)
      if (!ice.held && ice.age > HOLD + LEAVE) ice.phase = 'rest'
    }
    else if (phase === 'rest') {
      ice.wait -= dt
      if (ice.wait <= 0) ice.cover += clamp(rest - ice.cover, -dt * 0.6, dt * 0.5)
    }
    else {
      const full = Math.max(start, phase === 'shatter' ? 1 : 0.8)
      const snap = (full - start) * SNAP
      ice.cover = ice.age < snap ? start + (full - start) * (1 - (1 - ice.age / snap) ** 2) : full
      const t = ice.age - snap
      if (phase === 'shatter' && t > 0) {
        if (!ice.crack) engine.crack(ice)
        ice.crack = clamp(t / CRACK, 0.001)
        if (t > CRACK) {
          engine.burst(ice)
          jolt(ice)
          Object.assign(ice, { phase: 'rest', crack: 0, cover: 0, burst: 0, wait: 0.9, from: undefined })
        }
      }
      else if (phase === 'thaw' && t > 0) {
        if (!ice.melt) engine.melt(ice)
        ice.melt = clamp(t / MELT, 0.001)
        if (t > MELT) Object.assign(ice, { phase: 'rest', melt: 0, cover: 0, wait: 0.5, from: undefined })
      }
    }
    if (bare && ice.cover > 0) engine.grow(ice)
    const closed = ice.age > GROW && (ice.held || ice.age < HOLD)
    return (ice.phase !== 'rest' && !closed) || ice.burst >= 0 || ice.cover !== before || (ice.wait > 0 && rest > 0)
  }

  /** The element gives a little when its ice bursts */
  function jolt(ice: Ice) {
    const { hit, k } = ice
    const x = -hit.x / ice.w * 3 * k
    const y = -hit.y / ice.h * 3 * k
    const to = (a: number) => ({ transform: `translate(${(x * a).toFixed(2)}px, ${(y * a + a * 1.2 * k).toFixed(2)}px) scale(${(1 - a * 0.014).toFixed(4)})` })
    ice.el.animate([to(0), { ...to(1), offset: 0.16 }, { ...to(-0.45), offset: 0.42 }, { ...to(0.15), offset: 0.7 }, to(0)], { duration: 420, easing: 'ease-out', composite: 'add' })
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (!seen) return settle()
    if (calm) light = isLight()
    // Resting ice only glints, which half the frames are enough for
    if (now - last < (calm ? 30 : light ? 13 : 0)) {
      raf = requestAnimationFrame(tick)
      return
    }
    const dt = clamp((now - last) / 1000, 0.001, 0.045)
    last = now
    // Reduced motion shows one still picture, so the light stands still too
    if (!ices.every(o => o.reduced)) time += dt
    const w = cv.offsetWidth
    const h = cv.offsetHeight
    zoom = scaleOf(cv)
    // The ice itself is drawn no finer than this either
    const dpr = densityOf(zoom, light ? 1.5 : 2)
    const cw = Math.round(w * dpr)
    const ch = Math.round(h * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    let busy = false
    for (const ice of ices) if (advance(ice, dt)) busy = true
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, cw, ch)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (engine.draw({ ctx, dt, time, w, h, dpr, view: openPart(rectOf(cv, zoom), clips.of(cv), zoom, w, h), light }, ices)) busy = true
    calm = !busy
    pace(busy)
    const alive = busy || ices.some(o => !o.reduced && (o.cover > 0 || o.chill))
    if (alive) raf = requestAnimationFrame(tick)
    else if (!ices.some(o => o.chill || o.held)) stop()
  }

  /** Out of sight nothing is drawn: every ice jumps to where it ends up and waits there */
  function settle() {
    pace(false)
    for (let left = 500; left && ices.filter(o => advance(o, 0.04) || (o.phase === 'freeze' && !o.held)).length; left--);
    if (!ices.some(o => o.chill || o.held)) stop()
  }

  function run() {
    // Ice that is changing keeps the version it started in
    if (calm || !active.value) light = isLight()
    active.value = true
    calm = false
    if (!themes) {
      clips.reset()
      if (canvas.value) {
        sight = watchOnScreen(canvas.value, (on) => {
          seen = on
          if (on) run()
        })
      }
      // A theme switch recolours ice that is already there
      themes = new MutationObserver(() => {
        const host = canvas.value?.parentElement
        if (!host) return
        for (const ice of ices) ice.ink = mixInk(host, ice.ink.css)
        run()
      })
      themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
      sizes = new ResizeObserver(() => {
        const cv = canvas.value
        if (!cv || !active.value) return
        clips.reset()
        for (const ice of ices) if (measure(ice, cv) && ice.cover) engine.grow(ice)
        run()
      })
      if (canvas.value) sizes.observe(canvas.value)
      for (const ice of ices) sizes.observe(ice.el)
    }
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    pace(false)
    themes?.disconnect()
    sizes?.disconnect()
    sight?.()
    themes = sizes = sight = undefined
    seen = true
    ices.length = 0
    engine.clear()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /** Fires a preset. `origin` is in client coordinates; without one the ice grows evenly and breaks from its centre. */
  function trigger(origin?: FrostOrigin, burst: FrostBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    if (!power) return
    const ice = iceFor(cv, el, burst.color ?? opts.color ?? ICE)
    measure(ice, cv)
    const host = rectOf(cv, zoom)
    const from = origin && pointOf(origin, zoom)
    const at = from && {
      x: clamp(from.x - host.left - ice.x, -ice.w / 2, ice.w / 2),
      y: clamp(from.y - host.top - ice.y, -ice.h / 2, ice.h / 2),
    }
    const phase = burst.preset ?? 'freeze'
    // Ice that is already breaking or melting carries on
    if (!ice.reduced && ice.phase === phase && phase !== 'freeze') return
    // The still picture is already there when it breaks or melts, so it only has to fade
    ice.age = ice.reduced && ice.cover && phase !== 'freeze' ? 0.4 : 0
    ice.phase = phase
    ice.held = phase === 'freeze' && !!(burst.hold ?? opts.hold)
    ice.power = power
    ice.start = ice.cover
    if (at || phase === 'shatter') ice.hit = at ?? { x: 0, y: 0 }
    if (!ice.cover) ice.from = at
    run()
  }

  /** Keeps a light frost on the element, 0–1; 0 lets it go. Reduced motion keeps a still one. */
  function setChill(level: number, opts: Pick<FrostBurst, 'color' | 'target'> = {}) {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (typeof window === 'undefined') return
    for (const ice of ices) ice.chill = 0
    if (cv && el && level > 0) iceFor(cv, el, opts.color ?? toValue(options).color ?? ICE).chill = clamp(level)
    if (ices.length) run()
  }

  /** Lets held ice go, on one element or on all: it retreats like any other freeze */
  function release(el?: HTMLElement) {
    for (const ice of ices) {
      if (!ice.held || (el && ice.el !== el)) continue
      ice.held = false
      if (ice.reduced) ice.age = STILL
      else if (ice.age > GROW) ice.age = HOLD
    }
    if (ices.length) run()
  }

  onBeforeUnmount(stop)

  return { trigger, release, setChill, stop, active }
}
