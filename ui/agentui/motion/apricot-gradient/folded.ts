// Shared WebGL renderer of Apricot, Iris and Lagoon Gradient. Every motion runs on a closed orbit, so one loop
// ends where it began; a small regulator reads frames back and evens out the amount and left/right split of colour.

export type FoldedColors = [paper: string, light: string, mid: string, deep: string, accent: string]

export interface FoldedOptions {
  colors: () => FoldedColors
  speed: () => number
  fade: () => number
  intensity: () => number
  /** Picks another part of the noise, so each theme has its own shapes */
  seed: () => number
}

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`

const FRAG = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_t;
uniform vec3 u_paper;
uniform vec3 u_light;
uniform vec3 u_mid;
uniform vec3 u_deep;
uniform vec3 u_accent;
uniform float u_fade;
uniform float u_int;
uniform float u_gain;
uniform float u_tilt;
uniform vec2 u_seed;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec2 grad(vec2 i) {
  float a = hash(i) * 6.2831853;
  return vec2(cos(a), sin(a));
}
// Gradient noise: smoother than value noise, so the folds stay round
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(grad(i), f);
  float b = dot(grad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(grad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(grad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.75 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = v_uv;
  float c = cos(u_t);
  float s = sin(u_t);
  vec2 p = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0) * 0.3;

  // Turn around a centre that drifts on a figure-eight
  vec2 centre = vec2(0.16 * c, 0.1 * sin(2.0 * u_t));
  float ang = 0.35 * s;
  p = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * (p - centre);

  p += u_seed;
  vec2 o = 0.4 * vec2(c, s);
  // Warped twice: noise offsets the lookup of noise that offsets the final lookup
  vec2 q = vec2(fbm(p + o), fbm(p + vec2(5.2, 1.3) - o)) - 0.5;
  vec2 r = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) + 0.3 * o.yx), fbm(p + 3.0 * q + vec2(8.3, 2.8) - 0.3 * o)) - 0.5;
  // Spread the result (about 0.31–0.55) over 0–1
  float f = (fbm(p + 3.5 * r) - 0.31) / 0.24 + u_tilt * (uv.x - 0.5);

  // Colour gathers towards the bottom and fades into the paper towards the top
  float w = 1.0 - u_fade * smoothstep(0.3, 1.0, uv.y);
  float amt = smoothstep(0.12 - u_gain, 0.85 - u_gain, f) * w;

  // Folded bands: the tone keeps turning over inside the colour, so the field never reads as flat blobs
  float band = 0.5 + 0.5 * cos(6.2831853 * (2.2 * f + 0.8 * r.x));
  vec3 col = mix(u_light, u_mid, smoothstep(0.0, 0.85, amt));
  col = mix(col, u_deep, (0.2 + 0.7 * smoothstep(0.6, 1.0, band)) * smoothstep(0.15, 0.7, amt));
  float k = clamp(pow(amt, 0.8) * (0.25 + 0.68 * u_int), 0.0, 1.0);
  vec3 outc = mix(u_paper, col, k);

  // The accent lives in its own pockets of the warp field, mostly towards the sides
  float side = mix(0.3, 1.0, smoothstep(0.15, 0.45, abs(uv.x - 0.5)));
  float acc = smoothstep(0.05, 0.11, r.x) * smoothstep(-0.02, 0.05, q.y) * w * side;
  outc = mix(outc, u_accent, acc * (0.35 + 0.5 * u_int));
  gl_FragColor = vec4(outc, 1.0);
}`

/** "#rrggbb", "rgb(…)" or any colour the browser understands → linear 0–1 RGB */
function rgb(color: string, probe: CanvasRenderingContext2D): [number, number, number] {
  probe.fillStyle = '#000'
  probe.fillStyle = color.trim() || '#000'
  probe.clearRect(0, 0, 1, 1)
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader')
  return sh
}

/** Buffer pixels per CSS pixel: the canvas is blurred anyway */
const SCALE = 0.35
/** Read the frame back every n frames for the regulator */
const MEASURE_EVERY = 6

export interface FoldedRenderer {
  /** Draw continuously (true) or hold still (false) */
  play: (on: boolean) => void
  /** Re-read the colours, e.g. after a theme change */
  refresh: () => void
  resize: () => void
  destroy: () => void
}

