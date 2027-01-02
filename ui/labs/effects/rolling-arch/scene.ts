import type { Arch, Finish } from './looks'
import { BALL } from './motion'
import type { Ball } from './motion'

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
// The ball when the shutter opens and when it closes: middle, turn
uniform vec3 opens, closes;
uniform vec3 colour, first, second;
uniform ivec3 finish; // of the arch and both halves: 0 glass, 1 wood, 2 stone, 3 metal, 4 gloss
uniform int looks;
uniform float night;
// The same arch without a ball
uniform sampler2D empty;
uniform bool whole;
// For one pass out of many: a shift within the pixel, and a lean of the surface
uniform vec4 nudge;
out vec4 result;

vec3 ball;
// Which of the samples of a pixel this is, 0 to 1: each sees another moment of the exposure
float slot = 0.;

const float BALL = ${BALL.toFixed(2)};
// The arch, its gutter and the thickness of the wall
const float R = 3.02, DEEP = .1, WALL = .22, MID = 1.12 - WALL * .5;
const float ROUGH = .045;
const float PI = 3.14159265, PIECE = PI / 4.;

const float YAW = .855, PITCH = .274;
const vec3 BACK = vec3(sin(YAW) * cos(PITCH), sin(PITCH), cos(YAW) * cos(PITCH));
const vec3 RIGHT = vec3(cos(YAW), 0., -sin(YAW));
const vec3 UP = vec3(-sin(YAW) * sin(PITCH), cos(PITCH), -cos(YAW) * sin(PITCH));
// Two round lamps: high on the left, and behind on the right
const vec3 LEFT_LAMP = normalize(-.62 * RIGHT + .62 * UP + .48 * BACK);
const vec3 RIGHT_LAMP = normalize(.90 * RIGHT + .36 * UP - .12 * BACK);

float hash(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + 1.), f.x), f.y), f.z);
}
float cloud(vec3 p) { return .55 * noise(p) + .28 * noise(p * 2.1 + 7.) + .17 * noise(p * 4.3 + 3.); }

float corner(float a, float b, float r) {
  return length(max(vec2(a, b) + r, 0.)) + min(max(a, b) + r, 0.) - r;
}

// Distance along the arch to the nearest joint
float joint(vec3 p) {
  if (p.y <= 0.) return -p.y;
  float a = atan(p.y, p.x) / PIECE;
  return abs(a - floor(a + .5)) * PIECE * length(p.xy);
}

// A gutter that is open on the outside, bent round the arch
float arch(vec3 p, float gap) {
  float out_ = (p.y > 0. ? length(p.xy) : abs(p.x)) - R;
  float d = corner(abs(length(vec2(min(out_ + DEEP, 0.), p.z)) - MID) - WALL * .5, out_, .018);
  return corner(d, gap - joint(p), .012);
}
float gapOf() { return finish.x == 0 ? .008 : .007; }

vec3 normal(vec3 p, float gap) {
  vec2 e = vec2(.0012, -.0012);
  return normalize(e.xyy * arch(p + e.xyy, gap) + e.yyx * arch(p + e.yyx, gap) + e.yxy * arch(p + e.yxy, gap) + e.xxx * arch(p + e.xxx, gap));
}

float toBall(vec3 from, vec3 dir) {
  vec3 o = from - vec3(ball.xy, 0.);
  float b = dot(o, dir), h = b * b - dot(o, o) + BALL * BALL;
  if (h < 0.) return 1e3;
  float t = -b - sqrt(h);
  return t > 0. ? t : 1e3;
}

// The studio: black, with two lamps and a faint glow above
vec3 studio(vec3 d, float soft) {
  float l = smoothstep(.86 - soft, .90 + soft * .5, dot(d, LEFT_LAMP));
  float r = smoothstep(.84 - soft, .89 + soft * .5, dot(d, RIGHT_LAMP));
  return vec3(3.1, 3.2, 3.15) * (l + r) + vec3(.05, .055, .06) * (1. + d.y) + .25 * (1. - night);
}

// For glass the lamps are as bright as they really are, as it mirrors so little of them
vec3 glare(vec3 d) {
  float l = smoothstep(.89, .95, dot(d, LEFT_LAMP)), r = smoothstep(.30, 1., dot(d, RIGHT_LAMP));
  return vec3(.96, 1., .99) * (6. * l + 11. * r * r + .008);
}

