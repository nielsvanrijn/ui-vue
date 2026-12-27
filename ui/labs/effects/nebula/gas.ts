export interface Rgb { r: number, g: number, b: number }

/** The light of the gas: a hot core, dusty gold, hydrogen rose, violet and oxygen teal */
export interface Palette {
  key: string
  dark: boolean
  white: Rgb
  gold: Rgb
  rose: Rgb
  violet: Rgb
  teal: Rgb
}

/** The element in canvas coordinates */
export interface Shape { x: number, y: number, w: number, h: number, r: number }

/** The part of the canvas no ancestor clips */
export interface Room { left: number, top: number, right: number, bottom: number }

export const GALAXY = 0
export const NOVA = 1
export const COLLAPSE = 2
/** Gas hanging round the outline: the continuous drift and the still glow for reduced motion */
export const DRIFT = 3

export interface Cloud {
  kind: number
  x: number
  y: number
  age: number
  dur: number
  power: number
  /** Turning direction, 1 or -1 */
  spin: number
  seed: number
  reach: number
  /** Tilt and flattening of a disc seen at an angle */
  tilt: number
  flat: number
}

export const MAX_CLOUDS = 6

/** How far a galaxy has wound its arms at radius `r` (0–1 of its reach); the stars use it too */
export const windAt = (r: number, age: number) => 1.7 * age / (0.28 + r)
/** Size of a galaxy as it spins up and blows apart, as a share of its reach */
export function galaxyScale(age: number, dur: number) {
  const grow = 0.3 + 0.7 * (1 - (1 - Math.min(1, age / 0.9)) ** 3)
  const t = Math.min(1, Math.max(0, (age - dur * 0.55) / (dur * 0.45)))
  return grow * (1 + 0.35 * t * t * (3 - 2 * t))
}
/** How far a collapse has pulled its gas in, 1 at the start */
export function infallAt(t: number) {
  const k = Math.min(1, Math.max(0, t / 0.82))
  return 1 - 0.86 * (k * k * (3 - 2 * k)) ** 1.3
}

