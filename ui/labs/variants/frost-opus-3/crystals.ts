import { ENVIRONMENT, NOISE } from './light'
import { clamp, edgeAt, perimeter, rand, type Ice } from './stage'

/** Floats per crystal: root and size, axis and birth, looks, flight, tumble */
export const CRYSTAL_SIZES = [4, 4, 4, 4]
const STRIDE = 16

/** A six-sided needle with a point: corner, height (root, shoulder, tip), side of the facet */
export const NEEDLE = new Float32Array(Array.from({ length: 6 }, (_, i) => [
  [i, 0, -1], [i + 1, 0, 1], [i + 1, 1, 1],
  [i, 0, -1], [i + 1, 1, 1], [i, 1, -1],
  [i, 1, -1], [i + 1, 1, 1], [i, 2, 0],
]).flat(2))

export const HEAD = `#version 300 es
precision highp float;
uniform vec2 uSize, uCentre;
uniform float uBurst, uDpr, uTime, uDark, uAlpha, uK, uCover, uMelt, uCrack;
uniform vec2 uHit;
vec4 place(vec3 p) { vec2 c = (p.xy + uCentre) / uSize * 2. - 1.; return vec4(c.x, -c.y, clamp(-p.z / 200., -.95, .95), 1.); }
`

export const INK = `
uniform vec3 uDeep, uBase, uCore;
out vec4 color;
float border() { vec2 px = gl_FragCoord.xy / uDpr; vec2 m = min(px, uSize - px); return smoothstep(0., 26., min(m.x, m.y)) * uAlpha; }`

export const CRYSTAL_VERTEX = `${HEAD}
in vec3 corner;
in vec4 root;
in vec4 axis;
in vec4 look;
in vec4 fly;
out vec3 vPos;
out vec3 vSide;
flat out vec4 vLook;
float rnd(float n) { return fract(sin(n * 91.345 + look.x * 47.53) * 4375.85); }
vec3 turn(vec3 v, vec3 ax, float a) { return v * cos(a) + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1. - cos(a)); }
void main() {
  float g = clamp((uCover - axis.w) / look.z, 0., 1.);
  g = 1. - pow(1. - g, 2.2);
  float melt = smoothstep(look.x * .4, look.x * .4 + .55, uMelt);
  float len = root.z * g * (1. - melt);
  float wide = root.w * (.3 + .7 * g) * (1. - melt * .6);
  vec3 d = normalize(axis.xyz);
  vec3 u = normalize(cross(d, vec3(.13, .07, 1.)));
  vec3 v = cross(d, u);
  float i = mod(corner.x, 6.);
  float a = (i + look.x * 6. + (rnd(i) - .5) * .45) * 1.0472;
  float r = corner.y > 1.5 ? 0. : wide * (.78 + .42 * rnd(i + 7.)) * (corner.y < .5 ? (uBurst < 0. ? .82 : .3) : 1.);
  // Every edge ends at its own height, so no two points are cut alike
  float along = corner.y < .5 ? 0. : corner.y > 1.5 ? len : len * mix(.52 + .3 * rnd(i + 3.), .8, melt);
  vec3 p = d * along + (u * cos(a) + v * sin(a) * .74) * r;
  vec3 at = vec3(root.xy, 0.);
  if (uBurst >= 0.) {
    float drag = (1. - exp(-2.1 * uBurst)) / 2.1;
    vec3 mid = d * len * .5;
    p = turn(p - mid, normalize(vec3(cos(look.x * 40.), sin(look.x * 40.), .4)), fly.w * drag) + mid;
    p *= 1. / (1. - clamp(fly.z * drag / 380., -1., .6));
    at += fly.xyz * drag + vec3(0., 330. * uBurst * uBurst, 0.);
  }
  else if (uCrack > 0.) {
    float hit = smoothstep(0., .25, uCrack * 1.4 - length(root.xy - uHit) / 220.);
    at.xy += vec2(sin(uTime * 190. + look.x * 60.), cos(uTime * 170. + look.x * 90.)) * .55 * hit;
  }
  vPos = p + at;
  vSide = vec3(corner.z, corner.y > 1.5 ? 0. : 1., len > .01 ? along / len : 0.);
  vLook = vec4(look.x, look.y, g, melt);
  gl_Position = g > 0. && melt < 1. ? place(vPos) : vec4(2., 2., 2., 1.);
}`

