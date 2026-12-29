import type { MaybeRefOrGetter, Ref } from 'vue'
import { dice, LINES, useCausticsStage, type CausticsOptions, type Engine, type Water } from './stage'

export type { CausticsBurst, CausticsOptions, CausticsOrigin, CausticsPreset } from './stage'

const WAVES = 22
const TAU = Math.PI * 2
/** Seconds the main waves take to pass */
const PERIOD = 7

/** Where a corner of the sheet lies on the water */
const GRID = `
uniform vec4 field;
uniform int columns;
uniform float rows;
vec2 corner() {
  int row = gl_VertexID / columns;
  return field.xy + field.zw * vec2(float(gl_VertexID - row * columns) / float(columns - 1), float(row) / rows);
}`

/** The slope of the water in every corner of the sheet, shared by the three colours */
const SLOPE = `#version 300 es
precision highp float;
uniform vec4 waves[${WAVES}];
uniform vec4 rings[4];
uniform float hush[4];
uniform int drops;
uniform float depth, reach;
uniform sampler2D swell;
uniform vec2 still;
out vec2 slope;
${GRID}
const float BACK = .4;
/** Slope of a ring at a distance from its drop */
vec2 ring(vec2 d, int i) {
  float r = length(d) + .001;
  float at = r / reach * float(textureSize(swell, 0).x - 1);
  int n = int(at);
  return d / r * mix(texelFetch(swell, ivec2(n, i), 0).r, texelFetch(swell, ivec2(n + 1, i), 0).r, fract(at));
}
void main() {
  vec2 p = corner();
  slope = vec2(0.);
  for (int i = 0; i < ${WAVES}; i++) slope += waves[i].xy * waves[i].w * cos(dot(waves[i].xy, p) + waves[i].z);
  // A ring smooths the water it runs over, or it would drown in the net; the waves come back behind it
  float rough = 1.;
  for (int i = 0; i < drops; i++) rough *= 1. - hush[i] * (1. - smoothstep(rings[i].z + 25., rings[i].z * 1.3 + 130., distance(p, rings[i].xy)));
  slope *= depth * rough;
  for (int i = 0; i < drops; i++) {
    vec2 c = rings[i].xy;
    // The sides of the water send the ring back, as if it came from a mirrored drop
    slope += rings[i].w * (ring(p - c, i) + BACK * (
      ring(p - vec2(-c.x, c.y), i) + ring(p - vec2(2. * still.x - c.x, c.y), i)
      + ring(p - vec2(c.x, -c.y), i) + ring(p - vec2(c.x, 2. * still.y - c.y), i)));
  }
}`

/** Sunlight through the surface, bent by its slope onto the floor. Each colour bends a little differently. */
const FALL = `#version 300 es
precision highp float;
layout(location = 0) in vec2 slope;
uniform vec4 area;
out vec2 from;
out vec3 tone;
${GRID}
void main() {
  vec2 p = corner();
#ifdef PLAIN
  float bend = 1.;
#else
  float bend = 1. + .035 * float(gl_InstanceID - 1);
#endif
  vec2 at = (p + slope * bend - area.xy) / area.zw;
  from = p;
#ifdef PLAIN
  tone = vec3(1.);
#else
  tone = vec3(gl_InstanceID == 0, gl_InstanceID == 1, gl_InstanceID == 2);
#endif
  gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.);
}`

/** All colours in one go, without the fringes */
const PLAIN_FALL = FALL.replace('#version 300 es', '#version 300 es\n#define PLAIN')

/** Light is as strong as the piece of surface that ends up in a pixel is large; folded sheets add up */
const GATHER = `#version 300 es
precision highp float;
in vec2 from;
in vec3 tone;
uniform float density;
out vec4 light;
void main() {
  vec2 a = dFdx(from) * density, b = dFdy(from) * density;
  light = vec4(tone * min(abs(a.x * b.y - a.y * b.x), 18.), 1.);
}`

