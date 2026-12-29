import type { Rgb, Shape, Subject } from './field'
import { HASH } from './field'

/** What moves the dust this frame */
export interface Forces {
  dt: number
  time: number
  aura: number
  lift: number
  /** A focus that gathers: place, how far it is, and its age */
  gather: number
  fx: number
  fy: number
  age: number
  /** How loose the springs hang just after a release */
  slack: number
  /** The release itself, in one frame only */
  blast?: { x: number, y: number, power: number }
  /** Fronts that crossed the dust since the last frame: origin, from, to and force each */
  fronts: [number, number, number, number, number][]
  /** How oval a front is */
  flat: number
}

/** Seven fixed numbers per grain: place, outward normal, distance from the outline, share of the way round, luck */
export const FIXED = 7
export const MAX_FRONTS = 4
export const REACH = 76
export const TIERS = 9
/** Distance of the viewer, for the perspective of the disc */
export const VIEW = 420
/** Room round the outline for the grains and the haze round them */
const ROOM = REACH + 36
/** How many times smaller the pictures for the haze are than the frame; the last one lays them together */
const SMALLER = [4, 8, 16, 4]
/** The same on a screen with finer px than the canvas, where the haze has to stay as narrow */
const FINER = SMALLER.map(n => n / 1.5)

const COMMON = `#version 300 es
precision highp float;
precision highp int;
#define REACH ${REACH}.
float ease(float a, float b, float x) { return smoothstep(a, b, x); }`