const COVER = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0., 1.); }`

const GAS = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uScale, uTime, uDark;
uniform vec4 uShape, uRoom;
uniform float uRadius;
uniform int uCount;
uniform vec4 uA[${MAX_CLOUDS}];
uniform vec4 uB[${MAX_CLOUDS}];
uniform vec4 uC[${MAX_CLOUDS}];
uniform vec3 uWhite, uGold, uRose, uViolet, uTeal;
out vec4 o;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
const mat2 TURN = mat2(.8, .6, -.6, .8);
float fbm(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = TURN * p * 2.02 + 3.7; a *= .5; }
  return s / .97;
}
// Creases where the noise crosses its middle: the filaments in the gas
float veins(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 4; i++) { float n = 1. - abs(noise(p) * 2. - 1.); s += a * n * n; p = TURN * p * 2.1 + 1.3; a *= .5; }
  return s / .94;
}
vec3 tone(float t) {
  t = clamp(t, 0., 1.);
  return t < .33 ? mix(uGold, uRose, t / .33) : t < .66 ? mix(uRose, uViolet, (t - .33) / .33) : mix(uViolet, uTeal, (t - .66) / .34);
}
vec2 disc(vec2 d, float tilt, float squash) {
  float c = cos(tilt), s = sin(tilt);
  return vec2(c * d.x + s * d.y, (-s * d.x + c * d.y) / squash);
}

vec3 col;
float den;
void add(vec3 c, float d) { col += c * d; den += d; }

void galaxy(vec2 p, vec4 A, vec4 B, vec4 C) {
  float age = A.z, dur = C.z;
  vec2 q = disc(p - A.xy, C.x, C.y);
  float grow = .3 + .7 * (1. - pow(1. - min(1., age / .9), 3.));
  float fade = smoothstep(dur * .55, dur, age);
  float r = length(q) / (B.w * grow * (1. + .35 * fade));
  if (r > 1.4) return;
  float phi = atan(q.y, q.x) - B.y * 1.7 * age / (.28 + r);
  float lr = log(r + .03);
  // Gas coordinates turn with the disc, so the clumps ride the arms
  vec2 g = vec2(cos(phi), sin(phi)) * r * 2.6 + B.z;
  vec2 w = vec2(fbm(g * 1.3), fbm(g * 1.3 + 7.1)) - .5;
  float form = smoothstep(.05, .9, age);
  float arms = .5 + .5 * cos(2. * (phi + 1.25 * lr) + w.x * 2.4);
  float arm = mix(.5, pow(arms, 2.2) * 1.2, form);
  float lane = .5 + .5 * cos(2. * (phi + 1.25 * lr) - .8 + w.y * 2.);
  float cloud = fbm(g * 2.2 + w * 1.8);
  float knots = veins(g * 3.4 + w * 2.);
  float env = exp(-r * 2.2) * smoothstep(1.35, .55, r);
  float life = smoothstep(0., .3, age) * (1. - fade) * B.x;
  float d = env * arm * (.3 + 1.4 * cloud * cloud + .8 * knots * knots * knots) * life;
  // Dark dust lanes trail the arms
  d *= 1. - .6 * pow(lane, 6.) * smoothstep(.1, .3, r) * form;
  add(tone(.22 + r * .85 + (cloud - .5) * .6), d * 1.5);
  float hii = pow(knots, 4.) * arms * env * life * smoothstep(.15, .4, r) * form;
  add(uRose, hii * 2.4);
  float bulge = (exp(-r * r * 60.) * 2.2 + exp(-r * r * 9.) * .45) * life * (.5 + .5 * grow);
  add(mix(uWhite, uGold, smoothstep(0., .22, r)), bulge);
}

void nova(vec2 p, vec4 A, vec4 B, vec4 C) {
  float age = A.z, T = clamp(age / C.z, 0., 1.);
  vec2 d = p - A.xy;
  float r = length(d);
  float rs = B.w * (1. - pow(1. - T, 2.4));
  vec2 dir = d / max(r, .001);
  // A shell blown unevenly into lobes
  float lobes = fbm(dir * 1.7 + B.z);
  float rr = r * (1. + (lobes - .5) * .75);
  float width = 5. + .24 * rs;
  vec2 g = d * .034 + B.z;
  float fil = veins(g * 1.4 + dir * T * .9);
  float shell = exp(-pow((rr - rs) / width, 2.));
  float fade = pow(1. - T, 1.3) * smoothstep(0., .05, age) * B.x;
  float side = clamp((rr - rs) / width * .5 + .5, 0., 1.);
  add(mix(uTeal, uRose, side), shell * (.2 + 1.7 * fil * fil) * fade * 1.5);
  float inner = smoothstep(rs * 1.05, rs * .15, rr) * fbm(g * 1.2 - T * .6);
  add(mix(uTeal, uViolet, fil), inner * .4 * fade);
  float spread = 9. + age * 85.;
  float flash = exp(-age * 5.5) * exp(-r * r / (2. * spread * spread)) * 3.2 * B.x;
  add(mix(uWhite, uGold, smoothstep(0., 1., r / spread)), flash);
}

void collapse(vec2 p, vec4 A, vec4 B, vec4 C) {
  float age = A.z, T = clamp(age / C.z, 0., 1.);
  vec2 q = disc(p - A.xy, C.x, C.y);
  float k = clamp(T / .82, 0., 1.);
  float f = 1. - .86 * pow(k * k * (3. - 2. * k), 1.3);
  float r = length(q) / B.w;
  // Where the gas now here started out
  float r0 = r / f;
  float phi = atan(q.y, q.x) - B.y * 2.2 * age / (.12 + r);
  float fade = smoothstep(0., .2, age) * (1. - smoothstep(.84, 1., T)) * B.x;
  if (r0 < 1.45) {
    vec2 g = vec2(cos(phi), sin(phi)) * r0 * 2.4 + B.z;
    vec2 w = vec2(fbm(g), fbm(g + 5.3)) - .5;
    float cloud = fbm(g * 2. + w * 2.);
    float streams = veins(g * 2.6 + w * 1.5);
    float env = smoothstep(.12, .45, r0) * smoothstep(1.4, .7, r0);
    float d = env * (.08 + 1.1 * cloud * cloud * cloud + 1.1 * pow(streams, 3.)) * fade / mix(1., f, .35);
    add(mix(tone(.15 + r0 * .85 + w.x * .5), uGold, (1. - f) * smoothstep(.6, .2, r0) * .8), d * .9);
  }
  float ring = exp(-pow((r - .13) / .04, 2.)) * smoothstep(.35, .8, T) * fade;
  add(mix(uGold, uWhite, .35), ring * 1.8 * (.5 + veins(vec2(phi * 1.6, r * 9.) + B.z)));
  float flash = exp(-pow((T - .86) / .045, 2.)) * exp(-r * r * 25.) * 2.6 * B.x;
  add(uWhite, flash);
}

void drift(vec2 p, float sd, vec4 A, vec4 B) {
  if (sd > 150.) return;
  float t = A.z;
  // Far gas: it moves slower than the stars in front of it
  vec2 g = (p - vec2(5., -2.5) * t) * .011 + B.z;
  vec2 w = vec2(fbm(g + vec2(0., t * .03)), fbm(g + 4.7 - vec2(t * .025, 0.))) - .5;
  float cloud = fbm(g * 1.6 + w * 2.6);
  float fil = veins(g * 2.4 + w * 3.);
  float band = exp(-max(sd, 0.) / 36.) * smoothstep(-6., 4., sd);
  float thick = smoothstep(.3, .75, fbm(g * .6 - 2.));
  float d = band * (.15 + thick) * (cloud * cloud * 1.2 + fil * fil * fil * 1.2) * B.x;
  vec3 c = tone(.38 + (w.x + .5) * .62 + (fil - .5) * .35);
  add(mix(c, uGold, smoothstep(.62, .82, cloud) * .55), d * 1.4);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  vec2 e = abs(p - uShape.xy) - uShape.zw + uRadius;
  float sd = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - uRadius;
  col = vec3(0.);
  den = 0.;
  for (int i = 0; i < ${MAX_CLOUDS}; i++) {
    if (i >= uCount) break;
    int kind = int(uA[i].w + .5);
    if (kind == 0) galaxy(p, uA[i], uB[i], uC[i]);
    else if (kind == 1) nova(p, uA[i], uB[i], uC[i]);
    else if (kind == 2) collapse(p, uA[i], uB[i], uC[i]);
    else drift(p, sd, uA[i], uB[i]);
  }
  // Fade out before a clipping ancestor could cut the gas off
  float room = smoothstep(0., 30., min(min(p.x - uRoom.x, uRoom.z - p.x), min(p.y - uRoom.y, uRoom.w - p.y)));
  // The element sits in front of the gas, and its edge catches the light
  float k = room * (mix(.2, 1., smoothstep(-2., 3., sd)) + exp(-sd * sd / 16.) * .6);
  col *= k;
  den *= k;
  float grain = (hash(gl_FragCoord.xy + fract(uTime) * 91.) - .5) / 255.;
  if (uDark > .5) {
    vec3 c = clamp(1. - exp(-col * 1.25) + grain, 0., 1.);
    o = vec4(c, max(c.r, max(c.g, c.b)));
  } else {
    float a = clamp((1. - exp(-den * 1.1)) * .9 + grain, 0., 1.);
    o = vec4(col / max(den, 1e-4) * a, a);
  }
}`

