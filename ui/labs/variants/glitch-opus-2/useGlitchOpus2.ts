import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export type GlitchPreset = 'glitch' | 'boot' | 'crash' | 'scan'
export interface GlitchOrigin { x: number, y: number }
export interface GlitchOptions { preset?: GlitchPreset, color?: string, intensity?: number }
export interface GlitchBurst extends GlitchOptions { target?: HTMLElement }

type Rgb = [number, number, number]

/** The recorded wave at one moment; everything at rest is the untouched element */
interface Wave {
  opacity: number
  /** How much of the image has come out of the speckle, 0–1 */
  image: number
  /** Blur of the image in px */
  blur: number
  /** Distance between the two wavelengths, px */
  split: number
  /** Refraction of the image, px */
  bend: number
  /** Laser grain in the plate */
  speckle: number
  /** Diffraction along the outline, and how far out of focus it is */
  edge: number
  depth: number
  /** Rings around the press */
  rings: number
  /** Foil light passing over: position (0–1) and brightness */
  sweep: number
  foil: number
  rim: number
}

const MS = { glitch: 480, boot: 720, crash: 800, scan: 960 }
const MAGENTA: Rgb = [0.91, 0.475, 0.976]

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const ramp = (a: number, b: number, t: number) => {
  const k = clamp((t - a) / (b - a))
  return k * k * (3 - 2 * k)
}
/** Rises fast at `at` and falls off over `tail` */
const pulse = (t: number, at: number, tail: number) => t < at ? Math.exp(-(((t - at) / 0.025) ** 2)) : Math.exp(-(t - at) / tail)

