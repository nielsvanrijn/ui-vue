import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export type GlitchPreset = 'glitch' | 'boot' | 'crash' | 'scan'
export interface GlitchOrigin { x: number, y: number }
export interface GlitchOptions { preset?: GlitchPreset, color?: string, intensity?: number }
export interface GlitchBurst extends GlitchOptions { target?: HTMLElement }

type Rgb = [number, number, number]

/** What the tube does at one moment; everything at rest is the untouched element */
interface Tube {
  /** Width and height of the picture on the tube, 1 = in place */
  sx: number
  sy: number
  /** Roll of the picture in px */
  roll: number
  opacity: number
  /** Sideways pull on the rows, px */
  bend: number
  /** Distance between the colour guns, px */
  split: number
  /** Afterglow of the raster over the picture */
  raster: number
  /** Beam position from the top (0–1) and its brightness */
  beam: number
  beamLight: number
  /** Light of the collapsed picture, a line or a dot */
  line: number
  /** Light thrown past the sides by rows that lost sync */
  spill: number
  rim: number
}

const MS = { glitch: 460, boot: 640, crash: 820, scan: 900 }
const MAGENTA: Rgb = [0.91, 0.475, 0.976]

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const ramp = (a: number, b: number, t: number) => {
  const k = clamp((t - a) / (b - a))
  return k * k * (3 - 2 * k)
}
/** Rises fast at `at` and falls off over `tail` */
const pulse = (t: number, at: number, tail: number) => t < at ? Math.exp(-(((t - at) / 0.025) ** 2)) : Math.exp(-(t - at) / tail)
/** Settles on 1 with one small overshoot */
const spring = (k: number) => 1 - Math.exp(-6 * k) * Math.cos(7.5 * k)