// How much of a round lamp the ball leaves free
float past(vec3 p, vec3 lamp) {
  vec3 o = vec3(ball.xy, 0.) - p;
  float along = dot(o, lamp);
  if (along < 0.) return 1.;
  return smoothstep(-.35, .45, (length(o - lamp * along) - BALL) / (.35 + along * .25));
}
float shade(vec3 p, vec3 lamp) {
  float lit = 1., t = .05;
  for (int i = 0; i < 18; i++) {
    float d = arch(p + lamp * t, 0.);
    lit = min(lit, .5 + .5 * d / (.3 * t));
    if (lit < 0. || t > 5.) break;
    t += clamp(d, .05, .5);
  }
  lit = max(lit, 0.);
  return lit * lit * (3. - 2. * lit);
}
float open(vec3 p, vec3 n) {
  float dark = 0., weight = 1.;
  for (int i = 1; i < 6; i++) {
    float h = .11 * float(i);
    dark += (h - arch(p + n * h, 0.)) * weight;
    weight *= .75;
  }
  return clamp(1. - .95 * dark, 0., 1.);
}

// Sawn along z: long fibres, and year rings that come up as slow waves
vec4 timber(vec3 p, vec3 base, float seed) {
  vec2 heart = vec2(2.6 + .5 * sin(seed * 2.4), -1.2 + .6 * sin(seed * 4.1));
  vec2 q = p.xy - heart - .06 * vec2(p.z, .6 * p.z);
  float ring = length(q) * 5.6 + .55 * (noise(p * vec3(1.6, 1.6, .5) + seed) - .5) + .12 * noise(p * vec3(11., 11., 3.) + seed);
  float part = fract(ring), late = pow(part, 5.) * (1. - smoothstep(.95, 1., part));
  float year = noise(vec3(floor(ring) * 3.7, seed, 1.)) - .5;
  float fibre = .6 * noise(p * vec3(34., 34., 3.) + seed) + .4 * noise(p * vec3(90., 90., 8.) + seed) - .5;
  float tone = .26 * late + .60 * year + .30 * fibre + .42 * (cloud(p * vec3(1.2, 1.2, .5) + seed * 5.) - .5);
  return vec4(base * mix(vec3(1.16, 1.15, 1.10), vec3(.52, .36, .22), clamp(tone + .22, 0., 1.)), fibre);
}

float crack(vec3 p, float thin) {
  p += .2 * vec3(noise(p * 3.), noise(p * 3. + 5.), noise(p * 3. + 9.)) + .05 * vec3(noise(p * 14.), noise(p * 14. + 5.), noise(p * 14. + 9.));
  return 1. - smoothstep(0., thin, abs(noise(p * 1.7) - .5));
}
// Split slate: flat flakes with torn edges, a few long cracks and many hairlines
float slate(vec3 p) {
  float flake = (cloud(p * 1.7) + .07 * noise(p * 9.) + .03 * noise(p * 25.)) * 6.;
  float step_ = floor(flake) + smoothstep(0., .10, fract(flake));
  float hair = crack(p * 2.1 + 4., .022) * smoothstep(.46, .58, cloud(p * 1.6 + 21.));
  return step_ * .16 - .45 * hair - .7 * crack(p * 1.1, .018) * smoothstep(.42, .6, cloud(p * 1.2 + 9.)) + .26 * noise(p * 9.) + .22 * noise(p * 22.) + .13 * noise(p * 55.);
}
vec3 marble(vec3 p, vec3 base) {
  float lines = crack(p * 1.6, .035) * smoothstep(.42, .62, cloud(p * 2. + 4.));
  return base * (1.12 - .32 * cloud(p * 2.6 + 8.) - .16 * noise(p * 13.) - .4 * lines);
}

vec3 lit(vec3 p, vec3 n, vec3 base, float shine, float air, float left, float right) {
  // Matt light, with a lamp wide enough to reach round the edge
  float a = pow(max(dot(n, LEFT_LAMP) * .85 + .15, 0.), 1.3) * left, b = pow(max(dot(n, RIGHT_LAMP) * .85 + .15, 0.), 1.3) * right;
  a *= mix(.3, 1., smoothstep(-2.2, .8, p.y));
  float all = 1.1 * a + 2.6 * b + mix(.30, .045, night) * air;
  // Less light also means warmer shade
  vec3 c = base * all * mix(vec3(1.), pow(base / max(base.r, max(base.g, base.b)), vec3(.45)), (1. - smoothstep(.1, .8, all)) * .8);
  float edge = .04 + .4 * pow(1. - max(dot(n, BACK), 0.), 5.);
  return c + studio(reflect(-BACK, n), .25) * edge * shine * air * min(left + right, 1.);
}