function waveAt(preset: GlitchPreset, t: number, out: Wave) {
  out.opacity = out.image = 1
  out.blur = out.split = out.bend = out.speckle = out.edge = out.rings = out.sweep = out.foil = out.rim = 0
  out.depth = 0.02
  const end = 1 - ramp(0.8, 1, t)
  if (preset === 'glitch') {
    // The reference beam is knocked, swings once and finds its phase again
    const slip = (pulse(t, 0.05, 0.17) + 0.4 * pulse(t, 0.4, 0.12)) * end
    out.split = 4.5 * slip
    out.blur = 0.9 * slip
    out.bend = 16 * slip
    out.speckle = 0.55 * slip
    out.depth = 0.03 + 0.97 * (1 - ramp(0, 0.85, t)) * (0.72 + 0.28 * Math.cos(t * 15))
    out.edge = ramp(0, 0.06, t) * end
    out.rings = 0.8 * ramp(0, 0.05, t) * (1 - ramp(0.25, 0.75, t))
    out.rim = 0.6 * end * ramp(0, 0.1, t)
  }
  else if (preset === 'scan') {
    const on = ramp(0, 0.12, t) * end
    out.sweep = mix(-0.25, 1.25, clamp(t / 0.95) * 0.6 + ramp(0, 0.95, t) * 0.4)
    out.foil = on
    out.rim = 0.4 * on
    out.edge = 0.3 * on
    out.depth = 0.1
  }
  else {
    const crash = preset === 'crash'
    const at = crash ? 0.36 : 0
    const k = clamp((t - at) / (1 - at))
    if (crash) {
      // Coherence goes: the image comes apart into grain and hangs there for a moment
      const lost = ramp(0.02, 0.28, t)
      out.image = 1 - 0.82 * lost
      out.opacity = 1 - 0.45 * lost
      out.split = 6 * lost
      out.blur = 1.6 * lost
      out.bend = 26 * lost
      out.speckle = ramp(0, 0.22, t)
      out.edge = 0.8 * ramp(0, 0.1, t)
      out.depth = 0.1 + 1.1 * lost
      out.rim = 0.35 * ramp(0, 0.1, t)
    }
    if (t >= at) {
      const lock = ramp(0, 0.62, k)
      out.image = Math.max(crash ? 0.18 : 0, ramp(0.06, 0.55, k))
      out.opacity = crash ? 0.55 + 0.45 * lock : 1
      out.split = 6 * (1 - lock)
      out.blur = 1.6 * (1 - lock)
      out.bend = 26 * (1 - lock)
      out.speckle = (crash ? 1 : ramp(0, 0.08, k)) * (1 - ramp(0.2, 0.7, k))
      out.edge = (crash ? 0.8 : ramp(0, 0.1, k) * 0.9) + 0.3 * pulse(k, 0.55, 0.1)
      out.edge *= 1 - ramp(0.65, 1, k)
      out.depth = 0.02 + 1.18 * (1 - ramp(0, 0.66, k))
      out.rings = (crash ? 0.35 : 0.6) * ramp(0, 0.1, k) * (1 - ramp(0.3, 0.7, k))
      out.rim = (0.35 + 0.75 * ramp(0.35, 0.6, k)) * (crash ? 1 : ramp(0, 0.12, k)) * (1 - ramp(0.62, 1, k))
    }
  }
  return out
}

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'
const FRAGMENT = `
precision highp float;
uniform vec2 uCanvas, uAt, uBox, uPress;
uniform float uDpr, uRadius, uTime, uSeed, uLight, uPower;
uniform float uSpeckle, uEdge, uDepth, uRings, uSweep, uFoil, uRim;
uniform vec3 uCold, uWarm, uCore;

float hash(float n) { return fract(sin(n * 91.345 + uSeed) * 47453.5453); }
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
float bell(float x, float w) { return exp(-x * x / (w * w)); }

// Laser speckle: the brightness of many plane waves with random directions and phases
float speckle(vec2 p, float k) {
  vec2 sum = vec2(0.);
  for (int i = 0; i < 16; i++) {
    float n = float(i);
    float a = 2.39996 * n + .9 * hash(n + 3.);
    float s = k * sqrt((n + .3 + .7 * hash(n + 17.)) / 16.);
    float phase = dot(p, vec2(cos(a), sin(a))) * s + 6.2832 * hash(n + 31.) + uTime * (hash(n + 47.) - .5) * 30.;
    sum += vec2(cos(phase), sin(phase));
  }
  return dot(sum, sum) / 16.;
}

// Zones of equal path length: rings that get finer outwards and drop out before they alias
float zones(float d, float z) {
  float seen = smoothstep(.42, .16, 2. * abs(d) / z);
  float w = .5 + .5 * cos(6.2832 * d * d / z);
  return w * w * seen;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uCanvas.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 p = px - uAt - uBox * .5;
  vec2 q = px - uPress;
  float d = box(p, uBox * .5, uRadius);
  float inside = smoothstep(.7, -.7, d);
  float cold = 0., warm = 0., core = 0.;

  // Fresnel fringes: the outline out of focus, closing in on the edge as the depth goes to zero
  float z = 14. + 330. * uDepth;
  float reach = 3. + 11. * sqrt(uDepth);
  float fall = exp(-abs(d) / reach) * mix(1., .4, inside) / (1. + 1.1 * uDepth);
  float swirl = .7 + .3 * sin(atan(p.y, p.x) * 2. + uTime * 9.);
  cold += uEdge * fall * swirl * zones(d, z) * .95;
  warm += uEdge * fall * (1.6 - swirl) * zones(d, z * 1.42) * .85;

  // The same waves around the press, seen through the plate
  float r = length(q);
  float zr = 90. + 1500. * uDepth;
  float size = min(14. + 70. * uDepth, 12. + .22 * length(uBox));
  float disc = exp(-r * r / (size * size)) * (inside + (1. - inside) * .35 * exp(-max(d, 0.) / 12.));
  cold += uRings * disc * zones(r, zr) * .38;
  warm += uRings * disc * zones(r + 1.5, zr * 1.3) * .38;
  core += uRings * exp(-r * r / 60.) * .35 * uDepth;

  // Grain in the plate, thinning out where the image has settled
  if (uSpeckle > .003) {
    float a = speckle(p, 2.6), b = speckle(p + 40., 2.2);
    float cloud = inside + (1. - inside) * exp(-max(d, 0.) / (2. + 7. * uDepth));
    // Slow clumps, so the grain drifts instead of lying in an even layer
    cloud *= .35 + .75 * min(speckle(p * vec2(1., 1.4) + 90., .22), 1.7);
    a = a * a * .2; b = b * b * .2;
    cold += uSpeckle * cloud * min(a, 1.6) * .62;
    warm += uSpeckle * cloud * min(b, 1.6) * .5;
    core += uSpeckle * cloud * smoothstep(.55, 1.8, a) * .8;
    cold += uSpeckle * cloud * .06;
  }

  // Foil: one band of light over a fine grating, each colour at its own angle
  if (uFoil > .003) {
    float u = (p.x + p.y * .55) / (uBox.x + uBox.y * .55) + .5;
    float v = (u - uSweep) * (uBox.x + 40.) / 60.;
    float grating = .72 + .28 * cos((p.x * .8 - p.y * .6) * 2.0944);
    float moire = .7 + .3 * cos(p.x * .19 + p.y * .31 + v * 5.);
    float glitter = speckle(p, 2.8);
    glitter = glitter * glitter * .12;
    float band = inside * grating * moire;
    cold += uFoil * band * (.3 * bell(v + .55, .62) + .15 * bell(v - 1.25, .4));
    warm += uFoil * band * (.27 * bell(v - .45, .5) + .13 * bell(v + 1.5, .35));
    core += uFoil * inside * (.1 * bell(v, .28) + .3 * min(glitter, 1.5) * bell(v, .8));
    // The edge catches it as it passes
    float lit = bell(v, .95);
    cold += uFoil * lit * (.9 * bell(d, .9) + .3 * exp(-abs(d) / 5.) * (1. - inside * .6));
    warm += uFoil * bell(v - .8, .7) * (.7 * bell(d, .9) + .22 * exp(-abs(d) / 5.) * (1. - inside * .6));
    core += uFoil * bell(v, .4) * bell(d, .8);
  }

  float side = .5 + .5 * sin(atan(p.y / uBox.y, p.x / uBox.x) + uTime * 5.);
  cold += uRim * (.62 * bell(d, .9) + .17 * exp(-abs(d) / 5.)) * (.35 + .65 * side);
  warm += uRim * (.62 * bell(d, .9) + .17 * exp(-abs(d) / 5.)) * (1. - .65 * side);

  vec2 room = min(px, uCanvas - px);
  float k = uPower * smoothstep(0., 12., min(room.x, room.y));
  cold *= k; warm *= k; core *= k;
  float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  if (uLight < .5) {
    vec3 c = 1. - exp(-1.35 * (uCold * cold + uWarm * warm + uCore * core * 1.6));
    c = max(c + grain * step(.004, max(c.r, max(c.g, c.b))), 0.);
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }
  else {
    float sum = cold + warm + core;
    float a = max(1. - exp(-1.15 * sum) + grain * step(.004, sum), 0.);
    gl_FragColor = vec4((uCold * cold + uWarm * warm + uCore * core) / max(sum, .0001) * a, a);
  }
}`

