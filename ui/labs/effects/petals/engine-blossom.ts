import type { MaybeRefOrGetter, Ref } from 'vue'
import { Air, around, facing, fly, loose, multiply, restPose, rotate, touch, eased, type Loose, type Quat, type Vec } from './air'
import { HEAD, MAX_BEDS, PLACE, Pieces, plainHalo, sharedPainter, SURROUND, type Painter, type PetalLook } from './render'
import { clamp, distance, edgeAt, lerp, nearestEdge, rand, smooth, TAU, usePetalsStage, type Bed, type Engine, type Frame, type PetalsOptions, type Rgb } from './stage'

export type { PetalsBurst, PetalsOptions, PetalsOrigin, PetalsPreset } from './stage'

const NATURAL = '#f5a3c0'
const OPEN = 1.5
const STAY = 5.2
const CLOSE = 1.1
const MAX_LOOSE = 260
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
// iForm: curl, cup, width, seed. iLook: colour set, kind, bareness of the base, alpha
vec3 surface(float u, float v) {
  bool leaf = iLook.y > .5;
  float w = leaf ? pow(sin(3.1416 * pow(v, .78)), .9) : pow(v, .6) * (1. - .4 * pow(v, 3.4));
  float x = u * iForm.z * w;
  float a = abs(u);
  float y = leaf ? v : v * (1. - .2 * pow(a, 2.4) * v) - .13 * exp(-a * 5.) * smoothstep(.62, 1., v);
  float c = iForm.x + (iForm.x < 0. ? -.001 : .001);
  vec3 p = vec3(x, sin(c * y) / c, (1. - cos(c * y)) / c);
  float wave = leaf ? .025 * sin(v * 19. + iForm.w) * a : .05 * sin(u * 5. + iForm.w) * v * v * a + .035 * sin(v * 7. + u * 2. + iForm.w * 2.) * a;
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
  bool leaf = vLook.y > .5;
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
    vec3 young = mix(vec3(.50, .30, .20), vec3(.42, .50, .22), .55 + .45 * sin(vSeed * 3.));
    albedo = mix(young, young * 1.35, vein * .6) * (1. - .12 * outer);
    through = vec3(.62, .66, .20);
  }
  else {
    float heart = smoothstep(.62, .0, v);
    albedo = mix(pale, base, .16 + .62 * heart + .3 * smoothstep(.55, 1., a) * v + .12 * outer + .1 * sin(vSeed * 5.));
    albedo = mix(albedo, deep, heart * heart * mix(.55, .22, vLook.z) + vein * .16);
    through = mix(base, deep, .25 + .3 * vein + .3 * heart * (1. - vLook.z * .7));
    through *= 1. + .2 * uDark;
  }
  float key = max((dot(n, KEY) + .3) / 1.3, 0.);
  float sky = .5 - .5 * n.y;
  float back = pow(max(dot(-n, SUN), 0.), 1.5);
  float thin = leaf ? .5 : mix(.62, 1., smoothstep(.0, .75, v)) * (1. - .3 * vein);
  float deepIn = mix(smoothstep(-.3, .55, v), 1., vLook.z);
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

const LOOK: PetalLook = { name: 'blossom', vertex: VERTEX, fragment: FRAGMENT }

/** Shadows on a dark and on a light element */
const NIGHT: Rgb = { r: 8, g: 6, b: 12 }
const DAY: Rgb = { r: 140, g: 88, b: 114 }

interface Petal { angle: number, tilt: number, curl: number, cup: number, wide: number, seed: number, size: number, /** Seconds after the gust that it lets go */ leaves: number, gone: boolean }
interface Stamen { angle: number, lean: number, len: number }

