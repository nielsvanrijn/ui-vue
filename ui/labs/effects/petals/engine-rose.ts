import type { MaybeRefOrGetter, Ref } from 'vue'
import { Air, around, facing, fly, loose, multiply, restPose, rotate, touch, type Loose, type Quat, type Vec } from './air'
import { HEAD, MAX_BEDS, PLACE, Pieces, plainHalo, sharedPainter, SURROUND, type Painter, type PetalLook } from './render'
import { clamp, distance, edgeAt, lerp, nearestEdge, rand, smooth, TAU, usePetalsStage, type Bed, type Engine, type Frame, type PetalsOptions, type Rgb } from './stage'

export type { PetalsBurst, PetalsOptions, PetalsOrigin, PetalsPreset } from './stage'

const NATURAL = '#f0859f'
const STAY = 5.6
const MAX_LOOSE = 220
const VERTEX = `${HEAD}
layout(location=0) in vec2 at;
layout(location=1) in vec4 iSpot;
layout(location=2) in vec4 iTurn;
layout(location=3) in vec4 iForm;
layout(location=4) in vec4 iLook;
out vec3 vNormal, vSpot;
centroid out vec2 vAt;
flat out vec4 vLook;
flat out float vSeed;
${PLACE}
// iForm: curl, cup, width, seed. iLook: colour set, kind (1 leaf, 2 petal) plus depth of tone, bareness of the base, alpha
vec3 surface(float u, float v) {
  bool leaf = iLook.y < 1.5;
  float w = leaf ? pow(sin(3.1416 * pow(v, .74)), .8) : pow(v, .52) * (1. - .34 * pow(v, 5.));
  float x = u * iForm.z * w;
  float a = abs(u);
  float y = leaf ? v : v * (1. - .24 * pow(a, 2.2) * v);
  float c = iForm.x + (iForm.x < 0. ? -.001 : .001);
  vec3 p = vec3(x, sin(c * y) / c, (1. - cos(c * y)) / c);
  float wave = leaf ? .025 * sin(v * 19. + iForm.w) * a : .045 * sin(u * 4. + iForm.w) * v * v * a + .03 * sin(v * 6. + u * 2. + iForm.w * 2.) * a;
  // A rose petal rolls its rim back
  if (!leaf) wave -= .16 * clamp(1.5 - iForm.x, 0., 1.) * smoothstep(.62, 1., v) * (.6 + .4 * a);
  p += vec3(0., -sin(c * y), cos(c * y)) * (iForm.y * x * x + wave);
  p.y -= .5;
  return p;
}
void main() {
  float e = .02, u = at.x, v = max(at.y, .001);
  vec3 p = surface(u, v);
  vec3 du = surface(u + e, v) - surface(u - e, v);
  vec3 dv = surface(u, v + e) - surface(u, max(v - e, .001));
  vNormal = turn(iTurn, normalize(cross(du, dv) + vec3(0., 0., 1e-5)));
  vSpot = iSpot.xyz + turn(iTurn, p * iSpot.w);
  vAt = vec2(u, v);
  vLook = iLook;
  vSeed = iForm.w;
  gl_Position = place(vSpot);
}`