type Values = Record<string, number | number[]>
interface Painter {
  /** Draws one frame of w × h device pixels; the result sits in the canvas's bottom-left corner */
  draw: (w: number, h: number, values: Values) => HTMLCanvasElement
}

// One WebGL context for every instance on the page: browsers allow only a few
let painter: Painter | null | undefined

function createPainter(): Painter | null {
  const cv = document.createElement('canvas')
  const gl = cv.getContext('webgl', { antialias: false, depth: false })
  const program = gl?.createProgram()
  if (!gl || !program) return null
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0)
  cv.addEventListener('webglcontextlost', () => { painter = undefined }, { once: true })
  const places = new Map<string, WebGLUniformLocation | null>()
  return {
    draw(w, h, values) {
      if (cv.width < w) cv.width = w
      if (cv.height < h) cv.height = h
      gl.viewport(0, 0, w, h)
      for (const name in values) {
        const v = values[name]!
        if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name))
        const at = places.get(name)!
        if (typeof v === 'number') gl.uniform1f(at, v)
        else if (v.length === 2) gl.uniform2fv(at, v)
        else gl.uniform3fv(at, v)
      }
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return cv
    },
  }
}

/** Resolves any CSS colour (vars, oklch, …) to 0–1 RGB by painting it */
function readColor(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.hidden = true
  probe.style.color = css
  host.append(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c) return undefined
  c.fillStyle = color
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? [r! / 255, g! / 255, b! / 255] : undefined
}

