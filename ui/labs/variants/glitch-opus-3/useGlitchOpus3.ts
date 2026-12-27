import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export type GlitchPreset = 'glitch' | 'boot' | 'crash' | 'scan'
export interface GlitchOrigin { x: number, y: number }
export interface GlitchOptions { preset?: GlitchPreset, color?: string, intensity?: number }
export interface GlitchBurst extends GlitchOptions { target?: HTMLElement }

type Rgb = [number, number, number]

/** The image at one moment; everything at rest is the untouched element */
interface Image {
  opacity: number
  /** How many of the image's columns are there, 0–1 */
  columns: number
  /** Up and down shift of the columns, px */
  shift: number
  /** Drop of the whole image, px */
  sag: number
  /** Vertical smear, px */
  smear: number
}

/** A curtain of light on the outline: a row of columns, each on a spring and tied to its neighbours */
interface Curtain {
  count: number
  gap: number
  /** Length above the top edge in px, and its speed */
  up: Float32Array
  upSpeed: Float32Array
  /** Length below the bottom edge in px, and its speed */
  down: Float32Array
  downSpeed: Float32Array
  /** Fixed character of a column, 0–1 */
  grain: Float32Array
  /** What is drawn: the strength of the swing rather than its position, so it does not flicker */
  upLight: Float32Array
  downLight: Float32Array
  /** Both lengths as pixels for the shader */
  pixels: Uint8Array
}

const MS = { glitch: 560, boot: 720, crash: 820, scan: 980 }
const STEP = 1 / 240
/** Tallest light in px */
const REACH = 40
const MAGENTA: Rgb = [0.91, 0.475, 0.976]

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const ramp = (a: number, b: number, t: number) => {
  const k = clamp((t - a) / (b - a))
  return k * k * (3 - 2 * k)
}
/** Rises fast at `at` and falls off over `tail` */
const pulse = (t: number, at: number, tail: number) => t < at ? Math.exp(-(((t - at) / 0.025) ** 2)) : Math.exp(-(t - at) / tail)

function imageAt(preset: GlitchPreset, t: number, out: Image) {
  out.opacity = out.columns = 1
  out.shift = out.sag = out.smear = 0
  if (preset === 'glitch') {
    const slip = (pulse(t, 0.05, 0.13) + 0.45 * pulse(t, 0.36, 0.08)) * (1 - ramp(0.6, 0.85, t))
    out.shift = 26 * slip
    out.smear = 2.2 * slip
  }
  else if (preset === 'boot') {
    out.columns = ramp(0.04, 0.6, t)
    const loose = 1 - ramp(0, 0.7, t)
    out.shift = 34 * loose
    out.smear = 6 * loose ** 1.5
    out.sag = -8 * loose ** 2
  }
  else if (preset === 'crash') {
    // The columns run out at the bottom, then shoot back up past their place
    const lost = ramp(0.02, 0.34, t)
    const back = clamp((t - 0.42) / 0.42)
    const loose = lost * (1 - ramp(0, 0.75, back))
    out.columns = 1 - 0.86 * lost * (1 - ramp(0, 0.55, back))
    out.opacity = 1 - 0.3 * loose
    out.shift = 50 * loose
    out.smear = 10 * loose ** 1.4
    out.sag = 15 * lost * Math.exp(-7 * back) * Math.cos(11 * back) * (1 - ramp(0.6, 1, back))
  }
  return out
}

function createCurtain(w: number): Curtain {
  const count = Math.max(12, Math.min(128, Math.round(w / 2.4)))
  const row = () => new Float32Array(count)
  return {
    count,
    gap: w / count,
    up: row(),
    upSpeed: row(),
    down: row(),
    downSpeed: row(),
    grain: row().map(() => Math.random()),
    upLight: row(),
    downLight: row(),
    pixels: new Uint8Array(count * 4),
  }
}

