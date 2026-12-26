import type { Geometry, Ink } from './overlay'

/** Most discharges that can overlap on one outline */
export const MAX_WAVES = 5

/** Uniform values of one outline, ready to upload */
export interface PlasmaField {
  g: Geometry
  ink: Ink
  dx: number
  time: number
  seed: number
  count: number
  /** Per wave: origin as arc length from the top centre, unused, front distance (negative: everywhere), energy */
  waves: Float32Array
  /** Per wave: filament swing in px, streamer length in px, width of the falloff in px, heat 0–1 */
  forms: Float32Array
  /** Progress round the outline, 0 for none */
  line: number
}

const VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uCanvas;
uniform float uScale;
uniform vec4 uBox;
uniform float uRadius;
uniform float uTime;
uniform float uSeed;
uniform int uCount;
uniform vec4 uWave[${MAX_WAVES}];
uniform vec4 uForm[${MAX_WAVES}];
uniform float uLine;
uniform vec3 uCore;
uniform vec3 uHot;
uniform vec3 uColor;
uniform vec3 uDeep;
uniform bool uDark;
out vec4 result;

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z) * 2.0 - 1.0;
}

float wander(vec3 p) {
  return noise(p) * 0.62 + noise(p * vec3(2.3, 2.3, 1.7) + 17.0) * 0.27 + noise(p * vec3(5.1, 5.1, 2.6) + 41.0) * 0.13;
}