vec3 shadeBall(vec3 p, vec3 dir) {
  vec3 n = (p - vec3(ball.xy, 0.)) / BALL;
  float c = cos(ball.z), s = sin(ball.z);
  // x points out of the first half
  vec3 q = vec3(c * n.x + s * n.y, -s * n.x + c * n.y, n.z);
  bool front = q.x > 0.;
  int kind = front ? finish.y : finish.z;
  vec3 base = front ? first : second;
  float air = mix(.3, 1., open(p, n));
  vec3 col;
  if (kind == 3) {
    float brush = noise(vec3(q.x * 60., atan(q.z, q.y) * 3., 1.)) - .5, worn = cloud(q * 3.4);
    vec3 m = normalize(n + .10 * (vec3(noise(q * 7.), noise(q * 7. + 5.), noise(q * 7. + 9.)) - .5) + .018 * brush);
    vec3 r = reflect(dir, m);
    col = base * (studio(r, .16) * .85 + .035 + .10 * max(r.y, 0.)) * mix(.35, 1.1, smoothstep(.3, .55, worn)) * air;
    // The heart of a lamp bleaches
    col += .32 * max(studio(r, .1) - 1.6, 0.) * air;
  }
  else {
    float shine = kind == 4 ? 0. : .25;
    if (kind == 1) base = timber(q.yzx * 1.1, base, 3.).rgb;
    else if (kind == 2) base = marble(q * 1.2 + 20., base);
    col = lit(p, n, base, shine, air, 1., 1.);
    if (kind == 4) col = col * .62 + studio(reflect(dir, n), .0) * .24 * air;
  }
  return col * mix(.12, 1., smoothstep(.004, .022, abs(q.x)));
}

// The ball along this look while the shutter was open: colour times cover, and cover
vec4 passing(vec3 from, vec3 dir, float limit) {
  vec3 middle = ball;
  int count = opens == closes ? 1 : looks > 1 ? 2 : 6;
  float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
  grain = slot + grain / float(looks * looks);
  vec4 sum = vec4(0.);
  for (int i = 0; i < count; i++) {
    ball = mix(opens, closes, (float(i) + grain) / float(count));
    float hit = toBall(from, dir);
    if (hit < limit) sum += vec4(shadeBall(from + dir * hit, dir), 1.);
  }
  ball = middle;
  return sum / float(count);
}

vec3 shadeArch(vec3 p, vec3 n) {
  float around = p.y > 0. ? atan(p.y, p.x) : p.x > 0. ? -.01 : PI + .01;
  float piece = floor(around / PIECE);
  vec3 q = vec3(p.x, p.z, p.y);
  vec3 base;
  float shine = .3;
  if (finish.x == 1) {
    vec4 w = timber(q, colour, piece + 2.);
    base = w.rgb;
    // Sanded smooth: the fibres only just catch the light
    vec3 side = vec3(1., 0., 0.);
    float h = .012;
    float dx = timber(q + vec3(h, 0., 0.), colour, piece + 2.).a - w.a, dz = timber(q + vec3(0., h, 0.), colour, piece + 2.).a - w.a;
    n = normalize(n - .07 * (side * dx + vec3(0., 0., 1.) * dz));
  }
  else {
    vec2 h = vec2(.012, 0.);
    vec3 s = q + piece * 5.;
    float a = slate(s);
    vec3 g = vec3(slate(s + h.xyy), slate(s + h.yxy), slate(s + h.yyx)) - a;
    vec3 world = g.xzy;
    n = normalize(n - 2.2 * (world - n * dot(world, n)));
    base = colour * (.30 + .5 * cloud(s * 1.5) + .42 * a);
    shine = .5;
  }
  vec3 o = vec3(ball.xy, 0.) - p;
  float far = length(o);
  float air = open(p, n) * (1. - max(dot(n, o / far), 0.) * BALL * BALL / (far * far));
  return lit(p, n, base, shine, air * air, past(p, LEFT_LAMP) * shade(p + n * .01, LEFT_LAMP), past(p, RIGHT_LAMP) * shade(p + n * .01, RIGHT_LAMP));
}

vec3 film(vec3 c) {
  c = min(c * (1. + c * .12) / (1. + c * .42), 1.);
  c = mix(c, c * c * (3. - 2. * c), .25);
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}