function tubeAt(preset: GlitchPreset, t: number, h: number, out: Tube) {
  out.sx = out.sy = out.opacity = 1
  out.roll = out.bend = out.split = out.raster = out.beamLight = out.line = out.spill = out.rim = 0
  out.beam = 0
  const end = 1 - ramp(0.82, 1, t)
  if (preset === 'glitch') {
    // The hold slips, catches, slips once more and locks
    const slip = (pulse(t, 0.05, 0.16) + 0.55 * pulse(t, 0.42, 0.1)) * end
    out.bend = 38 * slip
    out.split = 3.6 * slip
    out.roll = -2.5 * Math.sin(t * 16) * Math.exp(-t * 6) * end
    out.raster = 0.75 * slip + 0.25 * end * ramp(0, 0.1, t)
    out.spill = slip
    out.rim = 0.7 * slip + 0.35 * end * ramp(0, 0.1, t)
    out.beam = (t * 1.6) % 1
    out.beamLight = 0.55 * (1 - ramp(0.6, 0.9, t))
  }
  else if (preset === 'scan') {
    const on = ramp(0, 0.1, t) * end
    out.beam = mix(-0.08, 1.12, ramp(0, 0.85, t) * 0.55 + clamp(t / 0.85) * 0.45)
    out.beamLight = on
    out.raster = 0.12 * on
    out.rim = 0.3 * on
  }
  else {
    // Both light up a line and open it into the picture; a crash first folds the picture away
    const crash = preset === 'crash'
    const at = crash ? 0.46 : 0
    const k = (t - at) / (1 - at)
    if (k < 0) {
      const fold = clamp((t - 0.12) / 0.13)
      const pinch = clamp((t - 0.25) / 0.12)
      const slip = ramp(0, 0.05, t)
      out.sy = Math.max(2 / h, 1 - fold ** 2.2)
      out.sx = (1 + 0.05 * fold) * (1 - 0.97 * pinch ** 1.6)
      out.opacity = 1 - ramp(0.55, 1, fold)
      out.bend = 44 * slip * (1 - fold)
      out.split = 4.5 * slip
      out.raster = slip * (1 - pinch)
      out.spill = slip * (1 - fold)
      out.rim = slip * (1 - fold)
      out.line = fold ** 2 * (1 - ramp(0.37, 0.47, t))
      return out
    }
    const draw = ramp(0, 0.16, k)
    const open = clamp((k - 0.14) / 0.6)
    out.sx = mix(0.03, 1, draw)
    out.sy = Math.max(2 / h, k < 0.14 ? 0 : spring(open))
    out.opacity = ramp(0.02, 0.22, open)
    out.line = ramp(0, 0.05, k) * (1 - ramp(0.02, 0.24, open))
    const settle = (1 - ramp(0.1, 1, open)) * ramp(0, 0.05, open)
    out.bend = 16 * settle
    out.split = 3.6 * settle
    out.raster = 0.9 * (1 - ramp(0.45, 1, k)) * draw
    out.spill = 0.5 * settle
    out.rim = 0.9 * draw * (1 - ramp(0.4, 1, k))
  }
  return out
}

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'
const FRAGMENT = `
precision highp float;
uniform vec2 uCanvas, uAt, uBox, uScale;
uniform float uDpr, uRadius, uRoll, uTime, uSeed, uLight, uPower;
uniform float uBend, uRaster, uBeam, uBeamLight, uLine, uSpill, uRim;
uniform vec3 uCold, uWarm, uCore;

float hash(float n) { return fract(sin(n * 91.345 + uSeed) * 47453.5453); }
float noise(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f));
}
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
float bell(float x, float w) { return exp(-x * x / (w * w)); }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uCanvas.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 p = px - uAt - uBox * .5;
  p.y -= uRoll;
  vec2 b = uBox * .5 * uScale;
  float d = box(p, b, min(uRadius, min(b.x, b.y)));
  float inside = smoothstep(.7, -.7, d);
  float side = abs(p.x) - b.x;
  float row = floor(p.y / 2.);
  float cold = 0., warm = 0., core = 0.;

  // Raster: bright lines, each one lit through a cold and a warm stripe of phosphor
  float lines = pow(.5 + .5 * cos(p.y * 2.0944), 2.);
  float grille = fract(px.x / 4.);
  float stripeA = smoothstep(.0, .12, grille) * smoothstep(.5, .38, grille);
  float stripeB = smoothstep(.5, .62, grille) * smoothstep(1., .88, grille);
  float hum = .55 + .45 * sin(p.y / uBox.y * 5. - uTime * 16.);
  float glow = uRaster * lines * hum * inside;
  cold += glow * (.16 + .5 * stripeA);
  warm += glow * (.05 + .42 * stripeB);

  // The beam, with the phosphor behind it still fading
  float y = p.y + uBox.y * .5 - uBeam * uBox.y;
  float reach = max(15., uBox.y * .3);
  float trail = y < 0. ? exp(y / reach) : bell(y, 1.);
  float open = smoothstep(-3., 1., -abs(p.y) + uBox.y * .5 + 3.);
  cold += uBeamLight * trail * inside * (.09 + lines * (.12 + .55 * stripeA));
  warm += uBeamLight * trail * trail * inside * lines * .4 * stripeB;
  float across = exp(-max(side, 0.) / 9.);
  cold += uBeamLight * open * across * (.75 * bell(y, 2.2) + .26 * bell(y, 7.));
  core += uBeamLight * open * bell(y, .8) * exp(-max(side, 0.) / 5.);

  // Rows out of sync write past the edge, cold to the right and warm to the left
  float inRows = smoothstep(1., -1., abs(p.y) - b.y + min(uRadius, b.y) * .35);
  float tick = floor(uTime * 30.);
  float n = noise(p.y * .13 + uTime * 9.) * .6 + noise(p.y * .6 - uTime * 14. + 40.) * .4;
  float len = 1. + 30. * uSpill * pow(n, 2.6) * (.75 + .5 * hash(row + tick * 7.));
  float streak = uSpill * inRows * smoothstep(-6., 0., side) * exp(-max(side, 0.) / len) * (.35 + .65 * lines);
  float right = step(0., p.x);
  cold += streak * mix(.12, .95, right);
  warm += streak * mix(.95, .12, right);
  core += streak * .5 * exp(-max(side, 0.) / (len * .3)) * n;

  // Collapsed picture: all of the light in one line
  float ends = 1. / (1. + exp((abs(p.x) - b.x) / 3.));
  float far = 1. / (1. + exp((abs(p.x) - b.x) / 9.));
  float shut = 1. - smoothstep(0., .5, uScale.y);
  float tall = max(abs(p.y) - b.y, 0.);
  core += uLine * ends * bell(tall, .9) * (.35 + shut);
  cold += uLine * (far * (.8 * exp(-tall / 4.) + .3 * exp(-tall / 13.)));
  warm += uLine * far * .34 * exp(-tall / 9.);
  cold += uLine * shut * .5 * exp(-length(p * vec2(.35, 1.)) / 9.);

  // Glass: a lit edge that spills a little, the colours a hair apart
  float slip = uBend * .05;
  float wide = 1. - uLight * .7;
  float edge = .6 / (1. + uBend * .12);
  float da = box(p - vec2(slip, 0.), b, min(uRadius, min(b.x, b.y)));
  float db = box(p + vec2(slip, 0.), b, min(uRadius, min(b.x, b.y)));
  cold += uRim * (edge * bell(da, .9) + .2 * exp(-abs(da) / 5.) + .06 * wide * exp(-abs(da) / 14.));
  warm += uRim * (edge * bell(db, .9) + .14 * exp(-abs(db) / 5.));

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
 * Filter on the live element: every row is pulled sideways by a smooth noise curve, and two colour
 * guns (red + blue, green + blue) that meet again exactly when nothing is pulled. The table at the
 * end undoes the doubled alpha of two layers, so soft shadows keep their weight.
 */
function createHold(host: HTMLElement, w: number, h: number, bg: Rgb) {
  const id = `glitch-opus-1-${++ids}`
  const pad = 44
  const travel = 60
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'
  const fill = `rgb(${bg.map(v => Math.round(v * 255)).join(',')})`
  // Translucent surfaces get the page behind them, or the two guns would not add up to the original
  svg.innerHTML = `<filter id="${id}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="${-pad}" y="${-travel - 8}" width="${w + pad * 2}" height="${h + travel + 40}">
    <feComponentTransfer in="SourceAlpha"><feFuncA type="linear" slope="4" intercept="-0.7"/></feComponentTransfer>
    <feComposite result="shape"/>
    <feFlood flood-color="${fill}"/>
    <feComposite operator="in" in2="shape" result="back"/>
    <feMerge result="solid"><feMergeNode in="back"/><feMergeNode in="SourceGraphic"/></feMerge>
    <feTurbulence type="fractalNoise" baseFrequency="0 0.036" numOctaves="2" seed="${Math.floor(Math.random() * 99)}"/>
    <feColorMatrix values="1.8 0 0 0 -0.4  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 1"/>
    <feOffset result="curve"/>
    <feColorMatrix in="solid" values="1 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
    <feOffset/>
    <feDisplacementMap in2="curve" xChannelSelector="R" yChannelSelector="G"/>
    <feGaussianBlur stdDeviation="0" result="warm"/>
    <feColorMatrix in="solid" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
    <feOffset/>
    <feDisplacementMap in2="curve" xChannelSelector="R" yChannelSelector="G"/>
    <feGaussianBlur stdDeviation="0" result="cold"/>
    <feBlend mode="lighten" in="warm" in2="cold"/>
    <feComponentTransfer><feFuncA type="table" tableValues="0 .065 .134 .209 .293 .388 .5 .646 1"/></feComponentTransfer>
  </filter>`
  host.append(svg)
  const [curve, warm, cold] = svg.querySelectorAll('feOffset')
  const [bendWarm, bendCold] = svg.querySelectorAll('feDisplacementMap')
  const [smearWarm, smearCold] = svg.querySelectorAll('feGaussianBlur')
  // A small control bends less, so it keeps its shape
  const size = Math.min(1, 0.45 + w / 220)
  return {
    css: `url(#${id})`,
    set(bend: number, split: number, time: number) {
      curve!.dy.baseVal = (time * 90) % travel
      bendWarm!.scale.baseVal = bend * size * 1.08
      bendCold!.scale.baseVal = bend * size * 0.92
      warm!.dx.baseVal = -split
      cold!.dx.baseVal = split
      smearWarm!.setStdDeviation(split * 0.45, 0)
      smearCold!.setStdDeviation(split * 0.45, 0)
    },
    remove: () => svg.remove(),
  }
}

