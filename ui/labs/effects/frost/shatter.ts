import type { Shard } from './fracture'
import { BORDER, ENVIRONMENT, NOISE } from './light'
import { clamp, rand, type Ice } from './stage'

/** Floats per vertex: position in the piece and rim, normal and random, centre and velocity, spin */
export const SHARD_SIZES = [4, 4, 4, 4]

const HEAD = `#version 300 es
precision highp float;
uniform vec2 uSize, uCentre;
uniform float uBurst, uDpr, uTime, uDark, uAlpha, uK;
uniform vec4 uView, uFade;
vec4 place(vec2 p) { vec2 c = (p + uCentre) / uSize * 2. - 1.; return vec4(c.x, -c.y, 0., 1.); }
`

export const SHARD_VERTEX = `${HEAD}
in vec4 spot;
in vec4 face;
in vec4 from;
in vec4 spin;
out vec3 vNormal;
out vec3 vAt;
out float vRim;
out float vRnd;
vec3 turn(vec3 v, vec3 ax, float a) { return v * cos(a) + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1. - cos(a)); }
void main() {
  float drag = (1. - exp(-1.9 * uBurst)) / 1.9;
  vec3 ax = vec3(cos(spin.x), sin(spin.x), 0.);
  vec3 q = turn(turn(spot.xyz, vec3(0, 0, 1), spin.z * drag), ax, spin.y * drag);
  vNormal = turn(turn(face.xyz, vec3(0, 0, 1), spin.z * drag), ax, spin.y * drag);
  float s = 1. / (1. - clamp((q.z + spin.w * drag) / 380., -1., .6));
  vAt = vec3(spot.xy + from.xy, spot.z);
  vRim = spot.w;
  vRnd = face.w;
  gl_Position = place(from.xy + from.zw * drag + vec2(0., 330. * uBurst * uBurst) + q.xy * s);
}`

const INK = `
uniform vec3 uDeep, uBase, uCore;
out vec4 color;
${BORDER}
float edge() { vec2 px = gl_FragCoord.xy / uDpr; return border(vec2(px.x, uSize.y - px.y)) * uAlpha; }`

export const SHARD_FRAGMENT = `${HEAD}${INK}
in vec3 vNormal;
in vec3 vAt;
in float vRim;
in float vRnd;
${NOISE}
${ENVIRONMENT}
void main() {
  vec3 n = normalize(vNormal);
  float back = n.z < 0. ? 1. : 0.;
  // Broken ice is never quite flat
  n.xy += (vec2(noise(vAt.xy * .16 + vRnd * 9.), noise(vAt.xy * .16 + 40.)) - .5) * .22;
  n = normalize(n);
  vec3 f = n * (n.z < 0. ? -1. : 1.);
  vec3 r = 2. * f.z * f - vec3(0., 0., 1.);
  float steep = 1. - f.z;
  float fresnel = .07 + .93 * pow(steep, 2.4);
  float shine = windows(r, uTime);
  float sky = heaven(r);
  float far = pow(clamp(dot(f.xy, SUN), 0., 1.), 1.4);
  float near = pow(clamp(-dot(f.xy, SUN), 0., 1.), 1.3);
  float milk = smoothstep(.5, .85, fbm(vAt.xy * .06 / uK + vRnd * 3.));
  float veil = smoothstep(.07, 0., abs(noise(vAt.xy * vec2(.05, .09) + 11.) - .5)) * .5;
  float rim = smoothstep(.55, 1., vRim);
  float leave = 1. - smoothstep(.6 + .3 * vRnd, 1.2 + .4 * vRnd, uBurst);
  vec3 c;
  float a;
  if (uDark > .5) {
    a = .1 + .24 * milk + .2 * steep + near * .28;
    c = mix(uDeep * .5, uBase, .3 + .4 * milk) * a;
    c += uBase * (far * .6 + sky * fresnel * .6 + rim * .14) + uCore * (shine * (.5 + fresnel) + veil * .3 + pow(far, 3.) * .7 + rim * .1);
    c *= mix(1., .5, back);
    a = max(a, max(c.r, max(c.g, c.b)));
  }
  else {
    a = .16 + .16 * milk + steep * .75 + near * .35 + rim * .1;
    c = mix(mix(uBase, vec3(1), .3), uDeep, clamp(near * 1.2 + steep * .5 - far * .4 + rim * .12, 0., 1.));
    c = mix(c, vec3(1), clamp(milk * .4 + veil + pow(far, 2.) * .4, 0., .9));
    float gleam = clamp(shine * (.7 + fresnel), 0., 1.);
    a += gleam * (1. - a);
    c = mix(c, vec3(1), gleam) ;
    a *= mix(1., .6, back);
    c *= a;
  }
  a = clamp(a, 0., 1.);
  color = vec4(min(c, vec3(a)), a) * edge() * leave;
}`