const FRAGMENT = `${HEAD}${SURROUND}
in vec3 vNormal, vSpot;
centroid in vec2 vAt;
flat in vec4 vLook;
flat in float vSeed;
uniform vec3 uPale[${MAX_BEDS}], uBase[${MAX_BEDS}], uDeep[${MAX_BEDS}];
uniform float uLayer;
void main() {
  // Pieces well in front of or behind the focus go to the blurred layers, with a soft hand-over
  float far = smoothstep(-34., -58., vSpot.z), near = smoothstep(46., 78., vSpot.z);
  float share = uLayer > 1. ? 1. : uLayer == 0. ? 1. - max(far, near) : uLayer < 0. ? far : near;
  float alpha = shown(here(), vSpot.z) * vLook.w * share;
  if (alpha < .004) discard;
  int set = int(vLook.x);
  bool leaf = vLook.y < 1.5;
  float tone = leaf ? 0. : fract(vLook.y);
  vec3 pale = uPale[set], base = uBase[set], deep = uDeep[set];
  vec3 n = normalize(vNormal);
  float outer = step(n.z, 0.);
  n *= 1. - 2. * outer;
  float a = abs(vAt.x), v = vAt.y;

  // Veins fan out from the base and fade where they would be finer than a pixel
  float f = leaf ? v * 9. - a * 3.6 : vAt.x * (5.5 + sin(vSeed) * .6) + sin(v * 5. + vSeed) * .12;
  float fine = fwidth(f);
  float vein = smoothstep(.34, .5, abs(fract(f) - .5)) * smoothstep(.55, .18, fine);
  float mid = exp(-a * (leaf ? 16. : 9.)) * (leaf ? 1. : smoothstep(.9, .1, v) * .6);
  vein = max(vein * smoothstep(1., .35, v) * (leaf ? .5 : .75), mid);

  vec3 albedo, through;
  if (leaf) {
    vec3 young = mix(vec3(.24, .36, .17), vec3(.40, .52, .22), .5 + .5 * sin(vSeed * 3.));
    young = mix(young, vec3(.52, .28, .20), .55 * smoothstep(.4, 1., sin(vSeed * 7.)) + .3 * smoothstep(.75, 1., a));
    albedo = mix(young, young * 1.35, vein * .6) * (1. - .12 * outer);
    through = vec3(.62, .66, .20);
  }
  else {
    float heart = smoothstep(.62, .0, v);
    albedo = mix(pale, base, clamp(.30 + .5 * heart + .75 * tone - .22 * smoothstep(.7, 1., v) - .16 * outer + .08 * sin(vSeed * 5.), 0., 1.));
    albedo = mix(albedo, deep, heart * heart * mix(.45, .15, vLook.z) + vein * .08 + tone * .3);
    through = mix(base, deep, .25 + .3 * vein + .3 * heart * (1. - vLook.z * .7));
    through *= 1. + .2 * uDark;
  }
  float key = max((dot(n, KEY) + .3) / 1.3, 0.);
  float sky = .5 - .5 * n.y;
  float back = pow(max(dot(-n, SUN), 0.), 1.5);
  float thin = leaf ? .5 : mix(.62, 1., smoothstep(.0, .75, v)) * (1. - .3 * vein);
  float deepIn = leaf ? 1. : mix(smoothstep(.0, .95, v), 1., vLook.z);
  vec3 cool = mix(vec3(.80, .82, .95), vec3(.92, .94, 1.04), 1. - uDark);
  vec3 lit = albedo * (cool * (mix(.46, .32, uDark) + .32 * sky) + vec3(1.06, 1., .93) * key * mix(leaf ? .52 : .40, .62, uDark)) * mix(vec3(1.), deepIn * vec3(1.) + (1. - deepIn) * vec3(.60, .36, .42), leaf ? .6 : .9);
  lit += through * (back * .4 + mix(.10, .05, uDark)) * thin * mix(.55, 1., deepIn);
  // A satin sheen, brightest where the surface turns away
  float rim = pow(1. - n.z, 3.);
  float gloss = pow(max(dot(n, normalize(KEY + vec3(0., 0., 1.))), 0.), leaf ? 26. : 14.);
  lit += mix(pale, vec3(1.), .5) * (rim * (.10 + .20 * sky) + gloss * (leaf ? .22 : mix(.03, .10, uDark))) * deepIn;
  // The cut edge catches the light, which gives the petal its thickness
  float lip = max(smoothstep(1. - 2.2 * fwidth(vAt.x) , 1., a), smoothstep(1. - 2.2 * fwidth(v), 1., v));
  lit = mix(lit, lit * .84 + .16 * (outer > .5 ? through : vec3(1.)), lip * (leaf ? .3 : .75));
  // Distance greys what is far away a little
  lit = mix(lit, mix(base, vec3(uDark > .5 ? .12 : .95), .55), .3 * smoothstep(0., -90., vSpot.z));
  color = vec4(clamp(lit, 0., 1.) * tucked(here(), vSpot.z) * alpha, alpha);
}`

const LOOK: PetalLook = { name: 'rose', vertex: VERTEX, fragment: FRAGMENT }

/** Shadows on a dark and on a light element */
const NIGHT: Rgb = { r: 8, g: 6, b: 12 }
const DAY: Rgb = { r: 140, g: 88, b: 114 }
const LEAF = 1
const ROSE = 2

/** One stem along half of the outline */
interface Shoot {
  length: number
  thick: number
  /** Share of the growth at which it starts */
  late: number
  /** x, y, z every `gap` px, from the element's centre */
  spots: Float32Array
  gap: number
}

interface Petal { angle: number, tilt: number, shut: number, curl: number, cup: number, wide: number, size: number, tone: number, seed: number, leaves: number, gone: boolean }

/** A leaf of three or a rose, on a shoot */
interface Growth {
  shoot: Shoot
  /** Place along the shoot */
  at: number
  kind: 'leaf' | 'rose' | 'curl'
  size: number
  turn: Quat
  /** Offset from the stem */
  x: number
  y: number
  z: number
  /** How far it has unfolded, 0–1, and how fast */
  open: number
  pace: number
  full: number
  petals: Petal[]
  /** Share of petals still on */
  left: number
  leaves: number
  gone: boolean
  sway: number
  swing: number
  limp: number
  seed: number
}

interface Vine {
  bed: Bed
  shoots: Shoot[]
  growths: Growth[]
  /** Grown length as a share, and the seconds a full one takes */
  grown: number
  time: number
  state: 'grow' | 'close' | 'shed'
  age: number
  /** Seconds the stems stay after the state changed */
  wait: number
  until: number
  hurry: number
}