/** The same step as \`move\` in engine-dust.ts, for all grains at once */
const MOVE = `${COMMON}
layout(location = 0) in vec4 home;
layout(location = 1) in vec3 fixed_;
layout(location = 2) in vec4 body;
layout(location = 3) in vec4 rush;
uniform highp sampler2D dice;
uniform vec2 size;
uniform float dt, time, aura, lift, slack, flat_, fresh;
uniform vec4 press;
uniform vec3 blast;
uniform vec4 front[${MAX_FRONTS}];
uniform float force[${MAX_FRONTS}];
uniform int fronts;
out vec4 body_;
out vec4 rush_;
const float PI = 3.14159265;
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec4 h = texelFetch(dice, ivec2((int(i.x) + int(i.y) * 73) & 1023, 0), 0);
  return (h.x + (h.y - h.x) * u.x + (h.z - h.x) * u.y + (h.x - h.y - h.z + h.w) * u.x * u.y) * 2. - 1.;
}
void main() {
  vec2 h = home.xy, n = home.zw;
  float off = fixed_.x, turn = fixed_.y, luck = fixed_.z;
  vec3 at = fresh > .5 ? vec3(h, 0.) : body.xyz;
  vec3 v = fresh > .5 ? vec3(0.) : rush.xyz;
  float heat = body.w;
  if (blast.z > 0.) {
    float w = turn + (luck - .5) * .16;
    float speed = (170. + 560. * off / REACH + 90. * luck) * blast.z;
    at.xy = blast.xy + (at.xy - blast.xy) * .6;
    v = vec3(cos(w) * speed * pow(size.x / size.y, .3), sin(w) * speed, (luck - .45) * speed * .7);
    heat = .27 + .6 * luck * luck * luck;
  }

  float light = 0.;
  vec3 to = vec3(h, 0.);
  if (aura > 0. && off > 0.) {
    float patch_ = noise(vec2(h.x * .014 + 7., h.y * .014 + time * .42)) * .5 + .5;
    float drift = noise(vec2(h.x * .011, h.y * .011 - time * .2)) * 3.4;
    float wave = off * .26 - time * 3.1 + drift;
    float top = clamp(.5 - h.y / (size.y + 60.), 0., 1.);
    float push = cos(wave) * 4.6 * pow(aura, .6) + patch_ * patch_ * (5. + 24. * top) * aura * (.4 + off / REACH) - off * (.6 - .26 * aura) * ease(0., .2, aura);
    to.x += n.x * push - n.y * noise(vec2(h.x * .02, time * .5 + off * .1)) * 5. * aura;
    to.y += n.y * push - patch_ * top * 7. * aura;
    float wide = off / (40. + 40. * aura);
    float crest = max(0., sin(wave));
    light = ease(0., .15, aura) * (.45 + .6 * aura) * exp(-wide * wide) * (.26 + .7 * crest * crest + .75 * pow(patch_, 2.4)) * (.35 + .95 * luck * luck);
  }

  if (lift > 0. && off > 0.) {
    float spin = time * 1.5;
    float lean = .3 + sin(time * .9) * .05, roll = -.16 + sin(time * .7) * .05;
    float w = turn + spin * (1.5 - off / REACH * .8) + lift * .8;
    float r = size.x / 2. + 7. + off * .86;
    vec2 p = vec2(cos(w), sin(w)) * r;
    float thin = (luck - .5) * 5. + sin(w * 3. - time * 4.) * 2.2;
    float ey = thin * cos(lean) + p.y * sin(lean);
    float l = ease(0., 1., lift);
    to.xy += (vec2(p.x * cos(roll) - ey * sin(roll), p.x * sin(roll) + ey * cos(roll)) - to.xy) * l;
    to.z = (p.y * cos(lean) - thin * sin(lean)) * l;
    float band = .5 + .5 * cos(off * .42 + 1.);
    float stream = .5 + .5 * cos(w * 2. + off * .08 - spin * .6);
    light = max(light * (1. - l), l * (.12 + .5 * band + .55 * stream * stream * stream) * (.4 + .9 * luck * luck) * (1. - .45 * off / REACH));
  }

  float stiff = 95., drag = 10.5;
  if (press.z > 0.) {
    float age = press.w;
    vec2 d = h - press.xy;
    float dist = length(d);
    float c = ease(0., 1., clamp(age / GATHER * 1.55 - dist / 260. - luck * .12, 0., 1.));
    float pack = (2. + 14. * sqrt(luck)) * (1. - .5 * ease(GATHER, RELEASE, age));
    float r = dist * pow(1. - c, 1.5) + pack * c;
    float w = atan(d.y, d.x) + c * c * 3.4 + ease(.4, 1., c) * age * (5. + 6. * (1. - luck));
    float lat = (fract(float(gl_VertexID) * .618) - .5) * PI * c;
    to = vec3(press.xy + vec2(cos(w) * cos(lat), sin(w) * (1. - .25 * c)) * r, sin(lat) * r);
    stiff = 95. + 420. * c;
    drag = 10.5 + 22. * c;
    light = max(light * (1. - c), ease(0., .1, age) * (.42 + .2 * sin(PI * min(1., c * 1.1))) * (.35 + .95 * luck));
  }
  else if (slack > 0.) {
    stiff *= 1. - .93 * slack;
    drag *= 1. - .62 * slack;
  }

  for (int i = 0; i < fronts; i++) {
    vec2 d = at.xy - front[i].xy;
    float far = length(d * vec2(flat_, 1.));
    if (far < front[i].z || far >= front[i].w) continue;
    float beat = .86 + .2 * cos(turn * 14. + off * .12);
    float kick = 235. * force[i] * beat * (.8 + luck * .4);
    v += vec3(d / max(length(d), .0001), (luck - .4) * .8) * kick;
    heat = max(heat, force[i] * beat * (.4 + .62 * luck * luck));
  }

  float parts = dt > .02 ? 2. : 1.;
  float s = dt / parts;
  for (float i = 0.; i < parts; i++) {
    v += ((to - at) * stiff - v * drag) * s;
    at += v * s;
  }
  body_ = vec4(at, heat * exp(-dt * 1.9));
  rush_ = vec4(v, light);
}`