export const SPARK_VERTEX = `${HEAD}
in vec4 spot;
in vec4 kind;
out float vGlow;
void main() {
  float slow = 2.2 + kind.y * 2.;
  float drag = (1. - exp(-slow * uBurst)) / slow;
  vec2 p = spot.xy + spot.zw * drag + vec2(0., (60. + 190. * kind.z) * uBurst * uBurst);
  vGlow = (1. - smoothstep(.35, .7 + .8 * kind.w, uBurst)) * (.3 + .7 * pow(.5 + .5 * sin(uBurst * (16. + 22. * kind.y) + kind.w * 30.), 4.));
  gl_PointSize = (2. + kind.z * 5.) * uDpr;
  gl_Position = vGlow > .004 ? place(p) : vec4(2., 2., 2., 1.);
}`

export const SPARK_FRAGMENT = `${HEAD}${INK}
in float vGlow;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  float r = dot(p, p);
  if (r > 1.) discard;
  float core = exp(-r * 20.);
  float a = clamp((core + exp(-r * 5.) * (1. - r) * .35) * vGlow, 0., 1.) * edge();
  vec3 c = uDark > .5 ? mix(uBase, uCore, core) : mix(uBase, uDeep, core * .6);
  color = vec4(c * a, a);
}`

/** Turns the cracked sheet, its icicles and a handful of chips into solid pieces that fly apart */
export function shatter(ice: Ice, shards: Shard[], icicles: { x: number, len: number, wide: number }[]) {
  const { hit, k } = ice
  const out: number[] = []
  const reach = Math.hypot(ice.w, ice.h) / 2
  let motion: number[] = []
  let seed = 0
  const launch = (x: number, y: number, light: number) => {
    const dx = x - hit.x
    const dy = y - hit.y
    const d = Math.hypot(dx, dy) + 0.01
    const push = (60 + 165 * Math.exp(-d / reach * 1.5)) * (0.55 + 0.45 * k) * rand(0.75, 1.3) * light
    motion = [x, y, dx / d * push + rand(-22, 22), dy / d * push * 0.9 - rand(20, 80), Math.atan2(dy, dx) + Math.PI / 2 + rand(-0.7, 0.7), rand(1.8, 5.5) * light * (Math.random() < 0.8 ? 1 : -1), rand(-2.6, 2.6), rand(-50, 170)]
    seed = Math.random()
  }
  type P = [x: number, y: number, z: number, rim: number]
  /** One flat facet, wound so that it faces away from the piece's centre */
  const facet = (...ps: P[]) => {
    const [a, b, c] = ps as [P, P, P]
    const ux = b[0] - a[0]
    const uy = b[1] - a[1]
    const uz = b[2] - a[2]
    const vx = c[0] - a[0]
    const vy = c[1] - a[1]
    const vz = c[2] - a[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz)
    if (len < 1e-6) return
    const mx = ps.reduce((s, p) => s + p[0], 0)
    const my = ps.reduce((s, p) => s + p[1], 0)
    const mz = ps.reduce((s, p) => s + p[2], 0)
    const flip = nx * mx + ny * my + nz * mz < 0 ? -1 : 1
    nx *= flip / len
    ny *= flip / len
    nz *= flip / len
    for (let i = 1; i < ps.length - 1; i++) {
      // y points down on the page, which turns the winding round
      const tri = flip > 0 ? [ps[0]!, ps[i + 1]!, ps[i]!] : [ps[0]!, ps[i]!, ps[i + 1]!]
      for (const p of tri) out.push(p[0], p[1], p[2], p[3], nx, ny, nz, seed, ...motion)
    }
  }
  /** A slab with broken bevels along its sides */
  const slab = (poly: number[], cx: number, cy: number, inner: number, thick: number) => {
    const n = poly.length / 2
    const cut = 1 - Math.min(0.5, 3.4 * k / inner)
    const top: P[] = []
    const upper: P[] = []
    const lower: P[] = []
    const bottom: P[] = []
    const tilt = rand(-0.12, 0.12)
    for (let i = 0; i < n; i++) {
      const x = (poly[i * 2]! - cx) * 0.985
      const y = (poly[i * 2 + 1]! - cy) * 0.985
      const t = thick / 2 * (1 + tilt * Math.sign(x))
      top.push([x * cut * rand(0.94, 1.02), y * cut * rand(0.94, 1.02), t, 0.2])
      upper.push([x, y, t * rand(0.2, 0.7), 1])
      lower.push([x * 0.97, y * 0.97, -t * rand(0.3, 0.7), 1])
      bottom.push([x * cut, y * cut, -t, 0.2])
    }
    facet(...top)
    facet(...bottom)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      facet(top[i]!, top[j]!, upper[j]!, upper[i]!)
      facet(upper[i]!, upper[j]!, lower[j]!, lower[i]!)
      facet(lower[i]!, lower[j]!, bottom[j]!, bottom[i]!)
    }
  }
  for (const o of shards) {
    launch(o.x, o.y, 1)
    slab(o.poly, o.x, o.y, o.inner, Math.min(11 * k, 4 * k + o.inner * 0.5))
  }
  for (const o of icicles) {
    if (o.len < 3) continue
    const y = ice.h / 2 + o.len * 0.4
    launch(o.x, y, 0.8)
    const tip: P = [0, o.len * 0.6, 0, 1]
    const ring = Array.from({ length: 6 }, (_, i): P => [Math.cos(i * 1.0472) * o.wide, -o.len * 0.4, Math.sin(i * 1.0472) * o.wide, 0.8])
    ring.forEach((p, i) => facet(p, ring[(i + 1) % 6]!, tip))
    facet(...ring)
  }
  const chips = Math.round(clamp(ice.w * ice.h / 900, 12, 34) * Math.min(1.4, ice.power))
  for (let i = 0; i < chips; i++) {
    const o = shards[Math.floor(Math.random() * shards.length)]!
    const at = Math.floor(Math.random() * o.poly.length / 2) * 2
    launch(o.poly[at]!, o.poly[at + 1]!, rand(1, 1.8))
    const size = rand(1.2, 4.4) * (0.5 + 0.5 * k)
    const n = 3 + Math.floor(Math.random() * 3)
    const poly = Array.from({ length: n }, (_, j) => [Math.cos(j / n * 6.283) * size * rand(0.6, 1.5), Math.sin(j / n * 6.283) * size * rand(0.6, 1.5)]).flat()
    slab(poly, 0, 0, size, size * 0.9)
  }
  const sparks: number[] = []
  const count = Math.round(clamp(40 + ice.w * ice.h / 420, 46, 170) * Math.min(1.4, ice.power))
  for (let i = 0; i < count; i++) {
    const o = shards[Math.floor(Math.random() * shards.length)]!
    const at = Math.floor(Math.random() * o.poly.length / 2) * 2
    const x = o.poly[at]!
    const y = o.poly[at + 1]!
    const a = Math.atan2(y - hit.y, x - hit.x) + rand(-0.7, 0.7)
    const v = rand(40, 290) * (0.5 + 0.5 * k)
    sparks.push(x, y, Math.cos(a) * v, Math.sin(a) * v - 35, 0, Math.random(), Math.random() ** 2, Math.random())
  }
  return { mesh: new Float32Array(out), sparks: new Float32Array(sparks) }
}