export const CRYSTAL_FRAGMENT = `${HEAD}${INK}
in vec3 vPos;
in vec3 vSide;
flat in vec4 vLook;
${NOISE}
${ENVIRONMENT}
void main() {
  // The facet's own flat normal, from how its position changes over the screen
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)) + 1e-6);
  n *= n.z < 0. ? -1. : 1.;
  vec3 r = 2. * n.z * n - vec3(0., 0., 1.);
  float steep = 1. - n.z;
  float fresnel = .08 + .92 * pow(steep, 2.5);
  float shine = windows(r, uTime);
  float lit = clamp(dot(n, normalize(vec3(-.5, -.68, .55))), 0., 1.);
  float far = pow(clamp(dot(n.xy, SUN), 0., 1.), 2.);
  float side = abs(vSide.x) / max(vSide.y, .02);
  float ridge = smoothstep(.72, 1., side);
  float up = vSide.z;
  float haze = exp(-up * 3.2);
  float flaw = smoothstep(.62, .8, noise(vPos.xy * vec2(.35, .5) / uK + vLook.x * 20.)) * .4;
  float flash = uCrack > 0. ? exp(-pow((uCrack * 1.4 - length(vPos.xy - uHit) / 220. - .12) * 9., 2.)) : 0.;
  float leave = uBurst < 0. ? 1. : 1. - smoothstep(.55 + .3 * vLook.x, 1.1 + .5 * vLook.x, uBurst);
  float flat_ = vLook.y;
  vec3 c;
  float a;
  if (uDark > .5) {
    c = mix(uDeep * .45, uBase, .1 + .75 * lit + .25 * haze);
    c += uBase * (far * .5 + heaven(r) * fresnel * .5) + uCore * (shine * (.65 + fresnel) + smoothstep(.62, .95, lit) * .35 + ridge * (.18 + .3 * lit) + haze * .2 + flaw * .3 + flash * .8);
    a = mix(.55 + .3 * lit + .3 * haze, 1., clamp(shine + ridge * .3 + flash, 0., 1.));
    c = min(c, vec3(1.));
  }
  else {
    c = mix(uDeep, mix(uBase, vec3(1), .3), smoothstep(.0, .75, lit + far * .35 + haze * .15));
    c = mix(c, vec3(1), clamp(shine * 1.1 + smoothstep(.6, .98, lit) * .7 + flaw * .6 + flash * .7, 0., 1.));
    c = mix(c, uDeep, ridge * .3 * (1. - lit));
    a = .8 + .15 * steep;
  }
  a = clamp(a * mix(1., .62, flat_), 0., 1.) * smoothstep(0., .14, up + step(0., uBurst) + .06) * border() * leave * (1. - smoothstep(.75, 1., vLook.w));
  color = vec4(c * a, a);
}`

export const SPARK_VERTEX = `${HEAD}
in vec4 spot;
in vec4 kind;
out float vGlow;
void main() {
  float slow = 2.2 + kind.y * 2.;
  float drag = (1. - exp(-slow * uBurst)) / slow;
  vec2 p = spot.xy + spot.zw * drag + vec2(sin(uTime * 2.6 + kind.w * 40.) * 5. * uBurst, (24. + 90. * kind.z) * uBurst * uBurst);
  // Flat grains flash each time they turn their face to the light
  vGlow = (1. - smoothstep(.5, .8 + .9 * kind.w, uBurst)) * (.12 + .88 * pow(.5 + .5 * sin(uBurst * (10. + 20. * kind.y) + kind.w * 30.), 7.));
  gl_PointSize = (3. + kind.z * 7.) * uDpr;
  gl_Position = vGlow > .004 ? place(vec3(p, 0.)) : vec4(2., 2., 2., 1.);
}`

export const SPARK_FRAGMENT = `${HEAD}${INK}
in float vGlow;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  float r = dot(p, p);
  if (r > 1.) discard;
  float core = exp(-r * 24.);
  float a = clamp((core + exp(-r * 5.) * (1. - r) * .32) * vGlow, 0., 1.) * border();
  vec3 c = uDark > .5 ? mix(uBase, uCore, core) : mix(uBase, uDeep, core * .5);
  color = vec4(c * a, a);
}`

/** Sets needles along the outline: crowns standing off it in clusters and flatter ones creeping over the element */
export function growCrystals(ice: Ice): Float32Array {
  const { w, h, k, from } = ice
  const g = { w, h, r: ice.r }
  const rich = 0.55 + 0.45 * ice.power
  const around = perimeter(g)
  const phase = Math.random() * 9
  const out: number[] = []
  const lag = (x: number, y: number) => from ? Math.hypot(x - from.x, y - from.y) / Math.hypot(w, h) * 0.5 : rand(0, 0.1)
  const cluster = (s: number, x: number, y: number) => {
    const wave = 0.5 + 0.32 * Math.sin(s * 0.075 / k + phase) + 0.18 * Math.sin(s * 0.19 / k + phase * 3)
    // Corners grow the tallest crowns
    const corner = Math.max(0, 1 - Math.hypot(w / 2 - Math.abs(x), h / 2 - Math.abs(y)) / (26 * k))
    return clamp(wave ** 2 + corner * 0.55, 0, 1.15)
  }
  const add = (x: number, y: number, a: number, z: number, len: number, wide: number, born: number, flat: number) => {
    out.push(x, y, len, wide, Math.cos(a), Math.sin(a), z, born, Math.random(), flat, rand(0.24, 0.42), 0, 0, 0, 0, 0)
  }
  // Flat ones first: the crowns stand over them
  for (let s = 0; s < around; s += rand(2.6, 6) * (0.4 + 0.6 * k)) {
    const p = edgeAt(g, s)
    const c = cluster(s + 20, p.x, p.y)
    const len = (4 + 17 * c * rand(0.4, 1)) * k * rich
    add(p.x + p.nx * k, p.y + p.ny * k, Math.atan2(-p.ny, -p.nx) + rand(-0.95, 0.95), rand(0.1, 0.45), len, (0.7 + len * 0.075) * (0.5 + 0.5 * k), lag(p.x, p.y) + rand(0.08, 0.28), 1)
  }
  for (let s = 0; s < around; s += rand(1.7, 4) * (0.35 + 0.65 * k)) {
    const p = edgeAt(g, s)
    const c = cluster(s, p.x, p.y)
    const tall = Math.random() ** 0.8
    const len = (3.5 + 41 * c ** 1.3 * tall) * k * rich
    const lean = rand(-0.62, 0.62) * (1.15 - 0.4 * tall)
    const deep = rand(0, 2.6) * k
    add(p.x - p.nx * deep, p.y - p.ny * deep, Math.atan2(p.ny, p.nx) + lean, rand(0.12, 0.85), len, (0.9 + len * 0.088 * rand(0.75, 1.25)) * (0.55 + 0.45 * k), lag(p.x, p.y) + rand(0, 0.24), 0)
  }
  // The youngest is done just before the ice has closed
  let latest = 0
  for (let i = 0; i < out.length; i += STRIDE) latest = Math.max(latest, out[i + 7]! + out[i + 10]!)
  for (let i = 0; i < out.length; i += STRIDE) {
    out[i + 7] = 0.01 + out[i + 7]! / latest * 0.98
    out[i + 10] = out[i + 10]! / latest
  }
  return new Float32Array(out)
}