/** The element as the picture on a cathode-ray tube that loses its hold */
export function useGlitchOpus1(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<GlitchOptions> = {},
) {
  const active = ref(false)
  let raf = 0
  let motion: Animation | undefined
  let hold: ReturnType<typeof createHold> | undefined

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
    motion?.cancel()
    motion = undefined
    hold?.remove()
    hold = undefined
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
    const press = origin ? clamp((origin.y - rect.top) / h) : 0
    const tube = {} as Tube

    if (!calm && preset !== 'scan') {
      hold = createHold(host, w, h, ink.bg)
      const filter = hold.css
      const frames = Array.from({ length: 61 }, (_, i): Keyframe => {
        const s = tubeAt(preset, i / 60, h, tube)
        return i === 60
          ? { transform: 'none', opacity: 1, filter }
          : { transform: `translateY(${s.roll}px) scale(${s.sx}, ${s.sy})`, opacity: s.opacity, filter }
      })
      motion = el.animate(frames, { duration, fill: 'both' })
      motion.pause()
    }

    const values: Values = {
      uCanvas: [pw / dpr, ph / dpr], uAt: [ox, oy], uBox: [w, h], uScale: [1, 1],
      uDpr: dpr, uRadius: radius, uSeed: Math.random() * 10, uLight: ink.light ? 1 : 0, uPower: Math.sqrt(power),
      uCold: ink.cold, uWarm: ink.warm, uCore: ink.core,
    }
    const scale = values.uScale as number[]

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
      const s = tubeAt(preset, t, h, tube)
      const seconds = t * duration / 1000
      if (motion) motion.currentTime = t * duration
      hold?.set(s.bend * power, s.split * power, seconds)
      scale[0] = s.sx
      scale[1] = s.sy
      values.uRoll = s.roll
      values.uTime = seconds
      values.uBend = s.bend * power
      values.uRaster = s.raster
      values.uBeam = preset === 'glitch' ? (s.beam + press) % 1 : s.beam
      values.uBeamLight = s.beamLight
      values.uLine = s.line
      values.uSpill = s.spill
      values.uRim = s.rim
      const image = paint.draw(pw, ph, values)
      ctx.clearRect(0, 0, pw, ph)
      ctx.drawImage(image, 0, image.height - ph, pw, ph, 0, 0, pw, ph)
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