function createRose(): Engine {
  let own: Painter | undefined
  let vines: Vine[] = []
  let flying: Loose[] = []
  let moving = false
  let due = Infinity
  const pieces = new Pieces()
  const air = new Air()
  const swayed: Quat = [0, 0, 0, 1]
  const petalTurn: Quat = [0, 0, 0, 1]
  const part: Quat = [0, 0, 0, 1]
  const spot: Vec = [0, 0, 0]
  const tip: Vec = [0, 0, 0]
  const mid: Vec = [0, 0, 0]
  const stem: Vec = [0, 0, 0]

  function paint() {
    if (own?.lost) {
      own.leave()
      own = undefined
    }
    if (!own) {
      own = sharedPainter()
      own.users++
    }
    return own
  }

  /** Winds a stem round the edge the way it would climb a rail: in front, over it, and back behind */
  function wind(bed: Bed, from: number, way: 1 | -1, length: number, thick: number, late: number, phase: number): Shoot {
    const gap = (bed.lite ? 7 : 5) * bed.k
    const n = Math.max(2, Math.ceil(length / gap) + 1)
    const spots = new Float32Array(n * 3)
    const turn = 74 * bed.k
    for (let i = 0; i < n; i++) {
      const d = i * gap
      const e = edgeAt(bed, from + way * d)
      const a = phase + d / turn * TAU * (1 + 0.12 * Math.sin(d * 0.013 + phase * 3))
      const out = (1.5 + 5.2 * Math.sin(a)) * bed.k
      spots[i * 3] = e.x + e.nx * out
      spots[i * 3 + 1] = e.y + e.ny * out
      spots[i * 3 + 2] = Math.cos(a) * 7 * bed.k + 0.5
    }
    return { length, thick, late, spots, gap }
  }

  function along(out: Vec, s: Shoot, d: number) {
    const { spots } = s
    const t = clamp(d / s.gap, 0, spots.length / 3 - 1.001)
    const i = (t | 0) * 3
    const f = t % 1
    for (let k = 0; k < 3; k++) out[k] = lerp(spots[i + k]!, spots[i + 3 + k]!, f)
    return out
  }

  function outward(bed: Bed, p: Vec) {
    const e = edgeAt(bed, nearestEdge(bed, { x: p[0], y: p[1] }))
    return e
  }

  function rose(size: number, bud: boolean, lite: boolean): Petal[] {
    const n = bud ? 7 : lite ? 12 : size > 13 ? 19 : 14
    return Array.from({ length: n }, (_, i): Petal => {
      // 0 on the outside, 1 in the heart
      const q = i / (n - 1)
      return {
        angle: i * 2.39996 + rand(-0.12, 0.12),
        tilt: lerp(0.1, 1.28, q ** 0.8) + rand(-0.08, 0.08),
        shut: lerp(0.82, 1.2, q),
        curl: lerp(0.15, 1.5, q) + rand(-0.12, 0.12),
        cup: lerp(0.5, 1.9, q),
        // Fewer petals are wider, so they still close the flower
        wide: (lerp(0.68, 0.6, q) + rand(-0.03, 0.03)) * (lite && !bud ? 1.12 : 1),
        size: lerp(1.02, 0.5, q ** 0.9) * rand(0.95, 1.05),
        tone: clamp(q * 0.8 + rand(-0.06, 0.1), 0, 0.95),
        seed: rand(0, TAU), leaves: 0, gone: false,
      }
    })
  }

  function growth(bed: Bed, shoot: Shoot, at: number, kind: Growth['kind'], size: number, bud = false): Growth {
    const p = along(stem, shoot, at)
    const e = outward(bed, p)
    const side = Math.random() < 0.5 ? -1 : 1
    const g: Growth = {
      shoot, at, kind, size, turn: [0, 0, 0, 1], x: 0, y: 0, z: 0, open: 0, pace: kind === 'rose' ? rand(1.25, 1.7) : rand(0.6, 0.95), full: 1, petals: [], left: 1, leaves: 0, gone: false,
      sway: 0, swing: 0, limp: rand(0.7, 1.3), seed: rand(0, TAU),
    }
    if (kind === 'rose') {
      const out = size * (bud ? rand(0.5, 0.8) : rand(0.22, 0.42))
      g.x = e.nx * out
      g.y = e.ny * out - size * 0.06
      g.z = size * (bud ? 0.3 : 0.42) - Math.min(p[2], 0)
      facing(g.turn, e.nx * 0.5 + rand(-0.3, 0.3), e.ny * 0.42 + rand(-0.4, 0.05), 1)
      multiply(g.turn, g.turn, around(part, 0, 0, 1, rand(0, TAU)))
      g.petals = rose(size, bud, bed.lite)
      g.full = bud ? rand(0.12, 0.3) : rand(0.88, 1)
    }
    else {
      // The leaf points outward and along the stem, its face to the light
      const lx = e.nx + -e.ny * side * rand(0.4, 1.1)
      const ly = e.ny + e.nx * side * rand(0.4, 1.1) - 0.12
      facing(g.turn, rand(-0.35, 0.35), rand(-0.6, 0), 1)
      multiply(g.turn, g.turn, around(part, 0, 0, 1, Math.atan2(ly, lx) - Math.PI / 2))
      g.limp *= side
    }
    return g
  }

  function plant(bed: Bed, hurry = 1) {
    const from = nearestEdge(bed, bed.from)
    const shoots: Shoot[] = []
    const growths: Growth[] = []
    const { k, round, power } = bed
    const phase = rand(0, TAU)
    for (const way of [1, -1] as const) {
      const half = round / 2 * (way > 0 ? 1.04 : 0.98)
      const main = wind(bed, from, way, half, 1.55 * k, 0, way > 0 ? phase : phase + 0.6)
      const side = wind(bed, from + way * 9 * k, way, half * rand(0.62, 0.86), 1.05 * k, 0.12, phase + Math.PI + rand(-0.4, 0.4))
      shoots.push(main, side)
      const step = 104 * k / (0.45 + 0.55 * power)
      for (let d = step * (way > 0 ? rand(0.12, 0.3) : rand(0.5, 0.75)); d < half - 6; d += step * rand(0.72, 1.25)) {
        const s = 19.5 * k * rand(0.78, 1.12)
        growths.push(growth(bed, main, d, 'rose', s))
        if (Math.random() < 0.55) growths.push(growth(bed, main, Math.min(half - 2, d + s * rand(1.15, 1.6)), 'rose', s * rand(0.5, 0.62), true))
        for (const o of [-1, 1]) if (Math.random() < 0.8) growths.push(growth(bed, main, clamp(d + o * s * rand(0.55, 1), 2, half), 'leaf', 13.5 * k * rand(0.85, 1.2)))
      }
      for (const shoot of [main, side]) {
        for (let d = rand(12, 30) * k; d < shoot.length; d += rand(24, 46) * k * (bed.lite ? 1.35 : 1)) {
          growths.push(growth(bed, shoot, d, Math.random() < 0.84 || k < 0.7 ? 'leaf' : 'curl', 12 * k * rand(0.75, 1.2)))
        }
      }
    }
    vines.push({ bed, shoots, growths, grown: 0, time: (0.75 + round / 620) * hurry, state: 'grow', age: 0, wait: 0, until: 0, hurry })
  }

  const mine = (bed: Bed) => vines.filter(v => v.bed === bed && v.state !== 'shed')
  const tint = (bed: Bed) => bed.ink.dark ? NIGHT : DAY

  function put(bed: number, pos: Vec, turn: Quat, size: number, curl: number, cup: number, wide: number, seed: number, kind: number, bare: number, alpha: number) {
    const o = pieces.petals.next()
    const d = pieces.petals.data
    d[o] = pos[0]
    d[o + 1] = pos[1]
    d[o + 2] = pos[2]
    d[o + 3] = size
    d[o + 4] = turn[0]
    d[o + 5] = turn[1]
    d[o + 6] = turn[2]
    d[o + 7] = turn[3]
    d[o + 8] = curl
    d[o + 9] = cup
    d[o + 10] = wide
    d[o + 11] = seed
    d[o + 12] = bed
    d[o + 13] = kind
    d[o + 14] = bare
    d[o + 15] = alpha
  }

  function free(bed: Bed, pos: Vec, turn: Quat, size: number, kind: number, more: Partial<Loose>) {
    if (flying.length >= MAX_LOOSE) return
    const p = loose(bed, [pos[0], pos[1], Math.max(pos[2], 3)], [...turn], size, { kind, slow: rand(40, 56), lands: Math.random() < 0.3, ...more })
    air.sample(pos[0], pos[1], pos[2])
    p.vel = [air.x * 0.35, air.y * 0.35 - rand(6, 30), rand(-10, 24)]
    // A few come close to the eye, some fall behind
    const roll = Math.random()
    if (roll < 0.1) p.vel[2] += rand(60, 110)
    else if (roll < 0.32) p.vel[2] -= rand(40, 90)
    flying.push(p)
  }

  /** Moves and draws the stems and what grows on them; true while anything changes */
  function show(v: Vine, index: number, dt: number) {
    const { bed } = v
    const { ink, alpha } = bed
    v.age += dt
    let changing = false
    const before = v.grown
    if (v.state === 'grow') v.grown = Math.min(1, v.grown + dt / v.time)
    else if (v.age > v.wait) v.grown = Math.max(0, v.grown - dt / (v.time / v.hurry * 0.95))
    else changing = true
    if (v.grown !== before) changing = true
    if (!v.grown) return changing
    const pace = v.state === 'grow' ? 1 - (1 - v.grown) ** 1.35 : v.grown

    for (const s of v.shoots) {
      const reach = s.length * clamp((pace - s.late) / (1 - s.late))
      const n = s.spots.length / 3
      if (reach <= 1) continue
      along(stem, s, 0)
      let px = bed.x + stem[0]
      let py = bed.y + stem[1]
      let pz = stem[2]
      let pr = s.thick
      for (let i = 1; i < n; i++) {
        const d = Math.min(i * s.gap, reach)
        along(stem, s, d)
        const x = bed.x + stem[0]
        const y = bed.y + stem[1]
        const z = stem[2]
        // Slim and fresh at the tip, sturdier and browner further down
        const fresh = 1 - smooth(0, 90 * bed.k, reach - d)
        const r = s.thick * (0.28 + 0.72 * smooth(0, 46 * bed.k, reach - d))
        const old = 1 - d / s.length
        pieces.strand(px, py, pz, pr, x, y, z, r, lerp(0.36 + 0.08 * old, 0.52, fresh), lerp(0.40 - 0.06 * old, 0.60, fresh), lerp(0.21, 0.26, fresh), alpha)
        if (i % 2 === 0 && z > 1) pieces.shade(x + 1 + z * 0.25, y + 1.5 + z * 0.45, x - px, y - py, r * 1.5, 0.8, false, tint(bed), (ink.dark ? 0.5 : 0.24) * alpha)
        px = x
        py = y
        pz = z
        pr = r
        if (d >= reach) break
      }
    }

    for (const g of v.growths) {
      if (g.gone && g.kind !== 'rose') continue
      const reach = g.shoot.length * clamp((pace - g.shoot.late) / (1 - g.shoot.late))
      const was = g.open
      const wants = v.state === 'close' || (v.state === 'shed' && g.left < 0.05) ? 0 : reach > g.at + 3 ? 1 : v.state === 'grow' ? g.open : 0
      g.open = clamp(g.open + clamp(wants - g.open, -dt / (g.kind === 'rose' ? 0.75 : 0.42), dt / (g.pace * v.hurry)))
      if (g.open !== was) changing = true
      if (!g.open) continue
      along(stem, g.shoot, Math.min(g.at, reach))
      const x = bed.x + stem[0] + g.x
      const y = bed.y + stem[1] + g.y
      air.sample(x, y, 0)
      g.swing += ((clamp(air.x / 150, -1, 1) * 0.5 * Math.abs(g.limp) - g.sway) * 44 - g.swing * 5) * dt
      g.sway += g.swing * dt
      if (!air.speed && Math.abs(g.sway) < 0.004 && Math.abs(g.swing) < 0.02) g.sway = g.swing = 0
      if (g.sway) changing = true
      if (g.kind === 'rose') {
        if (blossom(v, g, x, y, stem[2] + g.z, index)) changing = true
      }
      else if (g.kind === 'curl') curl(g, x, y, stem[2], alpha)
      else leaf(v, g, x, y, stem[2], index)
    }
    return changing
  }

  /** A tendril that rolls itself up as it grows */
  function curl(g: Growth, x: number, y: number, z: number, alpha: number) {
    let px = x
    let py = y
    const a = rotate(tip, g.turn, 0, 1, 0)
    let heading = Math.atan2(a[1], a[0]) + g.sway * 0.5
    const way = Math.sign(g.limp)
    for (let i = 0; i < 20; i++) {
      const t = i / 19
      if (t > g.open) break
      heading += way * (0.04 + 0.62 * t * t * g.open)
      const l = g.size * 0.2 * (1 - 0.62 * t)
      const nx = px + Math.cos(heading) * l
      const ny = py + Math.sin(heading) * l
      pieces.strand(px, py, z + t * 3, g.size * 0.036 * (1 - 0.5 * t), nx, ny, z + t * 3, g.size * 0.036 * (1 - 0.5 * t), 0.5, 0.6, 0.28, alpha)
      px = nx
      py = ny
    }
  }

  /** Three leaflets on a stalk, folded along the stem at first */
  function leaf(v: Vine, g: Growth, x: number, y: number, z: number, index: number) {
    const { bed } = v
    const { alpha } = bed
    const t = smooth(0, 1, g.open)
    const s = g.size * (0.25 + 0.75 * t)
    multiply(swayed, around(part, 0.4, 0.9, 0.25, g.sway * 1.1 + (1 - t) * 0.9 * Math.sign(g.limp)), g.turn)
    if (v.state === 'shed' && g.leaves && v.age > g.leaves) {
      g.gone = true
      rotate(spot, swayed, 0, s * 0.8, 0)
      free(bed, [x + spot[0], y + spot[1], z + spot[2]], swayed, s, LEAF, { curl: 0.35, cup: 0.35, wide: 0.36, seed: g.seed, slow: rand(48, 60) })
      return
    }
    const a = rotate(tip, swayed, 0, s * 0.62, s * 0.06)
    const ex = x + a[0]
    const ey = y + a[1]
    const ez = z + a[2]
    pieces.strand(x, y, z, s * 0.05, ex, ey, ez, s * 0.035, 0.45, 0.45, 0.24, alpha)
    for (let i = 0; i < 3; i++) {
      const angle = (i === 0 ? 0 : i === 1 ? 0.95 : -0.95) * t
      const size = s * (i === 0 ? 1.12 : 0.86)
      const root = i === 0 ? 1 : 0.62
      multiply(petalTurn, swayed, around(part, 0, 0, 1, angle))
      multiply(petalTurn, petalTurn, around(part, 1, 0, 0, lerp(0.5, -0.06 + 0.12 * Math.sin(g.seed + i), t)))
      rotate(spot, petalTurn, 0, size * 0.5, 0)
      spot[0] += x + a[0] * root
      spot[1] += y + a[1] * root
      spot[2] += z + a[2] * root + i * 0.3
      put(index, spot, petalTurn, size, 0.45 + 0.2 * Math.sin(g.seed * 2 + i), lerp(2.2, 0.7, t), 0.37, g.seed + i * 0.15, LEAF, 1, alpha)
      if (z > -2) pieces.shade(spot[0] + 1.5, spot[1] + 3, spot[0] - x - a[0] * root, spot[1] - y - a[1] * root, size * 0.3 * t, 0.7, false, tint(bed), (bed.ink.dark ? 0.4 : 0.17) * t * alpha)
    }
  }

  /** Draws a rose petal by petal; true while it is coming apart */
  function blossom(v: Vine, g: Growth, x: number, y: number, z: number, index: number) {
    const { bed } = v
    const { ink, alpha } = bed
    const swell = smooth(0, 0.5, g.open)
    const open = g.full * smooth(0.2, 1, g.open)
    const size = g.size * (0.22 + 0.78 * swell) * smooth(0, 0.1, g.open)
    multiply(swayed, around(part, 0.25, 0.97, 0, g.sway * 0.8), g.turn)
    const px = x + g.sway * g.size * 0.35
    const l = size * (0.55 + 0.45 * open)
    pieces.shade(px + 1.5, y + 2.5 + size * 0.16, l * 0.95, 0, l * 0.9, 0.7, false, tint(bed), (ink.dark ? 0.5 : 0.3) * swell * g.left * alpha)
    if (ink.dark && !bed.lite && g.full > 0.5) pieces.shade(px, y, size * 1.7, 0, size * 1.7, 1, true, ink.base, 0.1 * open * g.left * alpha)
    // Stalk, hip and sepals
    const down = rotate(tip, swayed, 0, 0, -1)
    pieces.strand(px, y, z - size * 0.1, size * 0.13, px + down[0] * size * 0.3, y + down[1] * size * 0.3, z - size * 0.28, size * 0.08, 0.40, 0.46, 0.22, alpha)
    pieces.strand(px + down[0] * size * 0.3, y + down[1] * size * 0.3, z - size * 0.28, size * 0.06, x - g.x, y - g.y, z - g.z, size * 0.05, 0.42, 0.46, 0.24, alpha)
    const sepals = bed.lite ? 3 : 5
    for (let i = 0; i < sepals; i++) {
      multiply(petalTurn, swayed, around(part, 0, 0, 1, i / sepals * TAU + 0.3))
      multiply(petalTurn, petalTurn, around(part, 1, 0, 0, lerp(1.15, -0.3, open)))
      const s = size * lerp(0.72, 0.62, open)
      rotate(spot, petalTurn, 0, s * 0.5, -size * 0.04)
      put(index, [px + spot[0], y + spot[1], z + spot[2] - size * 0.08], petalTurn, s, lerp(0.9, -0.4, open), 0.8, 0.2, g.seed, LEAF, 1, alpha)
    }
    let on = 0
    for (const p of g.petals) {
      if (p.gone) continue
      multiply(petalTurn, swayed, around(part, 0, 0, 1, p.angle + (1 - open) * 0.7))
      multiply(petalTurn, petalTurn, around(part, 1, 0, 0, lerp(p.shut, p.tilt, open)))
      const s = size * lerp(0.86, p.size, open)
      const curlNow = lerp(1.9, p.curl, open)
      const cup = lerp(1.35, p.cup, open)
      rotate(spot, petalTurn, 0, s * 0.5 + size * 0.03, 0)
      spot[0] += px
      spot[1] += y
      spot[2] += z
      if (v.state === 'shed' && v.age > p.leaves) {
        p.gone = true
        free(bed, spot, petalTurn, Math.max(s, size * 0.62), ROSE + p.tone * 0.5, { curl: clamp(curlNow, 0.35, 0.9), cup: clamp(cup, 0.4, 0.8), wide: p.wide * 0.94, seed: p.seed })
        g.swing += rand(-0.7, 0.7)
        continue
      }
      on++
      put(index, spot, petalTurn, s, curlNow, cup, p.wide, p.seed, ROSE + lerp(0.5, p.tone, open), 0, alpha)
    }
    g.left = on / g.petals.length
    return v.state === 'shed' && on > 0
  }

  /** Moves one loose piece and draws it; false when it is gone */
  function sail(p: Loose, index: number, f: Frame) {
    const { bed, pos, rest } = p
    p.age += f.dt
    let still = false
    if (rest) {
      const t = f.time - rest.since
      const settle = 1 - Math.exp(-f.dt * 9)
      const rock = Math.exp(-t * 3) * Math.sin(t * 10) * 0.28
      multiply(petalTurn, around(part, 0, 0, 1, rock), rest.pose)
      for (let i = 0; i < 4; i++) p.turn[i]! += (petalTurn[i]! - p.turn[i]!) * settle
      const l = Math.hypot(...p.turn) || 1
      for (let i = 0; i < 4; i++) p.turn[i]! /= l
      pos[0] += (bed.x + rest.x - pos[0]) * settle
      pos[1] += (bed.y - bed.h / 2 + rest.y - pos[1]) * settle
      pos[2] += (rest.z - pos[2]) * settle
      still = t > 1.7
      if (f.time > rest.until || air.speed > 70) {
        p.rest = undefined
        p.lands = false
        p.aim = undefined
        p.age = 0
        p.life = rand(2.6, 4)
        p.vel = [rand(6, 20), rand(-46, -30), rand(4, 20)]
        p.spin = [rand(-4, 4), rand(-4, 4), rand(-2, 2)]
        air.gust(44, 1.6)
        still = false
      }
    }
    else {
      if (p.aim !== undefined) {
        // Nudged home against its own gliding, just enough to come down on the edge
        p.vel[0] += clamp((bed.x + p.aim - pos[0]) * 9 - p.vel[0] * 3, -260, 260) * f.dt
        p.vel[2] += clamp((6 - pos[2]) * 9 - p.vel[2] * 3, -260, 260) * f.dt
      }
      fly(p, air, f.dt)
      if (touch(p)) {
        const until = f.time + (p.aim === undefined ? rand(2.5, 5) : rand(6, 9))
        p.rest = { x: clamp(pos[0] - bed.x, -bed.w / 2 + bed.r * 0.7, bed.w / 2 - bed.r * 0.7), y: -p.size * 0.12, z: p.size * rand(0.2, 0.4), pose: restPose(p), since: f.time, until }
      }
    }
    const fade = p.rest ? 1 : 1 - smooth(p.life - 1, p.life, p.age)
    if (fade <= 0 || pos[0] < -30 || pos[0] > f.w + 30 || pos[1] > f.h + 30 || pos[1] < -60 || pos[2] > 230) return false
    const alpha = fade * bed.alpha * smooth(0, 0.25, p.stray || p.aim !== undefined ? p.age : 1) * (1 - smooth(130, 220, pos[2]))
    put(index, pos, p.turn, p.size, p.curl, p.cup, p.wide, p.seed, p.kind, 1, alpha)
    if (pos[2] > -4 && distance(bed, pos[0], pos[1]) < 14) {
      const z = Math.max(pos[2], 0)
      const a = rotate(tip, p.turn, 0, p.size * 0.5, 0)
      const n = rotate(mid, p.turn, 0, 0, 1)
      const flat = Math.hypot(a[0], a[1]) < p.size * 0.16
      pieces.shade(pos[0] + 1 + z * 0.2, pos[1] + 1.5 + z * 0.42, flat ? p.size * 0.16 : a[0], flat ? 0 : a[1], p.size * p.wide * (0.3 + 0.7 * Math.abs(n[2])), clamp(0.45 + z * 0.02, 0, 1), false, tint(bed), (bed.ink.dark ? 0.55 : 0.28) * alpha / (1 + z * 0.045))
    }
    if (still) due = Math.min(due, p.rest!.until)
    else moving = true
    return true
  }

  /** A single petal, now and then a leaf */
  function piece(bed: Bed, pos: Vec, more: Partial<Loose>) {
    const green = Math.random() < 0.16
    const size = (green ? 15 : 18) * bed.k * rand(0.85, 1.12)
    const turn = facing([0, 0, 0, 1], rand(-0.7, 0.7), rand(-1, 0.4), rand(0.3, 1))
    const p = loose(bed, pos, turn, size, { kind: green ? LEAF : ROSE + rand(0, 0.45), wide: green ? 0.37 : 0.62, cup: rand(0.4, 0.75), curl: rand(0.4, 0.8), slow: rand(36, 48), ...more })
    flying.push(p)
    return p
  }

  /** Spots on the top edge: a loose heap on one side, a straggler or two on the other */
  function places(bed: Bed) {
    const n = Math.round(clamp(bed.w / (46 * bed.k) * (0.5 + 0.5 * bed.power), 2, 8))
    const reach = bed.w / 2 - Math.max(bed.r * 0.8, 6)
    const heap = rand(0.3, 0.7) * (Math.random() < 0.5 ? -reach : reach)
    return Array.from({ length: n }, (_, i) => i < n * 0.6
      ? clamp(heap + (i - n * 0.3 + rand(0.1, 0.9)) * 19 * bed.k, -reach, reach)
      : clamp(-heap * rand(0, 1.4) + rand(-12, 12), -reach, reach))
  }

  return {
    color: NATURAL,
    bloom(bed) {
      const there = mine(bed)
      for (const v of there) Object.assign(v, { state: 'grow', age: 0, until: 0 })
      if (!there.length) plant(bed)
      air.gust(18, 1.4)
    },
    scatter(bed) {
      let there = mine(bed)
      const bare = !there.length
      if (bare) {
        plant(bed, 0.45)
        there = mine(bed)
      }
      for (const v of there) {
        v.state = bare ? 'grow' : 'shed'
        // A bare element has to flower before it can be taken apart
        if (bare) v.until = -1
        else shed(v)
      }
      if (!bare) air.gust(120, 1.9)
    },
    settle(bed) {
      places(bed).forEach((x, i) => {
        const p = piece(bed, [bed.x + x + rand(-34, 10), bed.y - bed.h / 2 - rand(62, 100) - i % 3 * rand(10, 30), rand(0, 9)], { lands: true, aim: x, life: 9 })
        p.vel = [rand(4, 20), rand(16, 30), 0]
      })
      air.gust(12, 1)
    },
    retreat(bed) {
      for (const v of mine(bed)) Object.assign(v, { state: 'close', age: 0, wait: 0.55 })
    },
    drift(bed) {
      if (flying.length > 40) return
      const high = Math.random() < 0.62
      const y = high ? bed.y - bed.h / 2 - rand(14, 58) : bed.y + rand(-0.3, 0.5) * bed.h
      const p = piece(bed, [bed.x - bed.w / 2 - rand(56, 84), y, high ? rand(-6, 24) : -rand(8, 30)], { stray: true, lands: high && Math.random() < 0.5, life: 7 })
      p.vel = [rand(26, 44), rand(-6, 10), rand(-4, 8)]
      air.gust(rand(42, 60), 3)
    },
    fit(bed) {
      // The stems follow the new outline; what already opened stays open
      for (const v of mine(bed)) {
        const { grown, state, until, age } = v
        vines.splice(vines.indexOf(v), 1)
        plant(bed)
        const fresh = vines.at(-1)!
        Object.assign(fresh, { grown, state, until, age })
        for (const g of fresh.growths) g.open = grown === 1 ? 1 : 0
      }
    },
    pose(bed, preset) {
      if (preset !== 'settle') {
        plant(bed)
        const v = vines.at(-1)!
        v.grown = 1
        for (const g of v.growths) g.open = 1
        return
      }
      for (const x of places(bed)) {
        const p = piece(bed, [0, 0, 0], { lands: true, aim: x })
        p.turn = restPose(p)
        p.pos = [bed.x + x, bed.y - bed.h / 2 - p.size * 0.12, p.size * 0.3]
        p.rest = { x, y: -p.size * 0.12, z: p.size * 0.3, pose: p.turn, since: -1000, until: Infinity }
        p.age = 1
      }
    },
    wipe(bed) {
      vines = vines.filter(v => v.bed !== bed)
      flying = flying.filter(p => p.bed !== bed)
    },
    draw(f, beds) {
      const painter = paint()
      pieces.reset()
      moving = false
      due = Infinity
      const calm = beds.every(b => b.reduced)
      if (!calm) air.step(f.dt, f.time, beds)
      let n = 0
      for (const v of vines) {
        if (show(v, beds.indexOf(v.bed), f.dt)) moving = true
        if (v.state === 'grow' && !v.bed.reduced && v.grown === 1) {
          const full = v.growths.every(g => g.open === 1)
          if (v.until === -1) {
            if (v.growths.filter(g => g.open > 0.8).length > v.growths.length * 0.7) {
              shed(v)
              air.gust(120, 1.9)
            }
          }
          else if (!v.bed.held && full) {
            v.until ||= f.time + STAY
            if (f.time > v.until) Object.assign(v, { state: 'close', age: 0, wait: 0.55 })
            else due = Math.min(due, v.until)
          }
        }
        if (v.state === 'grow' || v.grown) vines[n++] = v
      }
      vines.length = n
      n = 0
      for (const p of flying) if (sail(p, beds.indexOf(p.bed), f)) flying[n++] = p
      flying.length = n
      if (painter.ok) painter.draw(f, beds, pieces, LOOK)
      else for (const bed of beds) plainHalo(f, bed, bed.alpha * Math.max(0, ...vines.filter(v => v.bed === bed).map(v => smooth(0, 1, v.grown))))
      if (calm) return Infinity
      return moving || (air.speed > 0 && n > 0) ? 0 : Math.max(0.001, due - f.time)
    },
    empty: all => !vines.length && !flying.some(p => !all || !p.stray),
    clear() {
      vines = []
      flying = []
      air.speed = air.goal = air.left = 0
      own?.leave()
      own = undefined
    },
  }

  /** Roses drop their petals from the outside in, a few leaves go along, then the stems withdraw */
  function shed(v: Vine) {
    Object.assign(v, { state: 'shed', age: 0, wait: 1.75 })
    for (const g of v.growths) {
      const after = 0.12 + (along(stem, g.shoot, g.at)[0] / v.bed.w + 0.5) * 0.5
      if (g.kind === 'rose') g.petals.forEach((p, i) => p.leaves = after + i / g.petals.length * 0.75 + rand(0, 0.3))
      else if (g.kind === 'leaf' && Math.random() < 0.26) g.leaves = after + rand(0.2, 1)
    }
  }
}

/** Climbing rose: a vine winds round the edge of the element, unfolds its leaves and opens full roses, which a gust takes apart */
export function useRosePetals(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<PetalsOptions> = {},
) {
  return usePetalsStage(canvas, target, options, createRose())
}