/** One step of a row of columns: tension between neighbours, a spring towards `goal` and drag */
function swing(length: Float32Array, speed: Float32Array, goal: (i: number) => number, stiff: number, drag: number, grain: Float32Array) {
  const last = length.length - 1
  for (let i = 0; i <= last; i++) {
    const here = length[i]!
    const near = length[i ? i - 1 : 0]! + length[i < last ? i + 1 : last]! - 2 * here
    speed[i]! += (near * 5200 - (here - goal(i)) * stiff * (0.6 + 0.8 * grain[i]!)) * STEP
    speed[i]! *= 1 - drag * STEP
  }
  for (let i = 0; i <= last; i++) length[i]! += speed[i]! * STEP
}

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'
const FRAGMENT = `
precision highp float;
uniform vec2 uCanvas, uAt, uBox;
uniform float uDpr, uRadius, uTime, uSeed, uLight, uPower;
uniform float uShafts, uRun, uRim, uFade;
uniform vec3 uCold, uWarm, uCore;
uniform sampler2D uRow;

float hash(float n) { return fract(sin(n * 91.345 + uSeed) * 47453.5453); }
float noise(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f));
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  float n = i.x + i.y * 57.;
  return mix(mix(hash(n), hash(n + 1.), f.x), mix(hash(n + 57.), hash(n + 58.), f.x), f.y);
}
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
float bell(float x, float w) { return exp(-x * x / (w * w)); }

// One fold of the curtain. x runs along the edge, v away from it; returns cold, warm and core light
vec3 fold(float x, float v, float side, float n) {
  // The cloth sways, more towards its top
  float sway = sin(x * .055 + uTime * (3.2 + n) + n * 2.1) * (3. + 3. * n) + sin(x * .13 - uTime * 4.1 + n) * 1.6;
  float at = x + sway * 1.7 * (1. - exp(-max(v, 0.) / 24.));
  vec4 row = texture2D(uRow, vec2(at / uBox.x, .5));
  float tall = (side < 0. ? row.r : row.g) * 40.;
  float ray = .55 * noise(at * .33 + n * 31. + uTime * .9) + .45 * noise(at * .95 + n * 53. - uTime * 1.7);
  // Broad folds set the height, fine rays the brightness
  tall *= .3 + .5 * noise(at * .085 + n * 17. + uTime * .6) + .22 * ray;
  float foot = 1.4 * n * (.5 + .5 * sin(x * .09 + n * 2.));
  float u = v - foot;
  float lit = smoothstep(-1.5, .6, u) * exp(-2.1 * max(u, 0.) / max(tall, .5)) * smoothstep(.5, 5., tall);
  lit *= smoothstep(1.55, .7, u / max(tall, .5));
  float silk = .16 + 1.5 * ray * ray;
  float high = clamp(u / max(tall, 1.) * 1.5 + .35 * (n - .6), 0., 1.);
  float ends = smoothstep(-3., 1., x) * smoothstep(-3., 1., uBox.x - x);
  lit *= ends / (1. + .55 * n);
  return vec3((1. - .85 * high) * silk, (.12 + .95 * high) * silk, .32 * exp(-max(u, 0.) / 2.2) * ray) * lit;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uCanvas.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 q = px - uAt;
  vec2 p = q - uBox * .5;
  float d = box(p, uBox * .5, uRadius);
  float inside = smoothstep(.7, -.7, d);
  vec3 sum = vec3(0.);

  // Depth of the outline at this column, so the light stands on round corners too
  float c = max(0., uRadius - min(q.x, uBox.x - q.x));
  float dip = uRadius - sqrt(max(0., uRadius * uRadius - min(c, uRadius) * min(c, uRadius)));
  float above = dip - q.y;
  float below = q.y - (uBox.y - dip);
  if (above > -2.) for (int i = 0; i < 3; i++) sum += fold(q.x, above, -1., float(i));
  if (below > -2.) for (int i = 0; i < 3; i++) sum += fold(q.x, below, 1., float(i));

  // The edge glows where light stands on it, and spills a little both ways
  vec4 row = texture2D(uRow, vec2(clamp(q.x / uBox.x, .02, .98), .5));
  float energy = mix(row.g, row.r, smoothstep(uBox.y * .5 + 26., uBox.y * .5 - 26., q.y));
  energy = smoothstep(.02, .75, energy);
  float near = exp(-abs(d) / 5.);
  float wide = exp(-abs(d) / 15.);
  sum += energy * vec3(.8 * bell(d, 1.) + .26 * near + .07 * wide, .34 * bell(d, 1.4) + .1 * near + .06 * wide, .42 * bell(d, .75));

  // Shafts through the image: packets of light that run down (or up) their own column
  float busy = uShafts + .35 * max(row.r, row.g);
  if (busy > .01 && inside > 0.) {
    float lane = floor(q.x / 2.);
    float fine = .5 + .5 * cos((q.x / 2. - lane - .5) * 6.2832);
    float speed = 90. + 190. * hash(lane + 7.);
    float y = q.y * uRun - uTime * speed;
    float packet = fract(y / (34. + 50. * hash(lane + 3.)) + hash(lane));
    float light = pow(packet, 5.) * smoothstep(1., .96, packet) * step(.45, hash(lane + 11.));
    float veil = noise2(vec2(q.x * .16, y * .012)) * noise(q.x * .5);
    vec3 shaft = vec3(light * fine * .8 + veil * .35, light * fine * .35 + veil * .3 * noise(q.x * .05 + 9.), light * fine * .5 * packet);
    float tone = noise(q.x * .045 + 20.);
    shaft.xy = mix(shaft.xy, shaft.yx * 1.25, smoothstep(.45, .75, tone));
    sum += shaft * busy * inside;
  }

  // A trace of the outline that stays while the image is away
  sum += uRim * vec3(.42 * bell(d, .8) + .08 * near, .22 * bell(d, .8) + .06 * near, 0.);

  vec2 room = min(px, uCanvas - px);
  sum *= uPower * uFade * smoothstep(0., 10., min(room.x, room.y));
  float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  vec3 light = uCold * sum.x + uWarm * sum.y + uCore * sum.z;
  if (uLight < .5) {
    vec3 col = 1. - exp(-1.5 * (light + uCore * sum.z * .6));
    col = max(col + grain * step(.004, max(col.r, max(col.g, col.b))), 0.);
    gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
  }
  else {
    float all = sum.x + sum.y + sum.z;
    float a = max(1. - exp(-1.3 * all) + grain * step(.004, all), 0.);
    gl_FragColor = vec4(light / max(all, .0001) * a, a);
  }
}`

