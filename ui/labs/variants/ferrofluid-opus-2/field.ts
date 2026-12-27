import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface FerrofluidOptions {
  /** Any CSS colour; tints the sheen on the black fluid */
  color?: string
  /** Strength of the field and amount of fluid, 0–2 */
  intensity?: number
}

export interface FerrofluidOrigin {
  x: number
  y: number
}

/**
 * - `spike`: a burst of spikes from the press point that relaxes back
 * - `attract`: fluid flows in and stays on the element until a `release`
 * - `release`: the field drops, the fluid runs down, drips off and drains away
 */
export type FerrofluidPreset = 'spike' | 'attract' | 'release'

export interface FerrofluidBurst {
  preset?: FerrofluidPreset
  /** Sheen for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to act on; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

export interface Rgb { r: number, g: number, b: number }

export interface Ink {
  css: string
  dark: boolean
  /** The sheen, and the neighbouring hue it shifts to at a flat angle */
  sheen: Rgb
  shift: Rgb
}

/** The outline in the element's own space, centred on 0,0 with y down */
export interface Shape { w: number, h: number, r: number, perimeter: number }

export interface Subject {
  el: HTMLElement
  css: string
  ink: Ink
  shape: Shape
  /** Centre in canvas px */
  x: number
  y: number
  /** Room in px around the element inside the canvas */
  room: number
  /** The magnet's pole, relative to the centre */
  pole: { x: number, y: number }
  /** Strength of the magnet right now and where it is heading, 0–1 */
  pull: number
  pullGoal: number
  /** Fluid is meant to stay on the element */
  hold: boolean
  calm: number
  reduced: boolean
  sim: Sim
}

export interface Shot { preset: FerrofluidPreset, x: number, y: number, power: number }
export interface Frame { ctx: CanvasRenderingContext2D, time: number, w: number, h: number, dpr: number }

export interface Sim {
  fire: (shot: Shot) => void
  /** `rest`: fluid is there but still, so the last frame can stay; `gone`: nothing left */
  step: (dt: number, time: number) => 'flow' | 'rest' | 'gone'
  /** False when it could not draw, e.g. without WebGL */
  draw: (f: Frame) => boolean
}

export interface Engine {
  create: (s: Subject) => Sim
  clear: () => void
}

export const SHEEN = '#7c9cff'
export const TAU = Math.PI * 2
export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export interface EdgePoint { x: number, y: number, nx: number, ny: number }

/** Point and outward normal at arc length `s`, clockwise from the start of the top edge; reuses `out` */
export function edgeAt(g: Shape, s: number, out: EdgePoint) {
  const { w, h, r } = g
  const arc = (Math.PI / 2) * r
  const a = w - 2 * r
  const b = h - 2 * r
  const half = g.perimeter / 2
  let d = ((s % g.perimeter) + g.perimeter) % g.perimeter
  // The second half is the first one turned by 180°
  const sign = d >= half ? -1 : 1
  if (sign < 0) d -= half
  let x: number
  let y: number
  let nx = 0
  let ny = -1
  if (d <= a) {
    x = -a / 2 + d
    y = -h / 2
  }
  else if (d > a + arc && d <= a + arc + b) {
    x = w / 2
    y = -b / 2 + d - a - arc
    nx = 1
    ny = 0
  }
  else {
    const top = d <= a + arc
    const t = (top ? -Math.PI / 2 : 0) + (r ? (d - a - (top ? 0 : arc + b)) / r : 0)
    nx = Math.cos(t)
    ny = Math.sin(t)
    x = a / 2 + nx * r
    y = (top ? -b / 2 : b / 2) + ny * r
  }
  out.x = x * sign
  out.y = y * sign
  out.nx = nx * sign
  out.ny = ny * sign
  return out
}