vec4 solid(vec3 from, vec3 dir) {
  float t = 3.;
  for (int i = 0; i < 80; i++) {
    float d = arch(from + dir * t, .007);
    if (d < .0008 || (i == 79 && d < .01)) break;
    t += d;
    if (t > 16.) break;
  }
  vec4 over = passing(from, dir, min(t, 100.));
  float cover = t > 16. ? over.a : 1.;
  if (cover == 0.) return vec4(0.);
  vec3 p = from + dir * t;
  if (t < 16. && over.a < 1.) over.rgb += (1. - over.a) * shadeArch(p, normal(p, .007));
  return vec4(film(over.rgb / cover) * cover, cover);
}

// Follows a look through every wall of the glass. Returns the glass; \`over\` is the ball in it, and how much of the look it fills
vec4 clear(vec3 from, vec3 dir, out vec4 over) {
  vec3 p = from + dir * 2., d = dir, light = vec3(0.), body = vec3(0.);
  float left = 1., open_ = 1., pass = 0.;
  bool inside = false;
  over = vec4(0.);
  for (int k = 0; k < 11; k++) {
    float t = 0., way = inside ? -1. : 1.;
    bool met = false;
    for (int i = 0; i < 44; i++) {
      float a = way * arch(p + d * t, .008);
      if (a < .0008) { met = true; break; }
      t += a + .0002;
      if (t > 14.) break;
    }
    if (!whole && !inside) {
      vec4 seen = passing(p, d, met ? t : 100.);
      over += open_ * vec4(seen.rgb * left + light * seen.a, seen.a);
      open_ *= 1. - seen.a;
      if (open_ < .01) break;
    }
    if (!met) {
      // Hardly bent looks pass to what lies behind
      float straight = smoothstep(.93, .995, dot(d, dir));
      vec3 g = glare(d) * mix(.12, 1., noise(d * 3. + p * vec3(.9, 1.3, .9) + 3.));
      // Light that comes out through the edges is milky, not blinding
      light += left * 1.1 * g / (g + 2.6) * (1. - straight);
      pass = left * mix(.55, 1., straight);
      break;
    }
    p += d * t;
    // A trace of roughness: every pass leans the surface another way
    float a = 6.2832 * (nudge.z + float(k) * .618);
    vec3 n = normal(p, .008) * way;
    vec3 m = normalize(n + ROUGH * sqrt(nudge.w) * vec3(cos(a), sin(a), cos(a * 1.7 + 1.)));
    float facing = clamp(-dot(d, m), 0., 1.), mirror = .04 + .96 * pow(1. - facing, 5.);
    vec3 through = refract(d, m, inside ? 1.49 : 1. / 1.49);
    light += left * mirror * glare(reflect(d, m));
    if (dot(through, through) < .5) {
      d = reflect(d, m);
      p += n * .003;
    }
    else {
      left *= 1. - mirror;
      d = through;
      p -= n * .003;
      inside = !inside;
    }
  }
  if (over.a > 0.) over = vec4(film(over.rgb / over.a) * over.a, over.a);
  vec3 bright = film(light * colour);
  float glow = max(bright.r, max(bright.g, bright.b));
  // On a light page glass shows by its dark edges
  return vec4(mix(vec3(.30, .36, .38) * .62 * glow, bright, night), mix(.62 * glow, max(glow, .25 * (1. - pass)), night));
}