function palette(host: Element, css: string) {
  const bg = readColor(host, 'var(--ui-bg, Canvas)') ?? [1, 1, 1]
  const light = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] > 0.5
  const tint = readColor(host, css) ?? [0.133, 0.827, 0.933]
  // Deeper and more saturated on light, where light can only be drawn as ink
  const shade = (gamma: number, k: number) => tint.map(v => v ** gamma * k) as Rgb
  return {
    bg,
    light,
    cold: light ? shade(1.3, 0.86) : tint,
    warm: light ? [0.75, 0.16, 0.84] as Rgb : MAGENTA,
    core: light ? shade(2.2, 0.72) : tint.map(v => 0.8 + 0.2 * v) as Rgb,
  }
}

let ids = 0

/**
 * Filter on the live element: refracted by a soft noise field, in two wavelengths (red + blue,
 * green + blue) that meet again exactly at rest, and dissolved into grain. The table undoes the
 * doubled alpha of two layers, so soft shadows keep their weight.
 */
function createImage(host: HTMLElement, w: number, h: number, bg: Rgb) {
  const id = `glitch-opus-2-${++ids}`
  const pad = 28
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'
  const fill = `rgb(${bg.map(v => Math.round(v * 255)).join(',')})`
  const seed = Math.floor(Math.random() * 99)
  // Translucent surfaces get the page behind them, or the two layers would not add up to the original
  svg.innerHTML = `<filter id="${id}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="${-pad}" y="${-pad}" width="${w + pad * 2}" height="${h + pad * 2}">
    <feComponentTransfer in="SourceAlpha"><feFuncA type="linear" slope="4" intercept="-0.7"/></feComponentTransfer>
    <feComposite result="shape"/>
    <feFlood flood-color="${fill}"/>
    <feComposite operator="in" in2="shape" result="back"/>
    <feMerge result="solid"><feMergeNode in="back"/><feMergeNode in="SourceGraphic"/></feMerge>
    <feTurbulence type="fractalNoise" baseFrequency="0.022 0.05" numOctaves="1" seed="${seed}"/>
    <feColorMatrix values="1.8 0 0 0 -0.4  0 1.8 0 0 -0.4  0 0 0 0 0.5  0 0 0 0 1" result="field"/>
    <feColorMatrix in="solid" values="1 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
    <feOffset/>
    <feDisplacementMap in2="field" xChannelSelector="R" yChannelSelector="G"/>
    <feGaussianBlur stdDeviation="0" result="warm"/>
    <feColorMatrix in="solid" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
    <feOffset/>
    <feDisplacementMap in2="field" xChannelSelector="G" yChannelSelector="R"/>
    <feGaussianBlur stdDeviation="0" result="cold"/>
    <feBlend mode="lighten" in="warm" in2="cold"/>
    <feComponentTransfer result="image"><feFuncA type="table" tableValues="0 .065 .134 .209 .293 .388 .5 .646 1"/></feComponentTransfer>
    <feTurbulence type="fractalNoise" baseFrequency="0.3" numOctaves="1" seed="${seed + 1}"/>
    <feColorMatrix result="grain"/>
    <feComposite operator="in" in="image" in2="grain"/>
  </filter>`
  host.append(svg)
  const [warm, cold] = svg.querySelectorAll('feOffset')
  const [bendWarm, bendCold] = svg.querySelectorAll('feDisplacementMap')
  const [blurWarm, blurCold] = svg.querySelectorAll('feGaussianBlur')
  const reveal = svg.querySelectorAll('feColorMatrix')[3]!
  const size = Math.min(1, 0.4 + w / 200)
  return {
    css: `url(#${id})`,
    set(s: Wave, power: number, turn: number) {
      const x = Math.cos(turn) * s.split * power
      const y = Math.sin(turn) * s.split * power * 0.5
      warm!.dx.baseVal = -x
      warm!.dy.baseVal = -y
      cold!.dx.baseVal = x
      cold!.dy.baseVal = y
      bendWarm!.scale.baseVal = s.bend * power * size
      bendCold!.scale.baseVal = s.bend * power * size * 0.8
      blurWarm!.setStdDeviation(s.blur, s.blur)
      blurCold!.setStdDeviation(s.blur, s.blur)
      reveal.setAttribute('values', `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  6 0 0 0 ${(s.image * 6.4 - 5).toFixed(3)}`)
    },
    remove: () => svg.remove(),
  }
}