/** Returns undefined without WebGL; the caller keeps its CSS fallback then */
export function createFolded(canvas: HTMLCanvasElement, opts: FoldedOptions, onLost: () => void): FoldedRenderer | undefined {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'low-power' })
  if (!gl) return undefined
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!probe) return undefined

  let prog: WebGLProgram
  try {
    prog = gl.createProgram()!
    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link')
  }
  catch {
    return undefined
  }
  gl.useProgram(prog)

  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'a_pos')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  const u = (name: string) => gl.getUniformLocation(prog, name)
  const U = {
    res: u('u_res'), seed: u('u_seed'), t: u('u_t'), fade: u('u_fade'), int: u('u_int'), gain: u('u_gain'), tilt: u('u_tilt'),
    colors: ['u_paper', 'u_light', 'u_mid', 'u_deep', 'u_accent'].map(u),
  }

  let seed = opts.seed()
  let colors: [number, number, number][] = []
  let raf = 0
  let playing = false
  let phase = 0
  let last = 0
  let frames = 0
  // Regulator state: a threshold shift for the amount of colour, a horizontal tilt for its balance
  let gain = 0
  let tilt = 0
  let target = -1
  let pixels = new Uint8Array(0)

  function refresh() {
    colors = opts.colors().map(c => rgb(c, probe!))
    if (!playing) draw()
  }

  function resize() {
    const w = Math.max(1, Math.round(canvas.clientWidth * SCALE))
    const h = Math.max(1, Math.round(canvas.clientHeight * SCALE))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      pixels = new Uint8Array(w * h * 4)
    }
    gl!.viewport(0, 0, w, h)
    if (!playing) draw()
  }

  function measure() {
    const g = gl!
    const w = canvas.width
    const h = canvas.height
    g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, pixels)
    const [pr, pg, pb] = colors[0]!
    const [mr, mg, mb] = colors[2]!
    const span = Math.hypot(mr - pr, mg - pg, mb - pb) || 1
    let left = 0
    let right = 0
    const half = w >> 1
    // Every 3rd pixel in both directions is plenty for a blurred field
    for (let y = 0; y < h; y += 3) {
      for (let x = 0; x < w; x += 3) {
        const i = (y * w + x) * 4
        const d = Math.hypot(pixels[i]! / 255 - pr, pixels[i + 1]! / 255 - pg, pixels[i + 2]! / 255 - pb) / span
        if (x < half) left += d
        else right += d
      }
    }
    const total = left + right
    const n = Math.ceil(h / 3) * Math.ceil(w / 3)
    const cover = total / n
    // The target follows the loop's own average, slowly
    target = target < 0 ? cover : target + (cover - target) * 0.02
    gain = Math.max(-0.45, Math.min(0.45, gain + (target - cover) * 0.6))
    const skew = total > 0 ? (left - right) / total : 0
    tilt = Math.max(-0.4, Math.min(0.4, tilt + skew * 0.12))
  }

  function draw() {
    const g = gl!
    if (g.isContextLost() || colors.length < 5) return
    g.uniform2f(U.res, canvas.width, canvas.height)
    g.uniform1f(U.t, phase)
    g.uniform1f(U.fade, Math.min(1, Math.max(0, opts.fade())))
    g.uniform1f(U.int, Math.min(1, Math.max(0, opts.intensity())))
    g.uniform1f(U.gain, gain)
    g.uniform1f(U.tilt, tilt)
    // Another seed has its own amount of colour, so the regulator starts over
    if (opts.seed() !== seed) {
      seed = opts.seed()
      target = -1
    }
    g.uniform2f(U.seed, seed * 3.7, seed * -2.3)
    U.colors.forEach((l, i) => g.uniform3fv(l, colors[i]!))
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4)
    // Read back in the same task as the draw, so no preserved drawing buffer is needed
    if (playing && ++frames % MEASURE_EVERY === 0) measure()
  }

  function tick(now: number) {
    raf = requestAnimationFrame(tick)
    const speed = opts.speed()
    if (last && speed > 0) phase = (phase + ((now - last) / 1000) * ((Math.PI * 2) / speed)) % (Math.PI * 2)
    last = now
    draw()
  }

  function play(on: boolean) {
    if (on === playing) return
    playing = on
    cancelAnimationFrame(raf)
    raf = 0
    last = 0
    if (on) raf = requestAnimationFrame(tick)
    else draw()
  }

  const lost = (e: Event) => {
    e.preventDefault()
    play(false)
    onLost()
  }
  canvas.addEventListener('webglcontextlost', lost)

  refresh()
  resize()

  return {
    play,
    refresh,
    resize,
    destroy() {
      play(false)
      canvas.removeEventListener('webglcontextlost', lost)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
