import type { MaybeRefOrGetter, Ref } from 'vue'
import { growFerns, STRIDE } from './ferns'
import { fracture, roundedPoly, shardCount, type Shard } from './fracture'
import {
  beadSprite, clamp, colour, distance, plainIce, rand, rgba, smooth, useFrostStage, View,
  type Engine, type Frame, type FrostOptions, type Ice, type Ink,
} from './stage'

export type { FrostBurst, FrostOptions, FrostOrigin, FrostPreset } from './stage'

const MAX_SHARDS = 30

/** Moves a point of the sheet along with its shard: tumbling in 3D, drag, gravity and a little perspective */
const FLY = `
uniform vec4 uShardA[${MAX_SHARDS}], uShardB[${MAX_SHARDS}];
uniform float uBurst;
vec3 turn(vec3 v, vec3 ax, float a) { return v * cos(a) + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1. - cos(a)); }
vec2 fly(vec2 p, float id, inout vec3 n) {
  if (uBurst < 0.) return p;
  vec4 a = uShardA[int(id)], b = uShardB[int(id)];
  float drag = (1. - exp(-2.2 * uBurst)) / 2.2;
  vec3 ax = vec3(cos(b.x), sin(b.x), 0.);
  vec3 q = vec3(p - a.xy, 0.);
  q = turn(turn(q, vec3(0, 0, 1), b.z * drag), ax, b.y * drag);
  n = turn(turn(n, vec3(0, 0, 1), b.z * drag), ax, b.y * drag);
  float s = 1. / (1. - clamp((q.z + b.w * drag) / 420., -1., .6));
  return a.xy + a.zw * drag + vec2(0., 300. * uBurst * uBurst) + q.xy * s;
}`

const PLACE = `
uniform vec2 uSize, uCentre;
vec4 place(vec2 p) { vec2 c = (p + uCentre) / uSize * 2. - 1.; return vec4(c.x, -c.y, 0., 1.); }`

const SURFACE = `
precision highp float;
uniform vec3 uDeep, uBase, uCore, uLight;
uniform float uDark, uAlpha, uBurst;
uniform vec2 uSize;
uniform float uDpr;
out vec4 color;
float border() { vec2 px = gl_FragCoord.xy / uDpr; vec2 m = min(px, uSize - px); return smoothstep(0., 26., min(m.x, m.y)); }
float leaving() { return uBurst < 0. ? 1. : 1. - smoothstep(.55, 1.6, uBurst); }`

const BLADE_VERTEX = `#version 300 es
in vec3 corner;
in vec4 line;
in vec4 life;
in vec2 kin;
uniform float uCover, uMelt, uThin, uK;
${PLACE}${FLY}
flat out vec3 vNormal;
flat out float vRnd;
out float vAlpha;
out float vAlong;
void main() {
  float grown = clamp((uCover - life.y) / life.z, 0., 1.);
  float melt = smoothstep(life.w * .55, life.w * .55 + .4, uMelt);
  vec2 dir = line.zw - line.xy;
  float len = length(dir) + .001;
  dir /= len;
  vec2 across = vec2(-dir.y, dir.x);
  float w = life.x * (.55 + .45 * smoothstep(0., .3, uCover - life.y)) * (1. + melt * 1.6);
  float show = min(1., w / uThin);
  w = max(w, uThin);
  vec2 p = line.xy + dir * len * corner.x * grown + across * corner.y * w;
  float tilt = life.w * 6.28318;
  vec3 n = normalize(vec3(across * corner.z * .75 + vec2(cos(tilt), sin(tilt)) * .34 + dir * .12, 1.));
  p = fly(p, kin.y, n);
  vNormal = n;
  vRnd = life.w;
  vAlong = corner.x;
  vAlpha = show * (1. - melt) * (kin.x > 2.5 ? .2 : mix(1., .8, kin.x * .5));
  gl_Position = grown > 0. && melt < 1. ? place(p) : vec4(2., 2., 2., 1.);
}`