/** The element as a laser hologram: its light is a wave that loses and finds its phase */
export function useGlitchOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<GlitchOptions> = {},
) {
  const active = ref(false)
  let raf = 0
  let motion: Animation | undefined
  let image: ReturnType<typeof createImage> | undefined

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
    motion?.cancel()
    motion = undefined
    image?.remove()
    image = undefined
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
    active.value = false
  }

  /** Plays a preset; `origin` is in client coordinates. Playing again starts over. */
  function trigger(origin?: GlitchOrigin, burst: GlitchBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    const ctx = cv?.getContext('2d')
    if (!cv || !el || !ctx) return
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    if (!power) return
    stop()

    const host = cv.parentElement ?? el
    const room = cv.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    const { width: w, height: h } = rect
    if (!w || !h || !room.width) return
    const preset = burst.preset ?? opts.preset ?? 'glitch'
    const ink = palette(host, burst.color ?? opts.color ?? '#22d3ee')
    painter ??= createPainter()
    const paint = painter
    const calm = !paint || matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = calm ? 420 : MS[preset]
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const pw = cv.width = Math.round(room.width * dpr)
    const ph = cv.height = Math.round(room.height * dpr)
    const ox = rect.left - room.left
    const oy = rect.top - room.top
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
    const press = origin
      ? [ox + clamp((origin.x - rect.left) / w) * w, oy + clamp((origin.y - rect.top) / h) * h]
      : [ox + w / 2, oy + h / 2]
    const wave = {} as Wave

    if (!calm && preset !== 'scan') {
      image = createImage(host, w, h, ink.bg)
      const filter = image.css
      const frames = Array.from({ length: 41 }, (_, i): Keyframe => ({ opacity: waveAt(preset, i / 40, wave).opacity, filter }))
      motion = el.animate(frames, { duration, fill: 'both' })
      motion.pause()
    }

    const values: Values = {
      uCanvas: [pw / dpr, ph / dpr], uAt: [ox, oy], uBox: [w, h], uPress: press,
      uDpr: dpr, uRadius: radius, uSeed: Math.random() * 10, uLight: ink.light ? 1 : 0, uPower: Math.sqrt(power),
      uCold: ink.cold, uWarm: ink.warm, uCore: ink.core,
    }
    const turn = Math.random() * 0.8 - 0.4

    function drawCalm(ctx: CanvasRenderingContext2D, t: number) {
      const a = Math.sin(Math.PI * t)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, room.width, room.height)
      ctx.beginPath()
      ctx.roundRect(ox, oy, w, h, radius)
      ctx.strokeStyle = `rgb(${ink.cold.map(v => v * 255).join(' ')})`
      for (let width = 1.4; width < 18; width *= 1.35) {
        ctx.lineWidth = width
        ctx.globalAlpha = a * 0.6 / width ** 1.4
        ctx.stroke()
      }
    }

    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.max(0, now - start) / duration
      if (t >= 1 || !el.isConnected || cv !== canvas.value) return stop()
      raf = requestAnimationFrame(tick)
      if (calm) return drawCalm(ctx, t)
      const s = waveAt(preset, t, wave)
      const seconds = t * duration / 1000
      if (motion) motion.currentTime = t * duration
      image?.set(s, power, turn + seconds * 3)
      values.uTime = seconds
      values.uSpeckle = s.speckle
      values.uEdge = s.edge
      values.uDepth = s.depth
      values.uRings = s.rings
      values.uSweep = s.sweep
      values.uFoil = s.foil
      values.uRim = s.rim
      const picture = paint.draw(pw, ph, values)
      ctx.clearRect(0, 0, pw, ph)
      ctx.drawImage(picture, 0, picture.height - ph, pw, ph, 0, 0, pw, ph)
    }
    active.value = true
    tick(start)
  }

  /** Compiles the shader ahead of the first trigger, which would otherwise wait for it */
  function prepare() {
    if (painter !== undefined) return
    painter = createPainter()
    painter?.draw(1, 1, {})
  }

  onBeforeUnmount(stop)
  return { active, trigger, stop, prepare }
}