/** The same as \`place\` in engine-dust.ts: perspective, what the element hides and the class of light */
const PLACE = `${COMMON}
layout(location = 0) in vec4 body;
layout(location = 1) in vec4 rush;
uniform vec2 size, centre;
uniform vec4 area;
uniform float radius, density, plump;
uniform vec4 tone[${TIERS + 1}];
uniform ivec2 tiers;
out vec2 along;
flat out vec2 grain;
flat out vec4 ink;
const float PI = 3.14159265;
void main() {
  gl_Position = vec4(2., 2., 2., 1.);
  float near = ${VIEW}. / (${VIEW}. - clamp(body.z, -300., 260.));
  vec2 p = body.xy * near;
  bool inside = abs(p.x) < size.x / 2. && abs(p.y) < size.y / 2.;
  if (inside && body.z < -2.) return;
  bool level = body.z == 0.;
  float b = (rush.w + body.w) * (.5 + .5 * clamp(.62 + body.z / 240., 0., 1.) + (level ? .19 : 0.));
  if (inside && level) b *= .6;
  vec2 q = abs(p) - size / 2. + radius;
  b *= 1. - ease(REACH - 20., REACH + 4., length(max(q, 0.)) + min(max(q.x, q.y), 0.) - radius);
  int tier = int(floor(pow(clamp(b, 0., 1.), .85) * ${TIERS}. + .5));
  if (tier < tiers.x || tier > tiers.y) return;
  ink = tone[tier];

  vec2 back = -rush.xy * near * .017;
  back *= min(1., 8. / max(length(back), .0001));
  back.y -= .01;
  float len = length(back);
  vec2 dir = back / len;
  len *= density;
  float r = (.6 + .95 * float(tier) / ${TIERS}.) * density / 2. * plump;
  // Light of a round dot spread over whole pixels, so that small ones don't come out too bright
  float a = max(0., .5 - r), c = .5 + r;
  float cap = r < .5 ? 2. * PI * (r * a * a + c * c * c / 6. - c * a * a / 2. + a * a * a / 3.) : PI * (r * r + 1. / 12.);
  grain = vec2(len, r);
  ink *= (2. * r * len + PI * r * r) / (2. * r * len + cap);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  along = mix(vec2(-r - 1.), vec2(len + r + 1., r + 1.), corner);
  vec2 px = (centre + p) * density + dir * along.x + vec2(-dir.y, dir.x) * along.y;
  px = (px - area.xy) / area.zw;
  gl_Position = vec4(px.x * 2. - 1., 1. - px.y * 2., 0., 1.);
}`

const DOT = `#version 300 es
precision highp float;
in vec2 along;
flat in vec2 grain;
flat in vec4 ink;
out vec4 color;
void main() {
  float d = length(vec2(along.x - clamp(along.x, 0., grain.x), along.y));
  color = ink * clamp(min(d + .5, grain.y) - max(d - .5, -grain.y), 0., 1.);
}`

const NOTHING = `#version 300 es
precision mediump float;
void main() {}`