/** Signed distance to the outline, negative inside */
export function distance(g: Shape, x: number, y: number) {
  const qx = Math.abs(x) - g.w / 2 + g.r
  const qy = Math.abs(y) - g.h / 2 + g.r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - g.r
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
  if (!c || !computed) return undefined
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? { r: r!, g: g!, b: b! } : undefined
}

function mixInk(host: Element, css: string): Ink {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg') ? resolve(host, 'var(--ui-bg)') : undefined
  const dark = bg
    ? 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b < 128
    : matchMedia('(prefers-color-scheme: dark)').matches
  const sheen = resolve(host, css) ?? { r: 124, g: 156, b: 255 }
  const shift = resolve(host, `oklch(from rgb(${sheen.r} ${sheen.g} ${sheen.b}) l c calc(h - 62))`) ?? sheen
  return { css, dark, sheen, shift }
}

/** Still, glossy coat along the outline: all there is for reduced motion, or without WebGL */
function coat(ctx: CanvasRenderingContext2D, s: Subject, level: number) {
  const { shape: g, ink } = s
  const tint = `${ink.sheen.r},${ink.sheen.g},${ink.sheen.b}`
  const line = (grow: number, width: number, style: string) => {
    ctx.beginPath()
    ctx.roundRect(s.x - g.w / 2 - grow, s.y - g.h / 2 - grow, g.w + grow * 2, g.h + grow * 2, g.r + grow)
    ctx.lineWidth = width
    ctx.strokeStyle = style
    ctx.stroke()
  }
  ctx.globalAlpha = level
  line(2, 14, `rgba(${tint},0.08)`)
  line(2, 9, `rgba(${tint},0.14)`)
  line(2, 5, ink.dark ? '#07080c' : '#0b0c10')
  line(4, 0.8, `rgba(${tint},0.8)`)
  line(2.6, 0.9, 'rgba(255,255,255,0.55)')
  ctx.globalAlpha = 1
}

const VERTEX = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0., 1.); }`

/** Reflections on black fluid. Space: x right, y down, z to the viewer. */
export const STUDIO = `
uniform vec3 uSheen, uShift;
uniform float uDark, uKick;