const SHOW = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D light;
uniform vec4 area, box, fades, text[${LINES}];
uniform vec2 size;
uniform vec3 glow, tint;
uniform float radius, room, density, level, bright;
uniform bool dark;
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 px = 1. / vec2(textureSize(light, 0));
  // The sun is a disc, not a point, so its lines have soft sides
  vec3 e = texture(light, uv).rgb * .28;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7854;
    e += texture(light, uv + vec2(cos(a), sin(a)) * px * density * (i % 2 == 0 ? .9 : 1.5)).rgb * .09;
  }
  vec3 halo = vec3(0.);
  for (int i = 0; i < 4; i++) halo += textureLod(light, uv + (vec2(i & 1, i >> 1) - .5) * px * 9., 3.2).rgb * .25;

  vec2 p = area.xy + vec2(uv.x, 1. - uv.y) * area.zw;
  vec2 q = abs(p - box.xy - box.zw * .5) - box.zw * .5 + radius;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - radius;
  float inside = room > 0. ? 1. - smoothstep(-2., room, d) : clamp(.5 - d * density, 0., 1.);
  vec4 sides = vec4(p, size - p) / max(fades, 1.);
  sides = mix(vec4(1.), smoothstep(0., 1., sides), step(.5, fades));
  float shown = level * inside * sides.x * sides.y * sides.z * sides.w;

  float quiet = 0.;
  for (int i = 0; i < ${LINES}; i++) {
    if (text[i].z <= 0.) break;
    vec2 t = max(abs(p - text[i].xy - text[i].zw * .5) - text[i].zw * .5, 0.);
    quiet += exp(-dot(t, t) / 620.);
  }

  quiet = 1. - exp(-quiet * 1.6);

  if (dark) {
    vec3 line = 1. - exp(-max(e - 1., 0.) * mix(.2, .36, bright));
    float peak = max(line.r, max(line.g, line.b));
    vec3 c = line * mix(glow, vec3(1., .985, .94), peak * .85) * mix(.52, .82, bright);
    c += glow * halo * mix(.045, .075, bright);
    // Holds the brightest lines well below light text
    c /= 1. + quiet * 3. * max(c.r, max(c.g, c.b));
    c = min(c * shown, 1.) + (hash(gl_FragCoord.xy) - .5) / 255.;
    float a = clamp(max(c.r, max(c.g, c.b)), 0., 1.);
    color = vec4(clamp(c, 0., a), a);
  }
  else {
    vec3 lit = 1. - exp(-(e * .75 + halo * .25) * mix(.85, .95, bright));
    vec3 through = 1. - (1. - tint) * (1. - lit) * mix(.56, 1., bright) * (1. - quiet * .3);
    through = 1. - (1. - clamp(through, 0., 1.)) * shown + (hash(gl_FragCoord.xy) - .5) / 255.;
    float a = clamp(1. - min(through.r, min(through.g, through.b)), 0., 1.);
    color = vec4(clamp(through - (1. - a), 0., a), a);
  }
}`

const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

/** Size of the cells in px */
const cells = (w: Water, scale: number) => Math.min(92, Math.max(26, Math.sqrt(w.box.w * w.box.h) / 4)) * scale

/**
 * A random sea: waves of many lengths in every direction, long ones faster. Each entry holds the wave
 * vector, the phase and the slope, scaled so the curvature of the whole is 1.
 */
function sea(w: Water, seed: number, length: number) {
  const roll = dice(seed)
  const list = new Float32Array(WAVES * 4)
  let sum = 0
  for (let i = 0; i < WAVES; i++) {
    const t = (i + roll()) / WAVES
    const k = TAU / (length * Math.exp(0.75 - 1.55 * t))
    const turn = i * 2.39996 + roll() * 0.9
    const weight = Math.exp(-(((t - 0.45) / 0.36) ** 2)) * (0.75 + roll() * 0.5)
    const pace = TAU / PERIOD * Math.sqrt(k * length / TAU)
    list.set([Math.cos(turn) * k, Math.sin(turn) * k, (roll() * TAU + w.time * pace) % TAU, weight / (k * k)], i * 4)
    sum += weight * weight / 2
  }
  const even = 1 / Math.sqrt(sum)
  for (let i = 3; i < list.length; i += 4) list[i]! *= even
  return list
}

/** Most points in the sheet */
const POINTS = 34_000
/** The lighter version has a coarser sheet and white light, drawn once instead of once per colour */
const LIGHT_POINTS = 20_000

const DEPTH = 1
const STEPS = 420
const TONES = 72
/** Px per second of the ring, at scale 1 */
const PACE = 125
/** Radius of the drop in px, at scale 1 */
const DROP = 15

/** Bessel function of the first kind, order 1: the slope of a round standing wave */
function bessel(x: number) {
  if (x < 8) {
    const half = x / 2
    let term = half
    let sum = half
    for (let n = 1; n < 24; n++) sum += term *= -half * half / (n * (n + 1))
    return sum
  }
  const t = x - Math.PI * 0.75
  return Math.sqrt(2 / (Math.PI * x)) * (Math.cos(t) - 0.375 / x * Math.sin(t))
}

const swell = new Float32Array(STEPS * 4)
/** Standing waves per size of element; the oldest makes way */
const tables = new Map<string, Float32Array>()
const TABLES = 8

/**
 * Rings at their age: a small round hump, taken apart into standing waves that each keep their own time.
 * Short ones run a little ahead and die sooner, so one bright ring stays with a faint train round it.
 */
function spread(w: Water, reach: number, size: number) {
  const drop = DROP * size
  const step = 4.2 / drop / TONES
  const key = `${reach} ${size}`
  let waves = tables.get(key)
  if (!waves) {
    waves = new Float32Array(TONES * STEPS)
    for (let j = 0; j < TONES; j++) {
      const k = (j + 0.5) * step
      const share = -k * k * Math.exp(-k * k * drop * drop / 2) * step
      for (let i = 0; i < STEPS; i++) waves[j * STEPS + i] = share * bessel(k * i / (STEPS - 1) * reach)
    }
    if (tables.size >= TABLES) tables.delete(tables.keys().next().value!)
    tables.set(key, waves)
  }
  swell.fill(0)
  w.rings.forEach(({ age }, row) => {
    // Seen from above a ring thins out as it widens; the light keeps it in view a little longer
    const gain = drop * drop * (1 + age * PACE / 40) ** 0.78
    for (let j = 0; j < TONES; j++) {
      const k = (j + 0.5) * step
      const x = k * drop
      const turn = Math.cos(PACE * size * k * Math.sqrt(1 + 0.07 * x * x) * age) * Math.exp(-0.09 * x * x * age) * gain
      for (let i = 0; i < STEPS; i++) swell[row * STEPS + i]! += waves![j * STEPS + i]! * turn
    }
  })
  return swell
}

const slopes = new WeakMap<WebGL2RenderingContext, WebGLTexture>()

/** Puts the rings in a texture on unit 1 */
function upload(gl: WebGL2RenderingContext, data: Float32Array) {
  gl.activeTexture(gl.TEXTURE1)
  let texture = slopes.get(gl)
  if (!texture) {
    texture = gl.createTexture()
    slopes.set(gl, texture)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, STEPS, 4)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  }
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, STEPS, 4, gl.RED, gl.FLOAT, data)
  gl.activeTexture(gl.TEXTURE0)
}

/** Bend of the light by a ring, in px at scale 1 */
const PUSH = 760
const rings = new Float32Array(16)
const hush = new Float32Array(4)

const engine: Engine = {
  color: '#56cfe1',
  spread: 0,
  life: 5.5,
  room: (_, spread) => [spread, spread, spread, spread],
  draw({ bench, water: w, options: o, area, density, size, fades, light }) {
    const gl = bench.gl!
    const pw = Math.max(1, Math.round(area.w * density))
    const ph = Math.max(1, Math.round(area.h * density))
    if (w.plate?.w !== pw || w.plate.h !== ph) {
      w.plate?.free()
      w.plate = bench.plate(pw, ph)
    }
    const length = cells(w, o.scale)
    // Light from just outside bends inwards too
    const margin = length * 0.7
    const field = [area.x - w.box.x - margin, area.y - w.box.y - margin, area.w + margin * 2, area.h + margin * 2] as const
    const zoom = Math.min(1.3, Math.max(0.45, Math.sqrt(w.box.w * w.box.h) / 360)) * o.scale
    const reach = Math.hypot(w.box.w, w.box.h) * 2 + margin * 2
    const step = Math.max(2.4, length / (light ? 20 : 26), Math.sqrt(field[2] * field[3] / (light ? LIGHT_POINTS : POINTS)))
    const nx = Math.ceil(field[2] / step)
    const ny = Math.ceil(field[3] / step)

    const grid = (at: Record<string, WebGLUniformLocation | null>) => {
      gl.uniform4f(at.field!, ...field)
      gl.uniform1i(at.columns!, nx + 1)
      gl.uniform1f(at.rows!, ny)
    }
    if (w.rings.length) {
      upload(gl, spread(w, reach, zoom))
      rings.fill(0)
      hush.fill(0)
      w.rings.forEach((ring, i) => {
        const gone = Math.max(0, 1 - ring.age / engine.life)
        rings.set([ring.x, ring.y, ring.age * PACE * zoom, PUSH * zoom * gone ** 1.1 * Math.min(1, ring.age * 6)], i * 4)
        hush[i] = 0.93 * ease(ring.age / 0.25) * (1 - ease((ring.age - 1) / 2.6))
      })
    }
    bench.work(SLOPE, 'slope', nx, ny, (at) => {
      grid(at)
      gl.uniform4fv(at.waves!, sea(w, o.seed, length))
      gl.uniform1f(at.depth!, DEPTH + w.bright * 0.2)
      gl.uniform1i(at.swell!, 1)
      gl.uniform1i(at.drops!, w.rings.length)
      if (!w.rings.length) return
      gl.uniform4fv(at.rings!, rings)
      gl.uniform1fv(at.hush!, hush)
      gl.uniform2f(at.still!, w.box.w, w.box.h)
      gl.uniform1f(at.reach!, reach)
    })

    w.plate.open()
    const fall = bench.use(GATHER, light ? PLAIN_FALL : FALL).at
    grid(fall)
    gl.uniform4f(fall.area!, area.x - w.box.x, area.y - w.box.y, area.w, area.h)
    gl.uniform1f(fall.density!, density)
    bench.sheet(nx, ny, light ? 1 : 3)
    w.plate.close()

    const show = bench.use(SHOW).at
    gl.uniform4f(show.area!, area.x, area.y, area.w, area.h)
    gl.uniform4f(show.box!, w.box.x, w.box.y, w.box.w, w.box.h)
    gl.uniform4f(show.fades!, ...fades)
    gl.uniform4fv(show.text!, w.text)
    gl.uniform2f(show.size!, size.w, size.h)
    gl.uniform3f(show.glow!, ...w.glow)
    gl.uniform3f(show.tint!, ...w.tint)
    gl.uniform1f(show.radius!, w.box.r)
    gl.uniform1f(show.room!, o.spread)
    gl.uniform1f(show.density!, density)
    gl.uniform1f(show.level!, w.level * w.level * (3 - 2 * w.level) * o.intensity)
    gl.uniform1f(show.bright!, w.bright)
    gl.uniform1i(show.dark!, w.dark ? 1 : 0)
    bench.fill()
    return { w: pw, h: ph }
  },
  land(w, o) {
    const waves = sea(w, o.seed, cells(w, o.scale))
    return (x, y) => {
      let sx = 0
      let sy = 0
      for (let i = 0; i < waves.length; i += 4) {
        const s = waves[i + 3]! * Math.cos(waves[i]! * x + waves[i + 1]! * y + waves[i + 2]!)
        sx += waves[i]! * s
        sy += waves[i + 1]! * s
      }
      return [x + sx * DEPTH, y + sy * DEPTH, 1]
    }
  },
}

/** Sunlight through moving water, on any element. See `Caustics.vue` for a wrapper. */
export function useCaustics(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<CausticsOptions> = {},
) {
  return useCausticsStage(canvas, target, options, engine)
}