interface Flower {
  bed: Bed
  /** Arc length on the outline and distance from it */
  at: number
  out: number
  z: number
  size: number
  turn: Quat
  petals: Petal[]
  stamens: Stamen[]
  /** A bud opens only this far */
  full: number
  /** Growth so far, 0–1, and how it goes on */
  grown: number
  state: 'grow' | 'close' | 'shed'
  age: number
  delay: number
  pace: number
  /** When it closes by itself, once it is open */
  until: number
  /** Share of petals still on */
  left: number
  /** Swing in the wind and its speed */
  sway: number
  swing: number
  lift: number
  /** Direction of its stem on the outline */
  stem: number
}

function createBlossom(): Engine {
  let own: Painter | undefined
  let flowers: Flower[] = []
  let flying: Loose[] = []
  const pieces = new Pieces()
  const air = new Air()
  const swayed: Quat = [0, 0, 0, 1]
  const petalTurn: Quat = [0, 0, 0, 1]
  const part: Quat = [0, 0, 0, 1]
  const spot: Vec = [0, 0, 0]
  const tip: Vec = [0, 0, 0]
  const mid: Vec = [0, 0, 0]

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

  function flower(bed: Bed, at: number, size: number, bud: boolean, delay: number, pace: number): Flower {
    const e = edgeAt(bed, at)
    const turn: Quat = [0, 0, 0, 1]
    const tip = bud ? 1.1 : 0.42
    facing(turn, e.nx * tip + rand(-0.3, 0.3), e.ny * tip + rand(-0.34, 0.2), 1)
    multiply(turn, turn, around(part, 0, 0, 1, rand(0, TAU)))
    // Some sit behind the element and look out from under its edge
    const behind = !bud && Math.random() < 0.36
    const threads = bud ? 0 : bed.lite ? 5 : size > 9 ? 13 : 8
    return {
      bed, at, size, turn, delay, pace,
      out: size * (bud ? rand(0.5, 1) : behind ? rand(0.1, 0.35) : rand(0.3, 0.62)),
      z: behind ? -size * 1.3 : size * rand(0.12, 0.7),
      petals: Array.from({ length: 5 }, (_, i): Petal => ({
        angle: i / 5 * TAU + rand(-0.1, 0.1), tilt: rand(-0.12, 0.12), curl: rand(-0.1, 0.35), cup: rand(0.25, 0.6), wide: rand(0.56, 0.64), seed: rand(0, TAU), size: rand(0.94, 1.06), leaves: 0, gone: false,
      })),
      stamens: Array.from({ length: threads }, (_, i): Stamen => ({ angle: i * 2.4 + rand(-0.3, 0.3), lean: rand(0.12, 0.62), len: rand(0.34, 0.56) })),
      full: bud ? rand(0.02, 0.2) : rand(0.86, 1),
      grown: 0, state: 'grow', age: 0, until: 0, left: 1, sway: 0, swing: 0, lift: rand(0.7, 1.3), stem: rand(-0.6, 0.6),
    }
  }

  /** Blossom sits in clusters with gaps between, the way it does on a branch */
  function plant(bed: Bed, hurry = 1) {
    const from = nearestEdge(bed, bed.from)
    const size = 18.5 * bed.k
    const gap = size * (bed.lite ? 5.9 : 4.9) / (0.45 + 0.55 * bed.power)
    const n = Math.max(3, Math.round(bed.round / gap))
    const phase = rand(0, 1)
    for (let i = 0; i < n; i++) {
      const at = (i + phase + rand(-0.2, 0.2)) / n * bed.round
      let away = Math.abs(at - from) % bed.round
      away = Math.min(away, bed.round - away) / (bed.round / 2)
      const start = away * 0.95 * hurry
      const many = Math.random() < 0.25 ? 1 : Math.random() < 0.5 ? 2 : Math.random() < 0.7 ? 3 : 4
      let x = at - many * size * 0.5
      for (let j = 0; j < many; j++) {
        const s = size * rand(0.7, 1.05) * (j === 1 ? 1.12 : 0.92)
        flowers.push(flower(bed, x + s * 0.5, s, false, start + rand(0, 0.3) * hurry, OPEN * rand(0.85, 1.2) * hurry))
        x += s * rand(0.9, 1.2)
      }
      for (const side of [-1, 1]) {
        if (Math.random() < 0.3 + bed.k * 0.3) flowers.push(flower(bed, at + side * size * (many * 0.55 + rand(0.35, 0.8)), size * rand(0.4, 0.62), true, start + rand(0.1, 0.5) * hurry, OPEN * hurry))
      }
    }
    flowers.sort((a, b) => a.z - b.z)
  }

  const mine = (bed: Bed) => flowers.filter(f => f.bed === bed && f.state !== 'shed')

  function shed(f: Flower, after: number) {
    f.state = 'shed'
    for (const p of f.petals) p.leaves = f.age + after + rand(0.05, 1.15)
  }

  /** Gives a piece its place in the depth of the scene: a few come close to the eye, some fall behind */
  function lane(p: Loose) {
    const roll = Math.random()
    if (roll < 0.1) p.vel[2] += rand(70, 120)
    else if (roll < 0.3) p.vel[2] -= rand(40, 90)
    else p.vel[2] += rand(-12, 26)
  }

  function free(f: Flower, p: Petal, pos: Vec, turn: Quat, curl: number, cup: number, size: number) {
    p.gone = true
    if (flying.length >= MAX_LOOSE) return
    const o = loose(f.bed, [pos[0], pos[1], f.z < 0 ? Math.min(pos[2], -4) : Math.max(pos[2], 3)], [...turn], size, { curl, cup, wide: p.wide, seed: p.seed, lands: Math.random() < 0.3 })
    air.sample(pos[0], pos[1], pos[2])
    o.vel = [air.x * 0.35, air.y * 0.35 - rand(4, 26), 0]
    // What grew behind the element leaves behind it
    if (f.z < 0) o.vel[2] = -rand(4, 60)
    else lane(o)
    flying.push(o)
  }

  function tint(bed: Bed): Rgb {
    return bed.ink.dark ? NIGHT : DAY
  }

  /** The soft shadow under a piece, softer and further off the higher it is */
  function shadow(bed: Bed, pos: Vec, turn: Quat, size: number, wide: number, strength: number) {
    const z = Math.max(pos[2], 0)
    const a = rotate(tip, turn, 0, size * 0.5, 0)
    let ax = a[0]
    let ay = a[1]
    const n = rotate(mid, turn, 0, 0, 1)
    const l = Math.hypot(ax, ay)
    const least = size * 0.16
    if (l < least) {
      ax = l > 0.01 ? ax / l * least : least
      ay = l > 0.01 ? ay / l * least : 0
    }
    pieces.shade(pos[0] + 1 + z * 0.2, pos[1] + 1.5 + z * 0.42, ax, ay, size * wide * (0.3 + 0.7 * Math.abs(n[2])), clamp(0.45 + z * 0.02, 0, 1), false, tint(bed), strength / (1 + z * 0.045))
  }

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

  /** Moves one flower and draws it; true while it changes */
  function show(f: Flower, index: number, dt: number) {
    const { bed } = f
    f.age += dt
    const before = f.grown
    if (f.state !== 'close' && f.age > f.delay) f.grown = Math.min(1, f.grown + dt / f.pace)
    else if (f.state === 'close' && f.age > f.delay) f.grown = Math.max(0, f.grown - dt / CLOSE)
    const e = edgeAt(bed, f.at)
    const x = bed.x + e.x + e.nx * f.out
    const y = bed.y + e.y + e.ny * f.out
    air.sample(x, y, 0)
    // A light spring on a short stalk
    f.swing += ((clamp(air.x / 150, -1, 1) * 0.62 * f.lift - f.sway) * 46 - f.swing * 5.4) * dt
    f.sway += f.swing * dt
    if (!air.speed && Math.abs(f.sway) < 0.004 && Math.abs(f.swing) < 0.02) f.sway = f.swing = 0
    const moving = f.grown !== before || f.state === 'shed' || f.sway !== 0 || (f.state === 'grow' && f.grown < 1) || f.state === 'close'
    if (!f.grown) return moving

    const swell = smooth(0, 0.55, f.grown)
    const open = f.full * smooth(0.22, 1, f.grown)
    const bare = 1 - f.left
    const size = f.size * (0.24 + 0.76 * swell) * smooth(0, 0.12, f.grown)
    multiply(swayed, around(part, 0.25, 0.97, 0, f.sway), f.turn)
    const px = x + f.sway * f.size * 0.7
    const { ink, alpha } = bed

    if (f.left > 0) {
      const l = f.size * (0.5 + 0.5 * open)
      pieces.shade(px + 1.2, y + 2 + f.size * 0.16, l * 0.92, 0, l * 0.88, 0.75, false, tint(bed), (ink.dark ? 0.4 : 0.26) * swell * f.left * alpha)
      if (ink.dark && !bed.lite && f.full > 0.5) pieces.shade(px, y, f.size * 1.5, 0, f.size * 1.5, 1, true, ink.base, 0.1 * open * f.left * alpha)
    }

    // The calyx and its stalk, which tuck under the outline
    const back = rotate(tip, swayed, 0, 0, -1)
    const ex = bed.x + e.x - e.nx * 1.5 + e.ny * f.stem * f.size
    const ey = bed.y + e.y - e.ny * 1.5 - e.nx * f.stem * f.size
    const cx = px + back[0] * size * 0.2
    const cy = y + back[1] * size * 0.2
    const cz = f.z - size * 0.16
    const wood = (1 - smooth(0.55, 1, bare)) * alpha
    pieces.strand(cx, cy, cz, size * 0.045, ex, ey, Math.min(cz, -1), size * 0.035, 0.46, 0.38, 0.2, wood)
    pieces.strand(px, y, cz + size * 0.1, size * 0.1, px + back[0] * size * 0.26, y + back[1] * size * 0.26, cz, size * 0.055, 0.5, 0.2, 0.2, wood)

    let on = 0
    for (const p of f.petals) {
      if (p.gone) continue
      // Closed petals wrap round the axis, open ones lean back past flat
      const tilt = lerp(0.98, 0.22 + p.tilt - 0.1 * open, open) + Math.abs(f.sway) * 0.12
      multiply(petalTurn, swayed, around(part, 0, 0, 1, p.angle + (1 - open) * 0.5))
      multiply(petalTurn, petalTurn, around(part, 1, 0, 0, tilt))
      const s = size * p.size
      const curl = lerp(1.9, p.curl, open)
      const cup = lerp(1.5, p.cup, smooth(0, 0.8, open))
      rotate(spot, petalTurn, 0, s * 0.53, 0)
      spot[0] += px
      spot[1] += y
      spot[2] += f.z
      if (f.state === 'shed' && f.age > p.leaves) {
        free(f, p, spot, petalTurn, curl, cup, s)
        f.swing += rand(-1.6, 1.6)
        continue
      }
      on++
      put(index, spot, petalTurn, s, curl, cup, p.wide * lerp(0.86, 1, open), p.seed, 0, 0, alpha)
    }
    if (f.state === 'shed') f.left += (on / 5 - f.left) * (1 - Math.exp(-dt * 6))
    if (open > 0.3) {
      const out = smooth(0.3, 0.95, open) * (1 - smooth(0.6, 1, bare)) * alpha
      const { deep, pale } = ink
      for (const s of f.stamens) {
        const r = size * s.len
        const a = rotate(tip, swayed, Math.cos(s.angle) * Math.sin(s.lean) * r, Math.sin(s.angle) * Math.sin(s.lean) * r, Math.cos(s.lean) * r)
        const bx = px + a[0]
        const by = y + a[1]
        const bz = f.z + a[2]
        pieces.strand(px, y, f.z + 1, 0.028 * size, bx, by, bz, 0.018 * size, lerp(pale.r, deep.r, 0.45) / 255, lerp(pale.g, deep.g, 0.45) / 255, lerp(pale.b, deep.b, 0.45) / 255, out)
        pieces.strand(bx - 0.02 * size, by, bz + 0.4, 0.046 * size, bx + 0.03 * size, by + 0.02 * size, bz + 0.4, 0.046 * size, 0.95, 0.68, 0.27, out)
      }
    }
    return moving
  }

  /** Moves one loose piece and draws it; false when it is gone */
  function sail(p: Loose, index: number, f: Frame) {
    const { bed, pos, rest } = p
    p.age += f.dt
    let still = false
    if (rest) {
      const t = f.time - rest.since
      const settle = 1 - Math.exp(-f.dt * 9)
      const rock = Math.exp(-t * 3.2) * Math.sin(t * 11) * 0.3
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
        p.rest = { x: clamp(pos[0] - bed.x, -bed.w / 2 + bed.r * 0.7, bed.w / 2 - bed.r * 0.7), y: -p.size * 0.1, z: p.size * rand(0.2, 0.4), pose: restPose(p), since: f.time, until }
      }
    }
    const fade = rest ? 1 : 1 - smooth(p.life - 1, p.life, p.age)
    if (fade <= 0 || pos[0] < -30 || pos[0] > f.w + 30 || pos[1] > f.h + 30 || pos[1] < -60 || pos[2] > 230) return false
    const alpha = fade * bed.alpha * smooth(0, 0.25, p.stray || p.aim !== undefined ? p.age : 1) * (1 - smooth(130, 220, pos[2]))
    put(index, pos, p.turn, p.size, p.curl, p.cup, p.wide, p.seed, 0, 1, alpha)
    if (pos[2] > -4 && distance(bed, pos[0], pos[1]) < 14) shadow(bed, pos, p.turn, p.size, p.wide, (bed.ink.dark ? 0.55 : 0.26) * alpha)
    if (!still) moving = true
    else due = Math.min(due, p.rest!.until)
    return true
  }

  let moving = false
  let due = Infinity

  function fall(bed: Bed, x: number, delay: number) {
    const size = 17.5 * bed.k * rand(0.85, 1.12)
    const top = bed.y - bed.h / 2
    const p = loose(bed, [bed.x + x + rand(-34, 10), top - rand(62, 100) - delay * 40, rand(0, 9)], facing([0, 0, 0, 1], rand(-0.6, 0.6), rand(-1, 0.2), rand(0.2, 1)), size, { lands: true, aim: x, life: 9, slow: rand(34, 44) })
    p.vel = [rand(4, 20), rand(16, 30), 0]
    flying.push(p)
    return p
  }

  /** Spots on the top edge: a loose drift on one side, a straggler or two on the other */
  function places(bed: Bed) {
    const n = Math.round(clamp(bed.w / (44 * bed.k) * (0.5 + 0.5 * bed.power), 2, 9))
    const reach = bed.w / 2 - Math.max(bed.r * 0.8, 6)
    const heap = rand(0.3, 0.7) * (Math.random() < 0.5 ? -reach : reach)
    return Array.from({ length: n }, (_, i) => i < n * 0.6
      ? clamp(heap + (i - n * 0.3 + rand(0.1, 0.9)) * 17 * bed.k, -reach, reach)
      : clamp(-heap * rand(0, 1.4) + rand(-12, 12), -reach, reach))
  }

  return {
    color: NATURAL,
    bloom(bed) {
      const there = mine(bed)
      for (const f of there) Object.assign(f, { state: 'grow', age: f.delay, delay: 0 })
      if (!there.length) plant(bed)
      air.gust(20, 1.4)
    },
    scatter(bed) {
      let there = mine(bed)
      const bare = !there.length
      if (bare) {
        plant(bed, 0.42)
        there = mine(bed)
      }
      for (const f of there) {
        const e = edgeAt(bed, f.at)
        // The gust comes in from the left
        shed(f, bare ? f.delay + f.pace * 0.85 : 0.12 + (e.x / bed.w + 0.5) * 0.55)
      }
      air.gust(118, bare ? 2 : 1.7)
    },
    settle(bed) {
      places(bed).forEach((x, i) => fall(bed, x, i % 3 * rand(0.3, 0.8)))
      air.gust(12, 1)
    },
    retreat(bed) {
      for (const f of mine(bed)) Object.assign(f, { state: 'close', age: 0, delay: rand(0, 0.45) })
    },
    drift(bed) {
      if (flying.length > 40) return
      const size = 14.5 * bed.k * rand(0.85, 1.15)
      const high = Math.random() < 0.62
      const y = high ? bed.y - bed.h / 2 - rand(14, 58) : bed.y + rand(-0.3, 0.5) * bed.h
      const p = loose(bed, [bed.x - bed.w / 2 - rand(56, 84), y, high ? rand(-6, 24) : -rand(8, 30)], facing([0, 0, 0, 1], rand(-1, 1), rand(-1, 1), rand(0.3, 1)), size, { stray: true, lands: high && Math.random() < 0.5, life: 7 })
      p.vel = [rand(26, 44), rand(-6, 10), rand(-4, 8)]
      flying.push(p)
      air.gust(rand(40, 58), 3)
    },
    fit(bed) {
      for (const f of flowers) if (f.bed === bed) f.at = Math.min(f.at, bed.round * 2)
    },
    pose(bed, preset) {
      if (preset !== 'settle') {
        plant(bed)
        for (const f of mine(bed)) Object.assign(f, { grown: 1, delay: 0 })
        return
      }
      for (const x of places(bed)) {
        const p = fall(bed, x, 0)
        p.turn = restPose(p)
        p.pos = [bed.x + x, bed.y - bed.h / 2 - p.size * 0.1, p.size * 0.3]
        p.rest = { x, y: -p.size * 0.1, z: p.size * 0.3, pose: p.turn, since: -1000, until: Infinity }
        p.age = 1
      }
    },
    wipe(bed) {
      flowers = flowers.filter(f => f.bed !== bed)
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
      for (const o of flowers) {
        if (show(o, beds.indexOf(o.bed), f.dt)) moving = true
        if (o.state === 'grow' && !o.bed.held && !o.bed.reduced && o.grown === 1) {
          o.until ||= f.time + STAY
          if (f.time > o.until) Object.assign(o, { state: 'close', age: 0, delay: rand(0, 0.5) })
          else due = Math.min(due, o.until)
        }
        else o.until = 0
        const done = (o.state === 'close' && !o.grown) || (o.state === 'shed' && o.left < 0.03 && o.petals.every(p => p.gone))
        if (!done) flowers[n++] = o
      }
      flowers.length = n
      n = 0
      for (const p of flying) if (sail(p, beds.indexOf(p.bed), f)) flying[n++] = p
      flying.length = n
      if (painter.ok) painter.draw(f, beds, pieces, LOOK)
      else for (const bed of beds) plainHalo(f, bed, bed.alpha * Math.max(0, ...flowers.filter(o => o.bed === bed).map(o => eased(o.grown) * o.left)))
      if (calm) return Infinity
      return moving || (air.speed > 0 && n > 0) ? 0 : Math.max(0.001, due - f.time)
    },
    empty: all => !flowers.length && !flying.some(p => !all || !p.stray),
    clear() {
      flowers = []
      flying = []
      air.speed = air.goal = air.left = 0
      own?.leave()
      own = undefined
    },
  }
}

/** Cherry blossom: five thin, cupped petals a flower that open round the element, flutter off on a gust and come to rest on its edge */
export function useBlossomPetals(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<PetalsOptions> = {},
) {
  return usePetalsStage(canvas, target, options, createBlossom())
}