const BLADE_FRAGMENT = `#version 300 es
${SURFACE}
flat in vec3 vNormal;
flat in float vRnd;
in float vAlpha;
in float vAlong;
void main() {
  vec3 n = normalize(vNormal);
  n *= sign(n.z + .0001);
  float lit = clamp(dot(n, uLight), 0., 1.);
  float spec = pow(clamp(dot(n, normalize(uLight + vec3(0, 0, 1))), 0., 1.), 90.);
  float facet = smoothstep(.28, .95, lit);
  vec3 c;
  float a;
  if (uDark > .5) {
    c = mix(uDeep, uBase, .35 + .65 * facet);
    c = mix(c, uCore, clamp(facet * .85 + spec, 0., 1.));
    a = .2 + .62 * facet + spec * .5;
  }
  else {
    c = mix(mix(uDeep, uBase, .3), uBase, smoothstep(.05, .5, facet));
    c = mix(c, vec3(1), clamp(smoothstep(.45, .95, facet) * .95 + spec, 0., 1.));
    a = .74;
  }
  a = clamp(a, 0., 1.) * vAlpha * uAlpha * border() * leaving();
  color = vec4(c * a, a);
}`

const MIST = `#version 300 es
${SURFACE}
uniform vec2 uCentre, uHalf;
uniform float uRadius, uCover, uMelt, uTime, uK;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 5.) * .28 + noise(p * 4.3 + 9.) * .17; }
void main() {
  vec2 px = gl_FragCoord.xy / uDpr;
  px.y = uSize.y - px.y;
  vec2 p = px - uCentre;
  vec2 q = abs(p) - uHalf + uRadius;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
  float deep = min(uHalf.x, uHalf.y);
  float cloud = fbm(p * .035 / uK);
  // The mist runs a little ahead of the ferns and is thickest at the rim
  float front = uCover * deep * 1.5 * (.55 + .9 * cloud);
  float inside = smoothstep(.7, -.7, d);
  float veil = inside * smoothstep(front, front * .35 - 1., -d);
  float grain = noise(p * 1.7) * .5 + hash(floor(p * 2.)) * .5;
  float thick = veil * (.35 + .4 * exp(d / (deep * .4)) + .35 * cloud) * (.72 + .56 * grain);
  thick *= 1. - smoothstep(.15 + .5 * cloud, .5 + .5 * cloud, uMelt);
  // Frozen rim: a crust that thickens unevenly
  float lump = noise(p * .13 / uK + 3.) * .6 + noise(p * .42 / uK) * .5;
  float crust = (.2 + 2.7 * lump) * uK * min(1., uCover * 2.2);
  float rim = smoothstep(crust + .8, crust - .9, abs(d + .4 * uK)) * (.35 + .75 * noise(p * .9 + 7.)) * (1. - uMelt * 1.1);
  float cold = exp(-max(d, 0.) / (7. * uK)) * smoothstep(-1., 1., d) * uCover * (1. - uMelt);
  float breath = fbm(p * .02 / uK + vec2(uTime * .05, -uTime * .11));
  cold *= .4 + breath;
  float up = clamp(.5 - p.y / uHalf.y * .35 + (noise(p * .7) - .5) * .9, 0., 1.);
  vec3 c;
  float a;
  if (uDark > .5) {
    a = thick * .36 + max(rim, 0.) * (.3 + .5 * up) + cold * .16;
    c = mix(mix(uDeep, uBase, .55), uCore, clamp(thick * .35 + rim * up * .7, 0., 1.));
  }
  else {
    a = thick * .62 + max(rim, 0.) * (.4 + .4 * (1. - up)) + cold * .22;
    c = mix(mix(uBase, vec3(1), .62), uBase, clamp(rim * (1. - up) + cold * .5, 0., 1.));
  }
  a = clamp(a, 0., .92) * uAlpha * border();
  a += (hash(gl_FragCoord.xy) - .5) / 255. * step(.004, a);
  color = vec4(c * a, a);
}`

const PLATE_VERTEX = `#version 300 es
in vec4 spot;
in float id;
${PLACE}${FLY}
out float vEdge;
out vec3 vNormal;
out vec2 vAt;
void main() {
  vec3 n = vec3(0, 0, 1);
  vec2 p = fly(spot.xy, id, n);
  vEdge = spot.z;
  vNormal = n;
  vAt = spot.xy;
  gl_Position = place(p);
}`