// Gas is soft: it renders at a capped size and is scaled up onto the canvas
const MAX_PIXELS = 320_000

class GasRenderer {
  readonly cv = document.createElement('canvas')
  private gl = this.cv.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
  private program?: WebGLProgram
  private layout?: WebGLVertexArrayObject | null
  private at: Record<string, WebGLUniformLocation | null> = {}
  private a = new Float32Array(MAX_CLOUDS * 4)
  private b = new Float32Array(MAX_CLOUDS * 4)
  private c = new Float32Array(MAX_CLOUDS * 4)
  readonly ready: boolean

  constructor() {
    this.ready = this.setup()
  }

  get lost() {
    return !this.gl || this.gl.isContextLost()
  }

  private setup() {
    const gl = this.gl
    if (!gl) return false
    const program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, COVER], [gl.FRAGMENT_SHADER, GAS]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
    this.program = program
    for (const name of ['uRes', 'uScale', 'uTime', 'uDark', 'uShape', 'uRoom', 'uRadius', 'uCount', 'uA', 'uB', 'uC', 'uWhite', 'uGold', 'uRose', 'uViolet', 'uTeal']) {
      this.at[name] = gl.getUniformLocation(program, name)
    }
    this.layout = gl.createVertexArray()
    gl.bindVertexArray(this.layout)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const where = gl.getAttribLocation(program, 'at')
    gl.enableVertexAttribArray(where)
    gl.vertexAttribPointer(where, 2, gl.FLOAT, false, 0, 0)
    return true
  }

  /** Renders the gas of `clouds` (each with its current power) and lays it over `ctx`, which is `w` by `h` CSS px */
  render(ctx: CanvasRenderingContext2D, w: number, h: number, clouds: Cloud[], light: Palette, s: Shape, room: Room, time: number) {
    const gl = this.gl!
    const { at, cv } = this
    const scale = Math.min(ctx.canvas.width / w, 1.25, Math.sqrt(MAX_PIXELS / (w * h)))
    const pw = Math.ceil(w * scale)
    const ph = Math.ceil(h * scale)
    // Grows only, so canvases of different sizes don't resize it in turn
    if (cv.width < pw) cv.width = pw
    if (cv.height < ph) cv.height = ph
    const n = Math.min(MAX_CLOUDS, clouds.length)
    for (let i = 0; i < n; i++) {
      const c = clouds[i]!
      this.a.set([c.x, c.y, c.age, c.kind], i * 4)
      this.b.set([c.power, c.spin, c.seed, c.reach], i * 4)
      this.c.set([c.tilt, c.flat, c.dur, 0], i * 4)
    }
    gl.viewport(0, 0, pw, ph)
    gl.useProgram(this.program!)
    gl.bindVertexArray(this.layout!)
    gl.uniform2f(at.uRes!, pw, ph)
    gl.uniform1f(at.uScale!, scale)
    gl.uniform1f(at.uTime!, time % 1000)
    gl.uniform1f(at.uDark!, light.dark ? 1 : 0)
    gl.uniform4f(at.uShape!, s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2)
    gl.uniform1f(at.uRadius!, s.r)
    gl.uniform4f(at.uRoom!, room.left, room.top, room.right, room.bottom)
    gl.uniform1i(at.uCount!, n)
    gl.uniform4fv(at.uA!, this.a)
    gl.uniform4fv(at.uB!, this.b)
    gl.uniform4fv(at.uC!, this.c)
    for (const key of ['white', 'gold', 'rose', 'violet', 'teal'] as const) {
      const c = light[key]
      gl.uniform3f(at[`u${key[0]!.toUpperCase()}${key.slice(1)}`]!, c.r / 255, c.g / 255, c.b / 255)
    }
    gl.disable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(cv, 0, cv.height - ph, pw, ph, 0, 0, w, h)
  }
}

let shared: GasRenderer | undefined

/** One WebGL 2 context for every nebula on the page, or undefined where WebGL 2 is missing */
export function gasRenderer() {
  if (!shared || (shared.ready && shared.lost)) shared = new GasRenderer()
  return shared.ready && !shared.lost ? shared : undefined
}