vec2 place(vec2 pixel) { return vec2((pixel.x - .5 * size.x) / size.x * 6., pixel.y / size.x * 6. - 1.03); }
void main() {
  ball = mix(opens, closes, .5);
  // Only what lies round the ball is worked out again
  vec3 b = vec3(ball.xy, 0.);
  float away = whole ? 0. : smoothstep(1.55, 1.95, length(place(gl_FragCoord.xy) - vec2(dot(b, RIGHT), dot(b, UP))));
  vec4 kept = whole ? vec4(0.) : texelFetch(empty, ivec2(gl_FragCoord.xy), 0);
  if (away == 1.) {
    result = kept;
    return;
  }
  vec4 sum = vec4(0.);
  for (int y = 0; y < looks; y++)
    for (int x = 0; x < looks; x++) {
      slot = float(y * looks + x) / float(looks * looks);
      vec2 uv = place(gl_FragCoord.xy + (vec2(x, y) + .5) / float(looks) - .5 + nudge.xy);
      vec3 from = RIGHT * uv.x + UP * uv.y + BACK * 8.;
      if (finish.x > 0) sum += solid(from, -BACK);
      else {
        vec4 over, glass = clear(from, -BACK, over);
        sum += whole ? glass : over + kept * (1. - over.a);
      }
    }
  result = mix(sum / float(looks * looks), kept, away);
}`

/** Linear RGB, 0 to 1 */
export type Tone = [number, number, number]
export interface Paint { arch: Arch, colour: Tone, ball: { finish: Finish, colour: Tone }[] }
const KINDS: Record<Arch | Finish, number> = { glass: 0, wood: 1, stone: 2, metal: 3, gloss: 4 }

/** Evenly spread numbers from 0 to 1 */
function spread(n: number, base: number) {
  let value = 0
  for (let part = 1 / base; n > 0; n = Math.floor(n / base), part /= base) value += (n % base) * part
  return value
}

/** Returns undefined when WebGL is missing or refuses */
export function createScene(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) return
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    for (const shader of gl.getAttachedShaders(program) ?? []) console.warn(gl.getShaderInfoLog(shader))
    return
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string) => gl.getUniformLocation(program, name)
  const places = { size: at('size'), opens: at('opens'), closes: at('closes'), colour: at('colour'), first: at('first'), second: at('second'), finish: at('finish'), looks: at('looks'), night: at('night'), whole: at('whole'), nudge: at('nudge') }
  // Passes add up in half floats; without those there is one pass of four samples
  const deep = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
  const PASSES = deep ? 64 : 1
  const kept = new Map<Paint, { texture: WebGLTexture, passes: number }>()
  const buffer = gl.createFramebuffer()
  const NOWHERE: Ball = [0, -99, 0]

  function render(opens: Ball, closes: Ball, paint: Paint, night: boolean, looks: number, whole: boolean, nudge = [0, 0, 0, 0]) {
    gl!.viewport(0, 0, canvas.width, canvas.height)
    gl!.uniform2f(places.size, canvas.width, canvas.height)
    gl!.uniform3fv(places.opens, opens)
    gl!.uniform3fv(places.closes, closes)
    gl!.uniform3fv(places.colour, paint.colour)
    gl!.uniform3fv(places.first, paint.ball[0]!.colour)
    gl!.uniform3fv(places.second, paint.ball[1]!.colour)
    gl!.uniform3i(places.finish, KINDS[paint.arch], KINDS[paint.ball[0]!.finish], KINDS[paint.ball[1]!.finish])
    gl!.uniform1i(places.looks, looks)
    gl!.uniform1f(places.night, night ? 1 : 0)
    gl!.uniform1i(places.whole, whole ? 1 : 0)
    gl!.uniform4fv(places.nudge, nudge)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
  }

  /** The arch alone, per material: a picture that gets finer with every pass */
  function refine(paint: Paint, night: boolean, count: number) {
    let own = kept.get(paint)
    if (!own) {
      own = { texture: gl!.createTexture(), passes: 0 }
      kept.set(paint, own)
      gl!.bindTexture(gl!.TEXTURE_2D, own.texture)
      gl!.texStorage2D(gl!.TEXTURE_2D, 1, deep ? gl!.RGBA16F : gl!.RGBA8, canvas.width, canvas.height)
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.NEAREST)
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.NEAREST)
    }
    gl!.bindTexture(gl!.TEXTURE_2D, null)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, buffer)
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, own.texture, 0)
    gl!.enable(gl!.BLEND)
    gl!.blendFunc(gl!.CONSTANT_ALPHA, gl!.ONE_MINUS_CONSTANT_ALPHA)
    for (let i = 0; i < count && own.passes < PASSES; i++) {
      const n = ++own.passes
      gl!.blendColor(0, 0, 0, 1 / n)
      render(NOWHERE, NOWHERE, paint, night, deep ? 1 : 2, true, deep ? [spread(n, 2) * 1.4 - 0.7, spread(n, 3) * 1.4 - 0.7, spread(n, 5), spread(n, 7)] : undefined)
    }
    gl!.disable(gl!.BLEND)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null)
    return own.texture
  }

  return {
    /** `opens` and `closes` are the ball at the start and the end of the exposure; the same for a sharp picture */
    draw(opens: Ball, closes: Ball, paint: Paint, night: boolean) {
      const texture = refine(paint, night, kept.has(paint) ? 1 : 6)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      render(opens, closes, paint, night, 2, false)
    },
    /** Whether the arch in this material has had all its passes */
    done: (paint: Paint) => kept.get(paint)?.passes === PASSES,
    /** Works ahead on a material that comes later */
    ahead: (paint: Paint, night: boolean) => void refine(paint, night, 1),
    /** After a change of size, colours or theme */
    forget() {
      kept.forEach(own => gl.deleteTexture(own.texture))
      kept.clear()
    },
    destroy() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