const PLATE_FRAGMENT = `#version 300 es
${SURFACE}
in float vEdge;
in vec3 vNormal;
in vec2 vAt;
void main() {
  vec3 n = normalize(vNormal);
  n *= sign(n.z + .0001);
  float flash = pow(clamp(dot(n, normalize(uLight + vec3(0, 0, 1))), 0., 1.), 24.);
  float sweep = .5 + .5 * sin(dot(vAt, vec2(.09, .06)) + n.x * 9. + n.y * 7.);
  float rim = smoothstep(1.7, .2, vEdge);
  float bevel = smoothstep(5., .5, vEdge);
  float a = uDark > .5 ? .12 + flash * .5 * (.5 + sweep) + rim * .75 + bevel * .16 : .22 + flash * .4 + rim * .7 + bevel * .2;
  vec3 c = uDark > .5
    ? mix(mix(uDeep, uBase, .4 + .6 * sweep), uCore, clamp(flash + rim * .7, 0., 1.))
    : mix(mix(uBase, uDeep, rim * .8 + bevel * .2), vec3(1), clamp(flash * .9 * (1. - rim), 0., 1.));
  a = clamp(a, 0., 1.) * uAlpha * border() * leaving();
  color = vec4(c * a, a);
}`

const DUST_VERTEX = `#version 300 es
in vec4 spot;
in vec4 kind;
${PLACE}
uniform float uBurst, uDpr, uTime, uCover, uMelt;
out float vGlow;
void main() {
  vec2 p = spot.xy;
  float size, glow;
  if (uBurst < 0.) {
    // A crystal tip that catches the light now and then
    glow = pow(max(0., sin(uTime * (.5 + kind.y) + kind.w * 6.283)), 26.) * smoothstep(kind.x, kind.x + .06, uCover) * (1. - smoothstep(0., .35, uMelt));
    size = kind.z * 11.;
  }
  else {
    float drag = (1. - exp(-(2.4 + kind.y * 2.) * uBurst)) / (2.4 + kind.y * 2.);
    p += spot.zw * drag + vec2(sin(uTime * 3. + kind.w * 40.) * 3. * uBurst, (40. + 150. * kind.z) * uBurst * uBurst);
    glow = (1. - smoothstep(.4, .75 + .85 * kind.w, uBurst)) * (.35 + .65 * pow(.5 + .5 * sin(uBurst * (14. + 20. * kind.y) + kind.w * 30.), 3.));
    size = 2.4 + kind.z * 4.6;
  }
  vGlow = glow;
  gl_PointSize = size * uDpr;
  gl_Position = glow > .004 ? place(p) : vec4(2., 2., 2., 1.);
}`

const DUST_FRAGMENT = `#version 300 es
${SURFACE}
in float vGlow;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  float r = dot(p, p);
  float core = exp(-r * 26.);
  float halo = exp(-r * 5.) * (1. - r);
  float a = clamp((core + halo * (uDark > .5 ? .34 : .4)) * vGlow, 0., 1.) * uAlpha * border();
  if (r > 1.) discard;
  vec3 c = uDark > .5 ? mix(uBase, uCore, core) : mix(uBase, mix(uDeep, vec3(1), .25), core);
  color = vec4(c * a, max(a, 0.));
}`

/** Kite with a ridge down the middle: x along, y across, z the side the facet faces */
const KITE = new Float32Array([0, -0.6, -1, 0, 0, -1, 0.35, -1, -1, 0.35, -1, -1, 0, 0, -1, 1, 0, -1, 0, 0, 1, 0, 0.6, 1, 0.35, 1, 1, 0, 0, 1, 0.35, 1, 1, 1, 0, 1])

type Mesh = ReturnType<View['array']>

interface Bead { x: number, y: number, r: number, at: number }

/** A drop that runs down the glass and wipes the frost off its path */
interface Runner { x: number, y: number, vy: number, r: number, wait: number, seed: number, hang: number, path: number[], gone: boolean }

interface Sheet {
  view: View
  blades: Float32Array
  mesh: Mesh
  glints: Mesh
  /** Pieces that still fly while new frost may already grow */
  loose?: { mesh: Mesh, plates: Mesh, dust: Mesh, a: Float32Array, b: Float32Array }
  shards: Shard[]
  beads: Bead[]
  runners: Runner[]
  drop?: HTMLCanvasElement
  dropInk?: Ink
}

let view: View | undefined
function shared() {
  if (!view || (!view.ok && !view.users)) view = new View()
  return view
}