/** The same crystals torn loose, with splinters of the film that lay over the element */
export function tearLoose(ice: Ice, grown: Float32Array) {
  const { w, h, k, hit } = ice
  const reach = Math.hypot(w, h) / 2
  const splinters = Math.round(clamp(w * h / 340, 14, 110) * Math.min(1.4, ice.power))
  const data = new Float32Array(grown.length + splinters * STRIDE)
  data.set(grown)
  for (let i = 0; i < splinters; i++) {
    const len = (3 + 24 * Math.random() ** 3) * (0.45 + 0.55 * k)
    const a = rand(0, 6.283)
    data.set([rand(-0.5, 0.5) * w, rand(-0.5, 0.5) * h, len, (0.5 + len * rand(0.09, 0.17)) * (0.5 + 0.5 * k), Math.cos(a), Math.sin(a), rand(-0.6, 0.6), 0, Math.random(), Math.random() < 0.5 ? 1 : 0, 0.2, 0], grown.length + i * STRIDE)
  }
  for (let i = 0; i < data.length; i += STRIDE) {
    // Most of the crust is dust by now; only the larger needles stay whole
    if (i < grown.length && data[i + 2]! < 6 * k && Math.random() < 0.7) data[i + 2] = data[i + 3] = 0
    const x = data[i]!
    const y = data[i + 1]!
    const dx = x - hit.x
    const dy = y - hit.y
    const d = Math.hypot(dx, dy) + 0.01
    const own = i < grown.length ? rand(20, 110) : 0
    const push = (45 + 190 * Math.exp(-d / reach * 1.4)) * rand(0.6, 1.4) * (0.5 + 0.5 * k)
    data[i + 12] = dx / d * push + data[i + 4]! * own + rand(-18, 18)
    data[i + 13] = dy / d * push * 0.9 + data[i + 5]! * own - rand(15, 85)
    data[i + 14] = rand(-60, 170)
    data[i + 15] = rand(2.5, 11) * (Math.random() < 0.5 ? -1 : 1)
  }
  const sparks: number[] = []
  const count = Math.round(clamp(60 + w * h / 260, 70, 260) * Math.min(1.4, ice.power))
  for (let i = 0; i < count; i++) {
    const p = Math.random() < 0.5 ? edgeAt(ice, rand(0, 9999)) : { x: rand(-0.5, 0.5) * w, y: rand(-0.5, 0.5) * h }
    const a = Math.atan2(p.y - hit.y, p.x - hit.x) + rand(-0.8, 0.8)
    const v = rand(20, 260) * (0.5 + 0.5 * k)
    sparks.push(p.x, p.y, Math.cos(a) * v, Math.sin(a) * v - 35, 0, Math.random(), Math.random() ** 2, Math.random())
  }
  return { needles: data, sparks: new Float32Array(sparks) }
}

/** Tips that water can drip from: those on the sides and the underside */
export function lowTips(ice: Ice, grown: Float32Array) {
  const tips: { x: number, y: number, dx: number, dy: number, len: number, rnd: number }[] = []
  for (let i = 0; i < grown.length; i += STRIDE) {
    const dy = grown[i + 5]!
    const len = grown[i + 2]!
    const flat = grown[i + 9]!
    if (flat || grown[i + 1]! < -ice.h * 0.3 || dy < -0.3 || len < 6 * ice.k) continue
    const size = Math.hypot(1, grown[i + 6]!)
    tips.push({ x: grown[i]!, y: grown[i + 1]!, dx: grown[i + 4]! / size, dy: dy / size, len, rnd: grown[i + 8]! })
  }
  return tips
}