/** Covers the viewport */
const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`

const PLACE_OF = `
uniform vec3 at;
uniform vec2 left;
uniform float high;
vec2 place() { return vec2(gl_FragCoord.x + left.x, high - gl_FragCoord.y + left.y) / at.z - at.xy; }`

/** Three strokes along the outline, from wide and faint to thin */
const HEM = `#version 300 es
precision highp float;
uniform vec2 size, turn;
uniform float radius, scale;
uniform float wide[3];
uniform vec4 tone[3];
uniform bool add;
out vec4 color;
${PLACE_OF}
void main() {
  vec2 p = place();
  p = vec2(p.x * turn.x + p.y * turn.y, p.y * turn.x - p.x * turn.y) / scale;
  vec2 q = abs(p) - size / 2. + radius;
  float d = radius > .5 ? length(max(q, 0.)) + min(max(q.x, q.y), 0.) - radius : max(q.x, q.y) - radius;
  float px = scale * at.z;
  color = vec4(0.);
  for (int i = 0; i < 3; i++) {
    float r = wide[i] * px / 2.;
    vec4 c = tone[i] * clamp(min(d * px + .5, r) - max(d * px - .5, -r), 0., 1.);
    color = c + color * (add ? 1. : 1. - c.a);
  }
}`

const GLARE = `#version 300 es
precision highp float;
uniform float reach, power;
uniform vec3 core, warm, base;
out vec4 color;
${PLACE_OF}
void main() {
  float x = length(place()) / reach;
  vec4 c = x < .14 ? mix(vec4(core, .95), vec4(warm, .5), x / .14)
    : x < .42 ? mix(vec4(warm, .5), vec4(base, .18), (x - .14) / .28)
    : vec4(base, .18 * max(0., (1. - x) / .58));
  c.a *= power;
  color = vec4(c.rgb * c.a, c.a);
}`

/** Averages the px that end up in one: about 4 by 4 from the frame itself, 2 by 2 after that */
const LESS = `#version 300 es
precision highp float;
uniform sampler2D from;
uniform float times;
uniform bool first;
out vec4 color;
void main() {
  vec2 px = 1. / vec2(textureSize(from, 0));
  vec2 at = gl_FragCoord.xy * times;
  if (!first) { color = texture(from, at * px); return; }
  vec2 o = vec2(times / 4., -times / 4.);
  color = (texture(from, (at + o.xx) * px) + texture(from, (at + o.xy) * px) + texture(from, (at + o.yx) * px) + texture(from, (at + o.yy) * px)) / 4.;
}`

/** Lays the two coarse pictures together, smooth enough to hide their px */
const HAZE = `#version 300 es
precision highp float;
uniform sampler2D near, far;
uniform bool add;
out vec4 color;
vec4 weigh(float x) {
  vec4 d = vec4(1. + x, x, 1. - x, 2. - x);
  return vec4(
    dot(vec4(-7. / 18., 2., -10. / 3., 16. / 9.), vec4(d.x * d.x * d.x, d.x * d.x, d.x, 1.)),
    dot(vec4(7. / 6., -2., 0., 8. / 9.), vec4(d.y * d.y * d.y, d.y * d.y, d.y, 1.)),
    dot(vec4(7. / 6., -2., 0., 8. / 9.), vec4(d.z * d.z * d.z, d.z * d.z, d.z, 1.)),
    dot(vec4(-7. / 18., 2., -10. / 3., 16. / 9.), vec4(d.w * d.w * d.w, d.w * d.w, d.w, 1.)));
}
vec4 even(sampler2D from, vec2 at) {
  at -= .5;
  vec2 i = floor(at);
  vec4 wx = weigh(at.x - i.x), wy = weigh(at.y - i.y), sum = vec4(0.);
  ivec2 top = textureSize(from, 0) - 1;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) sum += wx[x] * wy[y] * texelFetch(from, clamp(ivec2(i) + ivec2(x - 1, y - 1), ivec2(0), top), 0);
  return clamp(sum, 0., 1.);
}
void main() {
  vec4 a = even(near, gl_FragCoord.xy / 2.), b = even(far, gl_FragCoord.xy / 4.);
  color = add ? a * .9 + b * .8 : a * .5 + b * .5 * (1. - a.a * .5);
}`

const DONE = `#version 300 es
precision highp float;
uniform sampler2D scene, haze;
uniform bool add;
uniform float gain;
out vec4 color;
void main() {
  color = texelFetch(scene, ivec2(gl_FragCoord.xy), 0);
  color += texture(haze, gl_FragCoord.xy / vec2(textureSize(scene, 0))) * gain * (add ? 1. : 1. - color.a);
}`

/** Colours and light round the grains for one frame; tones are premultiplied */
export interface Glow {
  dark: boolean
  /** The screen has finer px than the canvas */
  fine: boolean
  /** How much larger the grains are */
  plump: number
  /** Haze from one smaller picture instead of two */
  light: boolean
  tones: Float32Array
  /** Widths and colours of the strokes along the outline, none when it is dark */
  hem?: { wide: number[], tones: number[] }
  /** The packed point of a focus */
  glare?: { x: number, y: number, r: number, power: number }
}

interface Plate { w: number, h: number, texture: WebGLTexture | null, into: WebGLFramebuffer | null }

interface Program { id: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }

/** One element's dust in the memory of the GPU, in two copies that take turns */
export interface Cloud { n: number, home: WebGLBuffer | null, turns: { buffer: WebGLBuffer | null, step: WebGLVertexArrayObject | null, show: WebGLVertexArrayObject | null, feed: WebGLTransformFeedback | null }[], now: number, fresh: boolean, plates: Plate[] }

/** One WebGL context for all dust on the page; each element copies its part onto its own 2D canvas */
export class Grains {
  readonly cv = document.createElement('canvas')
  readonly ok: boolean = false
  users = 0
  private gl: WebGL2RenderingContext | null
  private move?: Program
  private show?: Program
  private rest: Record<'hem' | 'glare' | 'less' | 'haze' | 'done', Program | undefined> | undefined
  private dice: WebGLTexture | null = null

  constructor(gather: number, release: number) {
    const gl = this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
    if (!gl) return
    const times = (source: string) => source.replaceAll('GATHER', gather.toFixed(3)).replaceAll('RELEASE', release.toFixed(3))
    this.move = this.build(times(MOVE), NOTHING, ['body_', 'rush_'])
    this.show = this.build(PLACE, DOT)
    this.rest = { hem: this.build(FULL, HEM), glare: this.build(FULL, GLARE), less: this.build(FULL, LESS), haze: this.build(FULL, HAZE), done: this.build(FULL, DONE) }
    if (!this.move || !this.show || !Object.values(this.rest).every(Boolean)) return
    // The four corners of a cell in one texel
    const table = new Float32Array(4096)
    for (let i = 0; i < 1024; i++) table.set([0, 1, 73, 74].map(k => HASH[(i + k) & 1023]!), i * 4)
    this.dice = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.dice)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1024, 1, 0, gl.RGBA, gl.FLOAT, table)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    this.ok = true
  }

  get lost() {
    return !!this.gl?.isContextLost()
  }

  private build(vertex: string, fragment: string, keep?: string[]): Program | undefined {
    const gl = this.gl!
    const id = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(id, shader)
    }
    if (keep) gl.transformFeedbackVaryings(id, keep, gl.INTERLEAVED_ATTRIBS)
    gl.linkProgram(id)
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) return undefined
    const at: Program['at'] = {}
    const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(id, i)!
      at[name.replace('[0]', '')] = gl.getUniformLocation(id, name)
    }
    return { id, at }
  }

  /** Dust at rest on these places; it takes the glow of the cloud before it */
  cloud(fixed: Float32Array, old?: Cloud): Cloud {
    const gl = this.gl!
    const n = fixed.length / FIXED
    const home = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, home)
    gl.bufferData(gl.ARRAY_BUFFER, fixed, gl.STATIC_DRAW)
    const buffers = [0, 1].map(() => {
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, n * 32, gl.DYNAMIC_COPY)
      return buffer
    })
    const field = (buffer: WebGLBuffer | null, parts: [at: number, size: number][], stride: number, divisor: number) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      let offset = 0
      for (const [at, size] of parts) {
        gl.enableVertexAttribArray(at)
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset)
        gl.vertexAttribDivisor(at, divisor)
        offset += size * 4
      }
    }
    const turns = buffers.map((buffer, i) => {
      const step = gl.createVertexArray()
      gl.bindVertexArray(step)
      field(home, [[0, 4], [1, 3]], FIXED * 4, 0)
      field(buffer, [[2, 4], [3, 4]], 32, 0)
      const show = gl.createVertexArray()
      gl.bindVertexArray(show)
      field(buffer, [[0, 4], [1, 4]], 32, 1)
      gl.bindVertexArray(null)
      const feed = gl.createTransformFeedback()
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feed)
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffers[1 - i]!)
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
      return { buffer, step, show, feed }
    })
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
    if (old) {
      gl.bindBuffer(gl.COPY_READ_BUFFER, old.turns[old.now]!.buffer)
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, buffers[0]!)
      gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, Math.min(old.n, n) * 32)
      gl.bindBuffer(gl.COPY_READ_BUFFER, null)
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, null)
      this.free(old)
    }
    return { n, home, turns, now: 0, fresh: true, plates: [] }
  }

  free(c: Cloud) {
    const gl = this.gl!
    gl.deleteBuffer(c.home)
    for (const t of c.turns) {
      gl.deleteBuffer(t.buffer)
      gl.deleteVertexArray(t.step)
      gl.deleteVertexArray(t.show)
      gl.deleteTransformFeedback(t.feed)
    }
    this.scrap(c)
  }

  private scrap(c: Cloud) {
    for (const p of c.plates) {
      this.gl!.deleteTexture(p.texture)
      this.gl!.deleteFramebuffer(p.into)
    }
    c.plates = []
  }

  /** The frame, and the smaller pictures of it */
  private platesOf(c: Cloud, w: number, h: number, smaller: number[]) {
    if (c.plates[0]?.w === w && c.plates[0].h === h && c.plates[1]!.w === Math.round(w / smaller[0]!)) return c.plates
    const gl = this.gl!
    this.scrap(c)
    c.plates = [1, ...smaller].map((less) => {
      const plate: Plate = { w: Math.round(w / less), h: Math.round(h / less), texture: gl.createTexture(), into: gl.createFramebuffer() }
      gl.bindTexture(gl.TEXTURE_2D, plate.texture)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, plate.w, plate.h)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.bindFramebuffer(gl.FRAMEBUFFER, plate.into)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, plate.texture, 0)
      return plate
    })
    return c.plates
  }

  step(c: Cloud, g: Shape, f: Forces) {
    const gl = this.gl!
    const { id, at } = this.move!
    const turn = c.turns[c.now]!
    gl.useProgram(id)
    gl.bindTexture(gl.TEXTURE_2D, this.dice)
    gl.uniform2f(at.size!, g.w, g.h)
    for (const key of ['dt', 'time', 'aura', 'lift', 'slack'] as const) gl.uniform1f(at[key]!, f[key])
    gl.uniform1f(at.flat_!, f.flat)
    gl.uniform1f(at.fresh!, c.fresh ? 1 : 0)
    gl.uniform4f(at.press!, f.fx, f.fy, f.gather, f.age)
    gl.uniform3f(at.blast!, f.blast?.x ?? 0, f.blast?.y ?? 0, f.blast?.power ?? 0)
    gl.uniform1i(at.fronts!, f.fronts.length)
    if (f.fronts.length) {
      gl.uniform4fv(at.front!, f.fronts.flatMap(o => o.slice(0, 4)))
      gl.uniform1fv(at.force!, f.fronts.map(o => o[4]))
    }
    gl.bindVertexArray(turn.step)
    gl.enable(gl.RASTERIZER_DISCARD)
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, turn.feed)
    gl.beginTransformFeedback(gl.POINTS)
    gl.drawArrays(gl.POINTS, 0, c.n)
    gl.endTransformFeedback()
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
    gl.disable(gl.RASTERIZER_DISCARD)
    gl.bindVertexArray(null)
    c.now = 1 - c.now
    c.fresh = false
  }

  /** Draws the dust of an element and the light round it on the 2D canvas, which has `dpr` px per layout px */
  paint(ctx: CanvasRenderingContext2D, c: Cloud, { shape: g, pose, ink, ...s }: Subject, dpr: number, glow: Glow) {
    const gl = this.gl!
    const { width, height } = ctx.canvas
    const x = s.x + pose.x
    const y = s.y + pose.y
    // In steps of the coarsest px, which would otherwise crawl under a moving element
    const block = glow.fine ? 32 : 16
    const span = (at: number, size: number, all: number) => {
      const from = Math.max(0, Math.floor((at - size / 2 - ROOM) * dpr / block))
      return [from * block, Math.min(Math.ceil((size + ROOM * 2) * dpr / block) + 1, Math.ceil(all / block) - from) * block] as const
    }
    const [left, w] = span(x, g.w, width)
    const [top, h] = span(y, g.h, height)
    if (w < 1 || h < 1) return
    // Grows only, so elements of different sizes don't reallocate it in turn
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    const [scene, quarter, near, far, haze] = this.platesOf(c, w, h, glow.fine ? FINER : SMALLER) as [Plate, Plate, Plate, Plate, Plate]
    const { hem, glare, less, haze: mist, done } = this.rest as Record<'hem' | 'glare' | 'less' | 'haze' | 'done', Program>
    const use = ({ id, at }: Program, into: Plate | null) => {
      gl.useProgram(id)
      gl.bindFramebuffer(gl.FRAMEBUFFER, into?.into ?? null)
      gl.viewport(0, 0, into?.w ?? w, into?.h ?? h)
      gl.uniform1i(at.add ?? null, glow.dark ? 1 : 0)
      gl.uniform2f(at.left ?? null, left, top)
      gl.uniform1f(at.high ?? null, h)
      return at
    }
    const tint = (at: WebGLUniformLocation | null | undefined, c: Rgb) => gl.uniform3f(at ?? null, c.r / 255, c.g / 255, c.b / 255)
    const cover = () => gl.drawArrays(gl.TRIANGLES, 0, 3)

    const at = use(this.show!, scene)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, glow.dark ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA)
    if (glow.hem) {
      const at = use(hem, scene)
      const turn = pose.turn * Math.PI / 180
      gl.uniform3f(at.at!, x, y, dpr)
      gl.uniform2f(at.size!, g.w, g.h)
      gl.uniform2f(at.turn!, Math.cos(turn), Math.sin(turn))
      gl.uniform1f(at.radius!, g.r)
      gl.uniform1f(at.scale!, pose.scale)
      gl.uniform1fv(at.wide!, glow.hem.wide)
      gl.uniform4fv(at.tone!, glow.hem.tones)
      cover()
      gl.useProgram(this.show!.id)
    }
    gl.uniform2f(at.size!, g.w, g.h)
    gl.uniform2f(at.centre!, x, y)
    gl.uniform4f(at.area!, left, top, w, h)
    gl.uniform1f(at.radius!, g.r)
    gl.uniform1f(at.density!, dpr)
    gl.uniform1f(at.plump!, glow.plump)
    gl.uniform4fv(at.tone!, glow.tones)
    gl.bindVertexArray(c.turns[c.now]!.show)
    // Light adds up in any order, but on a light page the strong grains have to lie on top
    const part = glow.dark ? TIERS : 3
    for (let k = 1; k <= TIERS; k += part) {
      gl.uniform2i(at.tiers!, k, k + part - 1)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.n)
    }
    gl.bindVertexArray(null)
    if (glow.glare) {
      const at = use(glare, scene)
      gl.uniform3f(at.at!, x + glow.glare.x, y + glow.glare.y, dpr)
      gl.uniform1f(at.reach!, glow.glare.r)
      gl.uniform1f(at.power!, glow.glare.power)
      tint(at.core, ink.core)
      tint(at.warm, ink.warm)
      tint(at.base, ink.base)
      cover()
    }
    gl.disable(gl.BLEND)

    // The haze: single grains spread into an even glow, laid back over the picture
    const steps = [[scene, quarter], [quarter, near], [near, far]] as const
    for (const [from, to] of glow.light ? steps.slice(0, 2) : steps) {
      const at = use(less, to)
      gl.uniform1f(at.times!, from.w / to.w)
      gl.uniform1i(at.first!, from === scene ? 1 : 0)
      gl.bindTexture(gl.TEXTURE_2D, from.texture)
      cover()
    }
    const both = (first: Plate, second: Plate) => {
      gl.bindTexture(gl.TEXTURE_2D, first.texture)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, second.texture)
      cover()
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.activeTexture(gl.TEXTURE0)
    }
    if (!glow.light) {
      gl.uniform1i(use(mist, haze).far!, 1)
      both(near, far)
    }
    const last = use(done, null)
    gl.uniform1i(last.haze!, 1)
    gl.uniform1f(last.gain!, !glow.light ? 1 : glow.dark ? 1.7 : 0.9)
    both(scene, glow.light ? near : haze)

    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(this.cv, 0, this.cv.height - h, w, h, left, top, w, h)
    ctx.restore()
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}