function createFerns(): Engine {
  let own: View | undefined
  const sheets = new Map<Ice, Sheet>()

  function freeLoose(s: Sheet) {
    s.loose?.mesh.free()
    s.loose?.plates.free()
    s.loose?.dust.free()
    s.loose = undefined
  }

  function grow(ice: Ice) {
    if (!own) {
      own = shared()
      own.users++
    }
    if (!own.ok) return
    const blades = growFerns(ice)
    const n = blades.length / STRIDE
    const glints: number[] = []
    const count = Math.min(46, 8 + n / 50)
    for (let i = 0; i < count && n; i++) {
      const o = Math.floor(Math.random() * n) * STRIDE
      glints.push(blades[o + 2]!, blades[o + 3]!, 0, 0, blades[o + 5]!, rand(0.4, 1.5), rand(0.45, 1) * (0.6 + 0.4 * ice.k), Math.random())
    }
    const old = sheets.get(ice)
    old?.mesh.free()
    old?.glints.free()
    sheets.set(ice, {
      shards: [], ...old, view: own, blades,
      mesh: own.array(blades, [4, 4, 2], { data: KITE, size: 3 }),
      glints: own.array(new Float32Array(glints), [4, 4]),
      beads: [], runners: [],
    })
  }

  function crack(ice: Ice) {
    const s = sheets.get(ice)
    if (s) s.shards = fracture(roundedPoly(ice.w + 5, ice.h + 5, ice.r + 2.5), ice.w + 5, ice.h + 5, ice.hit, Math.min(MAX_SHARDS, shardCount(ice.w, ice.h)))
  }

  function burst(ice: Ice) {
    const s = sheets.get(ice)
    if (!s || !s.view.ok || !s.shards.length) return
    freeLoose(s)
    const { shards, blades } = s
    const a = new Float32Array(MAX_SHARDS * 4)
    const b = new Float32Array(MAX_SHARDS * 4)
    const reach = Math.hypot(ice.w, ice.h) / 2
    const plates: number[] = []
    shards.forEach((o, i) => {
      const dx = o.x - ice.hit.x
      const dy = o.y - ice.hit.y
      const d = Math.hypot(dx, dy) + 0.01
      const push = (70 + 150 * Math.exp(-d / reach * 1.6)) * (0.55 + 0.45 * ice.k) * rand(0.75, 1.3)
      a.set([o.x, o.y, dx / d * push + rand(-20, 20), dy / d * push * 0.9 - rand(10, 60)], i * 4)
      b.set([Math.atan2(dy, dx) + Math.PI / 2 + rand(-0.6, 0.6), rand(2, 6.5) * (Math.random() < 0.8 ? 1 : -1), rand(-2.4, 2.4), rand(-60, 190)], i * 4)
      for (let k = 0; k < o.poly.length; k += 2) {
        const j = (k + 2) % o.poly.length
        plates.push(o.x, o.y, o.inner, 0, i, o.poly[k]!, o.poly[k + 1]!, 0, 0, i, o.poly[j]!, o.poly[j + 1]!, 0, 0, i)
      }
    })
    for (let i = 0; i < blades.length; i += STRIDE) {
      const x = (blades[i]! + blades[i + 2]!) / 2
      const y = (blades[i + 1]! + blades[i + 3]!) / 2
      let best = 0
      let near = Infinity
      shards.forEach((o, k) => {
        const d = (o.x - x) ** 2 + (o.y - y) ** 2
        if (d < near) {
          near = d
          best = k
        }
      })
      blades[i + 9] = best
    }
    const dust: number[] = []
    const grains = Math.round(clamp(50 + ice.w * ice.h / 260, 60, 240) * Math.min(1.4, ice.power))
    for (let i = 0; i < grains; i++) {
      const o = shards[Math.floor(Math.random() * shards.length)]!
      const at = Math.floor(Math.random() * o.poly.length / 2) * 2
      const t = Math.random()
      const x = o.poly[at]! + (o.poly[(at + 2) % o.poly.length]! - o.poly[at]!) * t
      const y = o.poly[at + 1]! + (o.poly[(at + 3) % o.poly.length]! - o.poly[at + 1]!) * t
      const angle = Math.atan2(y - ice.hit.y, x - ice.hit.x) + rand(-0.6, 0.6)
      const v = rand(30, 260) * (0.5 + 0.5 * ice.k)
      dust.push(x, y, Math.cos(angle) * v, Math.sin(angle) * v - 30, 0, Math.random(), Math.random() ** 2, Math.random())
    }
    s.loose = {
      a, b,
      mesh: s.view.array(blades, [4, 4, 2], { data: KITE, size: 3 }),
      plates: s.view.array(new Float32Array(plates), [4, 1]),
      dust: s.view.array(new Float32Array(dust), [4, 4]),
    }
    s.shards = []
  }

  function melt(ice: Ice) {
    const s = sheets.get(ice)
    if (!s) return
    const { w, h, k } = ice
    s.beads = Array.from({ length: Math.round(clamp(w * h / 230, 7, 90)) }, () => ({
      x: rand(-0.5, 0.5) * (w - 5), y: rand(-0.5, 0.5) * (h - 5), r: (0.5 + Math.random() ** 3 * 2.4) * (0.5 + 0.5 * k), at: rand(0.05, 0.55),
    }))
    const n = Math.round(clamp(w / 22, 3, 13))
    s.runners = Array.from({ length: n }, (_, i) => ({
      x: ((i + rand(0.2, 0.8)) / n - 0.5) * (w - ice.r), y: rand(-0.48, 0.05) * h, vy: 0, r: rand(2.1, 3.5) * (0.45 + 0.55 * k),
      wait: 0.18 + rand(0, 1) * 0.95, seed: Math.random() * 99, hang: 0, path: [], gone: false,
    }))
  }

  /** Crack lines running out from the impact */
  function drawCracks(f: Frame, ice: Ice, s: Sheet) {
    const { ctx } = f
    const { ink, hit, k } = ice
    const reach = (Math.hypot(ice.w, ice.h) + 6) * smooth(0, 1, ice.crack) ** 0.8
    ctx.save()
    ctx.translate(ice.x, ice.y)
    ctx.beginPath()
    for (const { poly } of s.shards) {
      for (let i = 0; i < poly.length; i += 2) {
        const j = (i + 2) % poly.length
        let ax = poly[i]!
        let ay = poly[i + 1]!
        let bx = poly[j]!
        let by = poly[j + 1]!
        let da = Math.hypot(ax - hit.x, ay - hit.y)
        let db = Math.hypot(bx - hit.x, by - hit.y)
        // The sides of the sheet itself are no cracks
        if (distance(ice, (ax + bx) / 2, (ay + by) / 2) > 1) continue
        if (da > db) [ax, ay, bx, by, da, db] = [bx, by, ax, ay, db, da]
        if (da > reach) continue
        const t = clamp((reach - da) / (db - da + 0.01))
        // A kink halfway keeps the lines from looking ruled
        const bend = Math.sin(ax * 12.9 + ay * 78.2) * 0.05
        const mx = ax + (bx - ax) * t * 0.5 - (by - ay) * bend
        const my = ay + (by - ay) * t * 0.5 + (bx - ax) * bend
        ctx.moveTo(ax, ay)
        ctx.lineTo(mx, my)
        ctx.lineTo(ax + (bx - ax) * t, ay + (by - ay) * t)
      }
    }
    ctx.lineJoin = 'round'
    const passes: [number, string, number][] = ink.dark
      ? [[4 * k, rgba(ink.base, 0.12), 0], [1.5, rgba(ink.deep, 0.7), 0.7], [0.7, rgba(ink.core, 0.95), 0]]
      : [[4 * k, rgba(ink.base, 0.2), 0], [1.6, 'rgba(255,255,255,.95)', 0.8], [0.75, rgba(ink.deep, 0.95), 0]]
    for (const [width, style, shift] of passes) {
      ctx.save()
      ctx.translate(shift, shift)
      ctx.lineWidth = width
      ctx.strokeStyle = style
      ctx.stroke()
      ctx.restore()
    }
    const flash = ctx.createRadialGradient(hit.x, hit.y, 0, hit.x, hit.y, 26 * k)
    const heat = 1 - ice.crack * 0.6
    flash.addColorStop(0, rgba(ink.core, 0.9 * heat))
    flash.addColorStop(0.25, rgba(ink.base, 0.35 * heat))
    flash.addColorStop(1, rgba(ink.base, 0))
    ctx.fillStyle = flash
    ctx.fillRect(hit.x - 30, hit.y - 30, 60, 60)
    ctx.restore()
  }

  function moveRunners(ice: Ice, s: Sheet, dt: number) {
    const bottom = ice.h / 2
    for (const o of s.runners) {
      if (o.gone) continue
      if ((o.wait -= dt) > 0) continue
      if (o.y < bottom) {
        // Drops stick, let go and stick again
        const slip = Math.max(0, Math.sin(o.y * 0.13 / ice.k + o.seed) * 0.6 + 0.55)
        o.vy += ((25 + 230 * slip * slip) * (0.35 + 0.65 * ice.k) - o.vy) * Math.min(1, dt * 7)
        o.y = Math.min(bottom, o.y + o.vy * dt)
        o.x += Math.sin(o.y * 0.07 / ice.k + o.seed * 3) * o.vy * dt * 0.22
        o.path.push(o.x, o.y)
        for (const b of s.beads) {
          if (b.r && Math.abs(b.x - o.x) < o.r + b.r && Math.abs(b.y - o.y) < o.r + b.r + 1) {
            o.r = Math.min(o.r + b.r * 0.12, 4.6 * ice.k + 0.6)
            b.r = 0
          }
        }
      }
      else if (o.hang < 0.32) {
        o.hang += dt
        o.vy = 0
      }
      else {
        o.vy += 760 * dt
        o.y += o.vy * dt
        if (o.y > bottom + 90) o.gone = true
      }
    }
  }

  /** Wipes the paths of the drops out of the frost, then draws the water */
  function drawWater(f: Frame, ice: Ice, s: Sheet) {
    const { ctx } = f
    if (s.dropInk !== ice.ink) {
      s.drop = beadSprite(ice.ink)
      s.dropInk = ice.ink
    }
    const drop = s.drop!
    const bottom = ice.h / 2
    ctx.save()
    ctx.translate(ice.x, ice.y)
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.globalCompositeOperation = 'destination-out'
    for (const o of s.runners) {
      if (o.path.length < 4) continue
      ctx.beginPath()
      ctx.moveTo(o.path[0]!, o.path[1]!)
      for (let i = 2; i < o.path.length; i += 2) ctx.lineTo(o.path[i]!, o.path[i + 1]!)
      for (const [width, alpha] of [[3.4, 0.35], [2.1, 0.75]] as const) {
        ctx.lineWidth = o.r * width
        ctx.strokeStyle = `rgba(0,0,0,${alpha})`
        ctx.stroke()
      }
    }
    ctx.globalCompositeOperation = 'source-over'
    const fade = 1 - smooth(0.78, 1, ice.melt)
    for (const b of s.beads) {
      const t = smooth(b.at, b.at + 0.12, ice.melt)
      if (!b.r || !t) continue
      const r = b.r * (0.4 + 0.6 * t)
      ctx.globalAlpha = t * fade
      ctx.drawImage(drop, b.x - r, b.y - r, r * 2, r * 2)
    }
    for (const o of s.runners) {
      if (o.gone || o.wait > 0) continue
      const free = o.y > bottom
      const stretch = free ? Math.min(0.5, o.vy / 700) : Math.min(0.6, o.vy / 300)
      const swell = o.hang ? 0.8 + 0.25 * Math.min(1, o.hang / 0.3) : 1
      const rx = o.r * swell * (1 - stretch * 0.25)
      const ry = o.r * swell * (1.08 + stretch)
      ctx.globalAlpha = free ? 1 - smooth(bottom + 45, bottom + 88, o.y) : 1
      const y = o.hang && !free ? o.y + ry * smooth(0, 0.32, o.hang) : o.y
      ctx.drawImage(drop, o.x - rx, y - ry, rx * 2, ry * 2)
    }
    ctx.restore()
  }

  function render(f: Frame, ice: Ice, s: Sheet) {
    const { view: v } = s
    const gl = v.gl!
    const size = v.open(f)
    // The light circles slowly, so facets light up and go dark in turn
    const a = -2.2 + Math.sin(f.time * 0.55) * 0.9
    const light = [Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.785] as const
    const use = (name: string, fragment: string, vertex?: string, attributes?: string[]) => {
      const p = v.program(name, fragment, vertex, attributes)
      if (!p) return undefined
      const { at } = p
      gl.useProgram(p.id)
      gl.uniform2f(at.uSize ?? null, f.w, f.h)
      gl.uniform2f(at.uCentre ?? null, ice.x, ice.y)
      gl.uniform1f(at.uDpr ?? null, size.dpr)
      gl.uniform1f(at.uTime ?? null, f.time % 900)
      gl.uniform1f(at.uDark ?? null, ice.ink.dark ? 1 : 0)
      gl.uniform1f(at.uAlpha ?? null, ice.alpha)
      gl.uniform1f(at.uCover ?? null, ice.cover)
      gl.uniform1f(at.uMelt ?? null, ice.melt)
      gl.uniform1f(at.uBurst ?? null, -1)
      gl.uniform1f(at.uK ?? null, ice.k)
      gl.uniform3f(at.uLight ?? null, ...light)
      colour(gl, at.uDeep, ice.ink.deep)
      colour(gl, at.uBase, ice.ink.base)
      colour(gl, at.uCore, ice.ink.core)
      return at
    }
    const thin = 0.5 / size.dpr
    if (ice.cover > 0) {
      let at = use('mist', MIST)
      if (at) {
        gl.uniform2f(at.uHalf ?? null, ice.w / 2, ice.h / 2)
        gl.uniform1f(at.uRadius ?? null, ice.r)
        v.fill()
      }
      at = use('blade', BLADE_FRAGMENT, BLADE_VERTEX, ['corner', 'line', 'life', 'kin'])
      if (at) {
        gl.uniform1f(at.uThin ?? null, thin)
        gl.bindVertexArray(s.mesh.vao)
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, s.mesh.count)
      }
      if (!ice.reduced && use('dust', DUST_FRAGMENT, DUST_VERTEX, ['spot', 'kind'])) {
        gl.bindVertexArray(s.glints.vao)
        gl.drawArrays(gl.POINTS, 0, s.glints.count)
      }
    }
    const { loose } = s
    if (loose && ice.burst >= 0) {
      const fly = (at: Record<string, WebGLUniformLocation | null>) => {
        gl.uniform1f(at.uBurst ?? null, ice.burst)
        gl.uniform1f(at.uCover ?? null, 1)
        gl.uniform1f(at.uMelt ?? null, 0)
        gl.uniform4fv(at.uShardA ?? null, loose.a)
        gl.uniform4fv(at.uShardB ?? null, loose.b)
      }
      let at = use('plate', PLATE_FRAGMENT, PLATE_VERTEX, ['spot', 'id'])
      if (at) {
        fly(at)
        gl.bindVertexArray(loose.plates.vao)
        gl.drawArrays(gl.TRIANGLES, 0, loose.plates.count)
      }
      at = use('blade', BLADE_FRAGMENT, BLADE_VERTEX, ['corner', 'line', 'life', 'kin'])
      if (at) {
        fly(at)
        gl.uniform1f(at.uThin ?? null, thin)
        gl.bindVertexArray(loose.mesh.vao)
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, loose.mesh.count)
      }
      at = use('dust', DUST_FRAGMENT, DUST_VERTEX, ['spot', 'kind'])
      if (at) {
        fly(at)
        gl.bindVertexArray(loose.dust.vao)
        gl.drawArrays(gl.POINTS, 0, loose.dust.count)
      }
    }
    else if (loose) freeLoose(s)
    gl.bindVertexArray(null)
    v.copy(f, size)
  }

  return {
    grow,
    crack,
    burst,
    melt,
    draw(f, ices) {
      for (const ice of ices) {
        const s = sheets.get(ice)
        if (!s || !s.view.ok) {
          plainIce(f, ice)
          continue
        }
        if (ice.cover > 0 || s.loose) render(f, ice, s)
        if (ice.crack && s.shards.length) drawCracks(f, ice, s)
        if (ice.melt) {
          moveRunners(ice, s, f.dt)
          drawWater(f, ice, s)
        }
      }
      return false
    },
    clear() {
      for (const s of sheets.values()) {
        if (!s.view.ok) continue
        s.mesh.free()
        s.glints.free()
        freeLoose(s)
      }
      sheets.clear()
      own?.leave()
      own = undefined
    },
  }
}

/** Window frost: feathers of ice grow over the element and catch a slowly circling light */
export function useFrostOpus1(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FrostOptions> = {},
) {
  return useFrostStage(canvas, target, options, createFerns())
}