// Distance in px to the zero line of f
float lineDistance(float f) {
  float slope = length(vec2(dFdx(f), dFdy(f))) * uScale;
  return abs(f) / max(slope, 0.02);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uCanvas.y * uScale - gl_FragCoord.y) / uScale;
  vec2 size = uBox.zw * 0.5;
  vec2 centre = uBox.xy + size;
  vec2 p = px - centre;
  vec2 side = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
  vec2 q = abs(p) - size + uRadius;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;

  // Nearest point on the outline and the normal there
  vec2 normal = q.x > 0.0 && q.y > 0.0 ? normalize(q) : q.x > q.y ? vec2(1, 0) : vec2(0, 1);
  vec2 foot = q.x > 0.0 && q.y > 0.0 ? size - uRadius + normal * uRadius : q.x > q.y ? vec2(size.x, abs(p.y)) : vec2(abs(p.x), size.y);
  vec2 edge = foot * side;
  normal *= side;

  // Way round from the top centre, the same on both sides
  float arc = 1.5708 * uRadius;
  float across = size.x - uRadius;
  float down = 2.0 * (size.y - uRadius);
  float total = 2.0 * across + down + 2.0 * arc;
  float s = q.x > 0.0 && q.y > 0.0
    ? (p.y < 0.0 ? across + atan(q.x, q.y) * uRadius : across + arc + down + atan(q.y, q.x) * uRadius)
    : q.x > q.y ? across + arc + p.y + size.y - uRadius
    : p.y < 0.0 ? abs(p.x) : total - abs(p.x);

  float energy = 0.0;
  float swing = 0.0;
  float reach = 0.0;
  float heat = 0.0;
  for (int i = 0; i < uCount; i++) {
    float away = abs(s * side.x - uWave[i].x);
    away = min(away, 2.0 * total - away);
    float e = uWave[i].w;
    if (uWave[i].z >= 0.0) {
      e *= exp(-away * away / (uForm[i].z * uForm[i].z)) * (1.0 - smoothstep(uWave[i].z - 14.0, uWave[i].z + 14.0, away));
    }
    energy += e;
    swing = max(swing, uForm[i].x * smoothstep(0.0, 0.5, e));
    reach = max(reach, uForm[i].y * smoothstep(0.0, 0.6, e));
    heat = max(heat, uForm[i].w * smoothstep(0.0, 0.4, e));
  }

  // Sampling a little outside the outline spreads the pattern round the corners
  vec2 at = edge + normal * 12.0;
  float core = 0.0;
  float body = 0.0;
  float haze = 0.0;

  if (energy > 0.003) {
    // Filaments that braid along the outline, each lit in stretches that come and go
    for (int k = 0; k < 4; k++) {
      float n = float(k);
      vec3 spot = vec3(at * (0.03 + 0.012 * n) + uSeed + n * 19.7, uTime * (1.5 + 0.45 * n));
      float lift = swing * (wander(spot) * (1.5 - 0.15 * n) + 0.32);
      float away = lineDistance(d - lift);
      float lit = smoothstep(-0.35, 0.5, noise(vec3(at * 0.022 - uSeed + n * 7.3, uTime * 2.7 + n * 5.0)) + 0.35 * heat);
      float power = energy * mix(0.25, 1.0, lit) * (1.0 - 0.13 * n);
      core += power * exp(-away * away * 1.7);
      body += power * 0.9 / (1.0 + away * away * 0.55);
      haze += power * 0.5 / (1.0 + away * 0.42);
    }
    // Streamers feel their way out from the outline
    float out01 = max(d, 0.0) / max(reach, 0.001);
    if (reach > 1.0 && out01 < 1.7) {
      for (int k = 0; k < 2; k++) {
        float n = float(k);
        vec2 sway = vec2(-normal.y, normal.x) * noise(vec3(at * 0.03, d * 0.06 - uTime * 3.2 + n * 9.0)) * d * 0.42;
        vec3 spot = vec3((at + sway) * (0.062 + 0.03 * n) + uSeed * 1.7 + n * 31.0, d * 0.012 - uTime * (1.1 + 0.5 * n));
        float f = noise(spot) + 0.22 * noise(vec3((at + sway) * 0.2, d * 0.05 - uTime * 3.0));
        float away = lineDistance(f);
        float len = max(0.14, 0.62 + 0.75 * noise(vec3(at * 0.05 + n * 3.0, uTime * 2.2 + uSeed)));
        float fade = (1.0 - smoothstep(len * 0.15, len, out01)) * smoothstep(-5.0, 1.0, d);
        float power = energy * fade * (1.25 - 0.4 * n);
        float thin = mix(1.9, 5.5, clamp(out01, 0.0, 1.0));
        core += power * 0.85 * (1.0 - 0.75 * clamp(out01, 0.0, 1.0)) * exp(-away * away * thin);
        body += power * 0.8 / (1.0 + away * away * 1.1);
        haze += power * 0.2 / (1.0 + away * 0.6);
      }
    }
    haze *= exp(-max(abs(d) - swing, 0.0) / 16.0);
    // Ionised air close to the outline
    haze += energy * 0.5 * exp(-abs(d) / (4.0 + 0.24 * reach + swing * 0.4));
    // Keep the light off the contents
    float inside = smoothstep(-12.0 - 0.5 * swing, 0.0, d);
    haze *= mix(0.12, 1.0, inside);
    // The sides meet in a seam towards the corners
    if (q.x < 0.0 && q.y < 0.0) inside *= smoothstep(0.5, 4.0, abs(q.x - q.y));
    core *= inside;
    body *= inside;
  }

  if (uLine > 0.0) {
    float tip = uLine * total;
    float on = uLine >= 1.0 ? 1.0 : 1.0 - smoothstep(tip - 1.0, tip + 1.0, s);
    float hum = 0.9 * noise(vec3(at * 0.07 + uSeed, uTime * 2.4));
    float a = abs(d - hum);
    float b = abs(d + hum * 1.6);
    core += on * (exp(-a * a * 1.8) + 0.45 * exp(-b * b * 2.5));
    body += on * 0.8 / (1.0 + a * a * 0.6);
    haze += on * 0.45 / (1.0 + a * 0.6);
    if (uLine < 1.0) {
      float r = length(vec2(s - tip, d));
      core += 1.4 * exp(-r * r * 0.16);
      body += 1.1 / (1.0 + r * r * 0.12);
      haze += 0.6 * exp(-r * 0.16);
      heat = max(heat, 0.6);
    }
    heat = max(heat, 0.45);
  }

  // Light dies out before the edge of the canvas
  vec2 border = min(px, uCanvas - px);
  float edgeFade = smoothstep(0.0, 14.0, min(border.x, border.y));

  if (uDark) {
    vec3 light = uDeep * haze * 0.42 + mix(uDeep, uColor, 0.45 + 0.55 * heat) * body * 0.85
      + uHot * body * body * 0.28 * heat + mix(uHot, uCore, clamp(heat * 1.3, 0.0, 1.0)) * core * (0.6 + 1.3 * heat);
    light = (1.0 - exp(-light * 1.25)) * edgeFade;
    // Break up banding in the soft parts
    light += (hash(vec3(gl_FragCoord.xy, uTime)) - 0.5) / 255.0 * step(0.004, light.b + light.r + light.g);
    light = max(light, 0.0);
    result = vec4(light, max(light.r, max(light.g, light.b)));
  }
  else {
    float ink = clamp(1.0 - exp(-core * 2.2), 0.0, 1.0);
    float alpha = (1.0 - exp(-(haze * 0.2 + body * 0.5 + core * 1.8))) * edgeFade;
    vec3 tone = mix(mix(uDeep, uColor, 0.5 + 0.5 * heat), mix(uColor, uCore, 0.35 + 0.5 * heat), ink);
    result = vec4(tone * alpha, alpha);
  }
}`

type Uniforms = Record<string, WebGLUniformLocation | null>

interface Renderer {
  gl: WebGL2RenderingContext
  program: WebGLProgram
  at: Uniforms | undefined
}

// One context for every instance on the page: browsers only allow a handful
let shared: Renderer | null | undefined
let users = 0

function create(): Renderer | null {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  canvas.addEventListener('webglcontextlost', () => shared = undefined, { once: true })
  return { gl, program, at: undefined }
}

/** Asking for the result waits for the compiler, so this is left until the first drawing */
function ready(renderer: Renderer) {
  if (renderer.at) return renderer.at
  const { gl, program } = renderer
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    shared = null
    return undefined
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const a = gl.getAttribLocation(program, 'a')
  gl.enableVertexAttribArray(a)
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
  const at: Uniforms = {}
  for (const name of ['uCanvas', 'uScale', 'uBox', 'uRadius', 'uTime', 'uSeed', 'uCount', 'uWave', 'uForm', 'uLine', 'uCore', 'uHot', 'uColor', 'uDeep', 'uDark']) {
    at[name] = gl.getUniformLocation(program, name)
  }
  renderer.at = at
  return at
}

/** Starts compiling in the background, so the first discharge does not stutter */
export function warmPlasma() {
  if (shared === undefined) shared = create()
}

/** Call before drawing and once after: the drawing buffer shrinks away when nobody needs it */
export function acquirePlasma() {
  users++
}

export function releasePlasma() {
  users = Math.max(0, users - 1)
  if (!users && shared) shared.gl.canvas.width = shared.gl.canvas.height = 1
}

/** Renders one outline's plasma and adds it to `ctx`; false without WebGL 2 */
export function drawPlasma(ctx: CanvasRenderingContext2D, field: PlasmaField) {
  if (shared === undefined) shared = create()
  if (!shared) return false
  const { gl } = shared
  const at = ready(shared)
  if (!at) return false
  const { g, ink } = field
  // Soft light does not need more than two pixels per point
  const scale = Math.min(2, ctx.canvas.width / g.cw)
  const w = Math.max(1, Math.round(g.cw * scale))
  const h = Math.max(1, Math.round(g.ch * scale))
  const canvas = gl.canvas as HTMLCanvasElement
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w)
    canvas.height = Math.max(canvas.height, h)
  }
  gl.viewport(0, 0, w, h)
  gl.enable(gl.SCISSOR_TEST)
  gl.scissor(0, 0, w, h)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform2f(at.uCanvas!, w / scale, h / scale)
  gl.uniform1f(at.uScale!, scale)
  gl.uniform4f(at.uBox!, g.ox + field.dx, g.oy, g.w, g.h)
  gl.uniform1f(at.uRadius!, Math.max(0.01, g.radius))
  gl.uniform1f(at.uTime!, field.time)
  gl.uniform1f(at.uSeed!, field.seed)
  gl.uniform1i(at.uCount!, field.count)
  gl.uniform4fv(at.uWave!, field.waves)
  gl.uniform4fv(at.uForm!, field.forms)
  gl.uniform1f(at.uLine!, field.line)
  for (const [name, c] of [['uCore', ink.rgb.core], ['uHot', ink.rgb.hot], ['uColor', ink.rgb.color], ['uDeep', ink.rgb.deep]] as const) {
    gl.uniform3f(at[name]!, c.r / 255, c.g / 255, c.b / 255)
  }
  gl.uniform1i(at.uDark!, ink.dark ? 1 : 0)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  ctx.globalAlpha = 1
  ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, g.cw, g.ch)
  return true
}