type Values = Record<string, number | number[]>
interface Painter {
  /** Draws one frame of w × h device pixels, with a row of RGBA pixels as texture; the result sits in the canvas's bottom-left corner */
  draw: (w: number, h: number, values: Values, row: Uint8Array) => HTMLCanvasElement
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
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  for (const [name, value] of [
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
  ] as const) gl.texParameteri(gl.TEXTURE_2D, name, value)
  cv.addEventListener('webglcontextlost', () => { painter = undefined }, { once: true })
  const places = new Map<string, WebGLUniformLocation | null>()
  return {
    draw(w, h, values, row) {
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
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, row.length / 4, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, row)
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
 * Filter on the live element: columns slide up and down and smear, in two colour layers (red + blue,
 * green + blue) that meet again exactly at rest, and drop out one by one. The table undoes the
 * doubled alpha of two layers, so soft shadows keep their weight.
 */
function createColumns(host: HTMLElement, w: number, h: number, bg: Rgb) {
  const id = `glitch-opus-3-${++ids}`
  const pad = 40
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'
  const fill = `rgb(${bg.map(v => Math.round(v * 255)).join(',')})`
  const seed = Math.floor(Math.random() * 99)
  // Translucent surfaces get the page behind them, or the two layers would not add up to the original
  svg.innerHTML = `<filter id="${id}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="-12" y="${-pad}" width="${w + 24}" height="${h + pad * 2}">
    <feComponentTransfer in="SourceAlpha"><feFuncA type="linear" slope="4" intercept="-0.7"/></feComponentTransfer>
    <feComposite result="shape"/>
    <feFlood flood-color="${fill}"/>
    <feComposite operator="in" in2="shape" result="back"/>
    <feMerge result="solid"><feMergeNode in="back"/><feMergeNode in="SourceGraphic"/></feMerge>
    <feTurbulence type="fractalNoise" baseFrequency="0.11 0" numOctaves="2" seed="${seed}"/>
    <feColorMatrix values="2 0 0 0 -0.5  0 2 0 0 -0.5  0 0 0 0 0.5  0 0 0 0 1" result="field"/>
    <feColorMatrix in="solid" values="1 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
    <feOffset/>
    <feDisplacementMap in2="field" xChannelSelector="B" yChannelSelector="R"/>
    <feGaussianBlur stdDeviation="0" result="warm"/>
    <feColorMatrix in="solid" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
    <feOffset/>
    <feDisplacementMap in2="field" xChannelSelector="B" yChannelSelector="G"/>
    <feGaussianBlur stdDeviation="0" result="cold"/>
    <feBlend mode="lighten" in="warm" in2="cold"/>
    <feComponentTransfer result="image"><feFuncA type="table" tableValues="0 .065 .134 .209 .293 .388 .5 .646 1"/></feComponentTransfer>
    <feTurbulence type="fractalNoise" baseFrequency="0.17 0" numOctaves="1" seed="${seed + 1}"/>
    <feColorMatrix result="there"/>
    <feComposite operator="in" in="image" in2="there"/>
  </filter>`
  host.append(svg)
  const offsets = svg.querySelectorAll('feOffset')
  const shifts = svg.querySelectorAll('feDisplacementMap')
  const smears = svg.querySelectorAll('feGaussianBlur')
  const there = svg.querySelectorAll('feColorMatrix')[3]!
  const size = Math.min(1, 0.4 + h / 90)
  return {
    css: `url(#${id})`,
    set(s: Image, power: number) {
      for (let i = 0; i < 2; i++) {
        offsets[i]!.dy.baseVal = s.sag * power * (i ? 1.15 : 0.85)
        shifts[i]!.scale.baseVal = s.shift * power * size * (i ? 1 : 0.8)
        smears[i]!.setStdDeviation(0, s.smear * size)
      }
      there.setAttribute('values', `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  6 0 0 0 ${(s.columns * 6.4 - 5).toFixed(3)}`)
    },
    remove: () => svg.remove(),
  }
}

/** The element with a curtain of light on its outline, that is plucked, runs out and falls back into place */
export function useGlitchOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<GlitchOptions> = {},
) {
  const active = ref(false)
  let raf = 0
  let motion: Animation | undefined
  let columns: ReturnType<typeof createColumns> | undefined

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
    motion?.cancel()
    motion = undefined
    columns?.remove()
    columns = undefined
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
    const px = origin ? clamp((origin.x - rect.left) / w) * w : w / 2
    const image = {} as Image

    if (!calm && preset !== 'scan') {
      columns = createColumns(host, w, h, ink.bg)
      const filter = columns.css
      const frames = Array.from({ length: 41 }, (_, i): Keyframe => ({ opacity: imageAt(preset, i / 40, image).opacity, filter }))
      motion = el.animate(frames, { duration, fill: 'both' })
      motion.pause()
    }

    const curtain = createCurtain(w)
    const { count, gap, grain, up, down, upLight, downLight, pixels } = curtain
    const force = Math.sqrt(power)
    const held = preset === 'scan' || preset === 'boot'
    // Swing speed to length, for the natural frequency of the loose springs
    const swingUp = held ? 0 : 1 / 25
    const swingDown = held || preset === 'crash' ? 0 : 1 / 25
    const values: Values = {
      uCanvas: [pw / dpr, ph / dpr], uAt: [ox, oy], uBox: [w, h],
      uDpr: dpr, uRadius: radius, uSeed: Math.random() * 10, uLight: ink.light ? 1 : 0, uPower: force,
      uCold: ink.cold, uWarm: ink.warm, uCore: ink.core,
    }
    let t = 0
    let clock = 0
    let kicked = 0

    /** Plucks both rows around x, in px/s */
    function pluck(x: number, width: number, upward: number, downward: number) {
      for (let i = 0; i < count; i++) {
        const near = Math.exp(-((((i + 0.5) * gap - x) / width) ** 2)) * (0.35 + 1.3 * grain[i]!)
        curtain.upSpeed[i]! += upward * near * force
        curtain.downSpeed[i]! += downward * near * force
      }
    }

    const sweep = () => mix(-0.12, 1.15, 0.6 * clamp(t / 0.86) + 0.4 * ramp(0, 0.86, t))
    const gust = (i: number) => {
      const d = (i + 0.5) / count - sweep()
      // Steep in front, a long tail behind
      return Math.exp(-((d / (d > 0 ? 0.07 : 0.24)) ** 2))
    }
    const goalUp = (i: number) => {
      if (preset === 'scan') return 30 * gust(i) * (0.25 + 1.1 * grain[i]!) * force
      if (preset === 'boot') return 34 * (1 - ramp(0.25 * grain[i]!, 0.3 + 0.3 * grain[i]!, t)) * (0.35 + 0.9 * grain[i]!)
      return 0
    }
    const goalDown = (i: number) => {
      if (preset === 'scan') return 20 * gust(i) * (0.15 + 1.1 * (1 - grain[i]!)) * force
      if (preset === 'crash') return 40 * ramp(0.02, 0.24, t) * (1 - ramp(0.4, 0.5, t)) * (0.2 + 1.1 * grain[i]!) * force
      return 0
    }

    function simulate(dt: number) {
      if (preset === 'glitch' && kicked === 0) {
        pluck(px, 10 + w * 0.16, 1500, 1200)
        kicked = 1
      }
      else if (preset === 'glitch' && kicked === 1 && t > 0.34) {
        pluck(w - px, 8 + w * 0.12, 700, 900)
        kicked = 2
      }
      else if (preset === 'crash' && kicked === 0 && t > 0.44) {
        pluck(w / 2, w, 1500, 0)
        kicked = 1
      }
      for (clock += Math.min(dt, 0.05); clock >= STEP; clock -= STEP) {
        swing(up, curtain.upSpeed, goalUp, held ? 2600 : 620, held ? 70 : 11, grain)
        swing(down, curtain.downSpeed, goalDown, held || preset === 'crash' ? 1800 : 620, held ? 70 : preset === 'crash' ? 24 : 11, grain)
      }
    }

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
    let last = start
    const tick = (now: number) => {
      t = Math.max(0, now - start) / duration
      if (t >= 1 || !el.isConnected || cv !== canvas.value) return stop()
      raf = requestAnimationFrame(tick)
      if (calm) return drawCalm(ctx, t)
      if (motion) motion.currentTime = t * duration
      columns?.set(imageAt(preset, t, image), power)
      const dt = Math.max(0, now - last) / 1000
      last = now
      simulate(dt)
      const follow = 1 - Math.exp(-dt / 0.022)
      for (let i = 0; i < count; i++) {
        upLight[i]! += (Math.hypot(up[i]!, curtain.upSpeed[i]! * swingUp) - upLight[i]!) * follow
        downLight[i]! += (Math.hypot(down[i]!, curtain.downSpeed[i]! * swingDown) - downLight[i]!) * follow
        pixels[i * 4] = 255 * clamp(upLight[i]! / REACH)
        pixels[i * 4 + 1] = 255 * clamp(downLight[i]! / REACH)
      }
      const away = preset === 'scan' ? 0 : 1 - image.columns
      values.uTime = t * duration / 1000
      values.uShafts = preset === 'boot' ? 0.2 * (1 - ramp(0.3, 0.7, t)) + 0.7 * away : 0.8 * away
      values.uRun = preset === 'crash' && t > 0.42 ? -1 : 1
      values.uRim = away
      values.uFade = (1 - ramp(0.84, 1, t)) * ramp(0, 0.04, t)
      const picture = paint.draw(pw, ph, values, pixels)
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
    painter?.draw(1, 1, {}, new Uint8Array(4))
  }

  onBeforeUnmount(stop)
  return { active, trigger, stop, prepare }
}