float panel(vec3 r, vec3 at, vec2 size, float soft) {
  vec3 u = normalize(cross(at, vec3(0., 0., 1.)));
  vec3 v = cross(u, at);
  float f = dot(r, at);
  vec2 q = abs(vec2(dot(r, u), dot(r, v))) / max(f, .001) - size;
  return f <= 0. ? 0. : 1. - smoothstep(-soft, soft, max(q.x, q.y));
}
// A dim room: a large softbox above, a strip light on the right, tinted lamps below and on the left
vec3 room(vec3 r, float blur) {
  float up = -r.y;
  vec3 c = mix(vec3(.05), mix(vec3(.6), vec3(.22, .25, .32), uDark), smoothstep(-.4, 1., up));
  float key = panel(r, normalize(vec3(-.42, -.74, .5)), vec2(.5, .2), .05 + blur);
  float strip = panel(r, normalize(vec3(.88, -.2, .26)), vec2(.6, .09), .04 + blur);
  float low = panel(r, normalize(vec3(.12, .93, .2)), vec2(.9, .1), .07 + blur);
  float side = panel(r, normalize(vec3(-.95, .22, .1)), vec2(.5, .1), .07 + blur);
  c += vec3(1., .99, .97) * key * (8. + 5. * smoothstep(.4, 1., up));
  c += mix(vec3(1.), uSheen, .35) * strip * 5.;
  c += uKick * uSheen * (low * mix(3.5, 9., uDark) + smoothstep(.0, 1., r.y) * mix(.5, 1.1, uDark));
  c += uKick * uShift * (side * mix(2., 5., uDark) + smoothstep(.3, 1., -r.x) * smoothstep(.7, -.1, abs(r.y)) * mix(.4, .7, uDark));
  return c;
}
// Linear light; 'open' is how much of the room this point sees, 'blur' softens lamps on tight curves
vec3 wet(vec3 n, vec3 v, float open, float blur) {
  float face = clamp(dot(n, v), 0., 1.);
  float edge = pow(1. - face, 5.);
  float gloss = .075 + mix(.45, .6, uDark) * edge;
  vec3 c = room(reflect(-v, n), blur) * gloss * open;
  // Thin film: the tint slides to its neighbour as the surface turns away
  float turn = 1. - face;
  vec3 film = mix(uSheen, uShift, .5 + .5 * sin(turn * 7. + n.x * 1.6));
  c += film * (turn * turn * (1. - edge) * .16 + .006) * open * uKick * mix(.7, 1.25, uDark);
  return c;
}
vec3 expose(vec3 c) {
  c = c * (1. + c * .12) / (1. + c);
  return pow(c, vec3(1. / 2.2)) * 1.06;
}
`

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
export class Glass {
  readonly cv = document.createElement('canvas')
  readonly gl: WebGL2RenderingContext | null
  private at = new Map<string, WebGLUniformLocation | null>()
  private program: WebGLProgram | null = null
  private textures: { tex: WebGLTexture, w: number, h: number }[] = []
  users = 0

  constructor(fragment: string) {
    this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
    if (this.gl && !this.build(this.gl, fragment)) this.gl = null
  }

  get ready() {
    return !!this.gl && !this.gl.isContextLost()
  }

  private build(gl: WebGL2RenderingContext, fragment: string) {
    const program = this.program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)
      if (!shader) return false
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const at = gl.getAttribLocation(program, 'at')
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
    return true
  }

  loc(name: string) {
    if (!this.at.has(name)) this.at.set(name, this.gl!.getUniformLocation(this.program!, name))
    return this.at.get(name)!
  }

  set(name: string, ...v: number[]) {
    const gl = this.gl!
    const at = this.loc(name)
    if (v.length === 1) gl.uniform1f(at, v[0]!)
    else if (v.length === 2) gl.uniform2f(at, v[0]!, v[1]!)
    else if (v.length === 3) gl.uniform3f(at, v[0]!, v[1]!, v[2]!)
    else gl.uniform4f(at, v[0]!, v[1]!, v[2]!, v[3]!)
  }

  /** Uploads floats as texture `unit`: four channels to look up exactly, or one that is filtered */
  data(name: string, unit: number, w: number, h: number, values: Float32Array, filtered = false) {
    const gl = this.gl!
    let t = this.textures[unit]
    gl.activeTexture(gl.TEXTURE0 + unit)
    const format = filtered ? gl.RED : gl.RGBA
    if (!t || t.w !== w || t.h !== h) {
      if (t) gl.deleteTexture(t.tex)
      t = this.textures[unit] = { tex: gl.createTexture(), w, h }
      gl.bindTexture(gl.TEXTURE_2D, t.tex)
      const filter = filtered ? gl.LINEAR : gl.NEAREST
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texImage2D(gl.TEXTURE_2D, 0, filtered ? gl.R16F : gl.RGBA32F, w, h, 0, format, gl.FLOAT, values)
    }
    else {
      gl.bindTexture(gl.TEXTURE_2D, t.tex)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, format, gl.FLOAT, values)
    }
    gl.uniform1i(this.loc(name), unit)
  }

  /** Sets what every fluid needs, draws, and copies the result onto the subject's own canvas */
  render(f: Frame, s: Subject, maxPixels: number, uniforms: () => void) {
    const gl = this.gl!
    const { ink, shape: g } = s
    const dpr = Math.min(f.dpr, 2, Math.sqrt(maxPixels / (f.w * f.h)))
    const w = Math.ceil(f.w * dpr)
    const h = Math.ceil(f.h * dpr)
    // Grows only, so instances of different sizes don't reallocate it in turn
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    gl.viewport(0, 0, w, h)
    this.set('uSize', f.w, f.h)
    this.set('uDpr', dpr)
    this.set('uDark', ink.dark ? 1 : 0)
    this.set('uCentre', s.x, s.y)
    this.set('uHalf', g.w / 2, g.h / 2)
    this.set('uRadius', g.r)
    const tint = (name: string, c: Rgb) => this.set(name, (c.r / 255) ** 2.2, (c.g / 255) ** 2.2, (c.b / 255) ** 2.2)
    tint('uSheen', ink.sheen)
    tint('uShift', ink.shift)
    // How bright the tinted lamps are; a fluid seen from the front catches more of them
    this.set('uKick', 1)
    uniforms()
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    f.ctx.drawImage(this.cv, 0, this.cv.height - h, w, h, 0, 0, w / dpr, h / dpr)
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

/**
 * Everything around the fluid: canvas, loop, colours, the pointer as a magnet and the still coat for
 * reduced motion. The engine moves and draws the fluid. The loop sleeps while the fluid lies still.
 */
export function useFerrofluidField(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FerrofluidOptions>,
  engine: Engine,
) {
  const active = ref(false)
  const subjects: Subject[] = []
  let raf = 0
  let last = 0
  let time = 0
  let themes: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let magnet = 0
  let pointer: { x: number, y: number } | undefined

  function measure(s: Subject, host: DOMRect) {
    const rect = s.el.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    if (w !== s.shape.w || h !== s.shape.h) {
      const r = Math.min(parseFloat(getComputedStyle(s.el).borderTopLeftRadius) || 0, w / 2, h / 2)
      s.shape = { w, h, r, perimeter: 2 * (w + h - 4 * r) + TAU * r }
    }
    s.x = rect.left + w / 2 - host.left
    s.y = rect.top + h / 2 - host.top
    s.room = Math.min(s.x - w / 2, s.y - h / 2, host.width - s.x - w / 2, host.height - s.y - h / 2)
  }

  function subjectFor(cv: HTMLCanvasElement, el: HTMLElement, css: string): Subject {
    const host = cv.getBoundingClientRect()
    let s = subjects.find(o => o.el === el)
    if (!s) {
      s = {
        el, css, ink: mixInk(cv.parentElement ?? el, css), shape: { w: 0, h: 0, r: 0, perimeter: 0 }, x: 0, y: 0, room: 0,
        pole: { x: 0, y: 0 }, pull: 0, pullGoal: 0, hold: false, calm: 0, reduced: false, sim: undefined as unknown as Sim,
      }
      measure(s, host)
      s.sim = engine.create(s)
      subjects.push(s)
      sizes?.observe(el)
    }
    else measure(s, host)
    if (s.css !== css) {
      s.css = css
      s.ink = mixInk(cv.parentElement ?? el, css)
    }
    s.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    return s
  }

  /** Moves the pole along with the pointer, a little behind it */
  function follow(s: Subject, host: DOMRect, dt: number) {
    if (pointer && s.pullGoal) {
      const x = pointer.x - host.left - s.x
      const y = pointer.y - host.top - s.y
      const k = s.pull < 0.02 ? 1 : 1 - Math.exp(-dt * 13)
      s.pole.x += (x - s.pole.x) * k
      s.pole.y += (y - s.pole.y) * k
      if (Math.abs(x - s.pole.x) + Math.abs(y - s.pole.y) > 0.3) return true
    }
    const before = s.pull
    s.pull += (s.pullGoal - s.pull) * (1 - Math.exp(-dt * (s.pullGoal ? 9 : 5)))
    if (Math.abs(s.pullGoal - s.pull) < 0.004) s.pull = s.pullGoal
    return s.pull !== before
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000))
    last = now
    time += dt
    const host = cv.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    let busy = false
    for (let i = subjects.length - 1; i >= 0; i--) {
      const s = subjects[i]!
      measure(s, host)
      const moving = follow(s, host, dt)
      const goal = s.hold ? 1 : 0
      const calm = s.calm
      s.calm = s.calm > goal ? Math.max(goal, s.calm - dt / 0.6) : Math.min(goal, s.calm + dt / 0.35)
      if (s.reduced) {
        if (s.calm) coat(ctx, s, smooth(0, 1, s.calm))
        if (s.calm !== calm) busy = true
        else if (!s.calm) subjects.splice(i, 1)
        continue
      }
      const state = s.sim.step(dt, time)
      if (state === 'flow' || moving) busy = true
      else if (state === 'gone' && !s.pullGoal) {
        subjects.splice(i, 1)
        continue
      }
      if (!s.sim.draw({ ctx, time, w: host.width, h: host.height, dpr })) coat(ctx, s, Math.max(smooth(0, 1, s.calm), s.pull))
    }
    if (busy) raf = requestAnimationFrame(tick)
    else if (!subjects.length) stop()
  }

  function run() {
    active.value = true
    if (!themes) {
      themes = new MutationObserver(() => {
        const host = canvas.value?.parentElement
        if (!host) return
        for (const s of subjects) s.ink = mixInk(host, s.css)
        run()
      })
      themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
      sizes = new ResizeObserver(() => active.value && run())
      if (canvas.value) sizes.observe(canvas.value)
      for (const s of subjects) sizes.observe(s.el)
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
    sizes?.disconnect()
    themes = sizes = undefined
    subjects.length = 0
    engine.clear()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /** Fires an effect. `origin` is in client coordinates; without one it acts from the top of the element. */
  function trigger(origin?: FerrofluidOrigin, burst: FerrofluidBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    if (!power) return
    const s = subjectFor(cv, el, burst.color ?? opts.color ?? SHEEN)
    const preset = burst.preset ?? 'spike'
    if (preset !== 'spike') s.hold = preset === 'attract'
    if (s.reduced) s.calm = preset === 'attract' ? s.calm : 1
    else {
      const host = cv.getBoundingClientRect()
      s.sim.fire({
        preset,
        x: origin ? origin.x - host.left - s.x : 0,
        y: origin ? origin.y - host.top - s.y : -s.shape.h / 2,
        power: 0.4 + power * 0.6,
      })
    }
    run()
  }

  /** The pointer is a magnet for as long as it is on or close to the element */
  function onMove(e: PointerEvent) {
    const cv = canvas.value
    const el = target()
    if (!cv || !el) return
    pointer = { x: e.clientX, y: e.clientY }
    const box = el.getBoundingClientRect()
    const near = Math.max(box.left - e.clientX, e.clientX - box.right, box.top - e.clientY, e.clientY - box.bottom)
    if (near > (box.left - cv.getBoundingClientRect().left) * 0.6) return onLeave()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const s = subjectFor(cv, el, toValue(options).color ?? SHEEN)
    s.pullGoal = magnet
    run()
  }

  function onLeave() {
    let any = false
    for (const s of subjects) {
      any ||= s.pullGoal > 0
      s.pullGoal = 0
    }
    if (any) run()
  }

  function onUp(e: PointerEvent) {
    if (e.pointerType !== 'mouse') onLeave()
  }

  function listen(on: boolean) {
    const act = on ? 'addEventListener' : 'removeEventListener'
    window[act]('pointermove', onMove as EventListener, { passive: true })
    window[act]('pointerdown', onMove as EventListener, { passive: true })
    window[act]('pointerup', onUp as EventListener)
    window[act]('pointercancel', onUp as EventListener)
    document.documentElement[act]('pointerleave', onLeave)
  }

  /** Strength of the pointer as a magnet, 0–1; 0 switches it off */
  function setMagnet(level: number) {
    if (typeof window === 'undefined') return
    const next = clamp(level)
    if (!magnet !== !next) listen(next > 0)
    magnet = next
    if (!next) return onLeave()
    for (const s of subjects) if (s.pullGoal) s.pullGoal = next
    if (subjects.length) run()
  }

  onBeforeUnmount(() => {
    setMagnet(0)
    stop()
  })

  return { trigger, setMagnet, stop, active }
}
