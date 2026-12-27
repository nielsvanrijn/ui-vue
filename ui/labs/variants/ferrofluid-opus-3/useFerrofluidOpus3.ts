import type { MaybeRefOrGetter, Ref } from 'vue'
import { clamp, distance, edgeAt, Glass, rand, smooth, STUDIO, useFerrofluidField, type EdgePoint, type Engine, type FerrofluidOptions, type Frame, type Shot, type Sim, type Subject } from './field'

export type { FerrofluidBurst, FerrofluidOptions, FerrofluidOrigin, FerrofluidPreset } from './field'

const MAX_BEADS = 24
const MAX_FREE = 16
const MAX = MAX_BEADS + MAX_FREE
/** Room for a bead along the outline */
const SPACE = 33
const MAX_PIXELS = 520_000

/*
 * Drops are balls in three dimensions, seen straight from above and melted together by a smooth minimum.
 * In a field a drop stretches into a pointed horn along it, with a smaller one on either side.
 */
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 color;
uniform vec2 uSize, uCentre, uHalf;
uniform float uDpr, uRadius, uTube, uTop;
uniform int uCount;
uniform sampler2D uDrops;
${STUDIO}
const float MELT = 13.;
const int NEAR = 6;
vec4 ball[NEAR], pull[NEAR], side[NEAR];
int near = 0;
// Thickness of the film on the outline here
float film = 0.;

float box(vec2 p) {
  vec2 q = abs(p) - uHalf + uRadius;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
}
float melt(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * .25;
}
// Distance to a cone with round ends, from the origin along 'dir'
float cone(vec3 p, vec3 dir, float a, float b, float h) {
  float up = dot(p, dir);
  vec2 q = vec2(length(p - dir * up), up);
  float s = (a - b) / h, c = sqrt(max(1. - s * s, 0.)), k = dot(q, vec2(-s, c));
  if (k < 0.) return length(q) - a;
  if (k > c * h) return length(q - vec2(0., h)) - b;
  return dot(q, vec2(c, s)) - a;
}
float map(vec3 p) {
  float d = 1e3;
  if (film > .2) d = length(vec2(box(p.xy) - film * .4, p.z)) - film;
  for (int i = 0; i < near; i++) {
    vec3 q = p - ball[i].xyz;
    float l = length(q), r = ball[i].w, tall = pull[i].w;
    float one = l - r;
    if (tall > .4 && l < r + tall * 1.3 + 8.) {
      vec3 a = pull[i].xyz;
      vec4 k = side[i];
      one = melt(one, cone(q, a, r * .62, .8, r * .85 + tall), 8.);
      if (k.x > 0.) {
        vec3 b = normalize(vec3(a.x * k.y - a.y * k.z, a.x * k.z + a.y * k.y, .34));
        vec3 c = normalize(vec3(a.x * k.y + a.y * k.z, -a.x * k.z + a.y * k.y, .22));
        one = melt(one, cone(q, b, r * .5, .75, r * .72 + tall * k.x), 6.);
        one = melt(one, cone(q, c, r * .5, .75, r * .72 + tall * k.w), 6.);
      }
    }
    d = melt(d, one, MELT);
  }
  return d;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 p = px - uCentre;
  float outside = clamp((box(p) + 1.) * uDpr + .5, 0., 1.);
  color = vec4(0.);
  if (outside <= 0.) return;

  float round = 1e3, under = 1e3;
  film = uTube;
  for (int i = 0; i < uCount; i++) {
    vec4 b = texelFetch(uDrops, ivec2(i, 0), 0);
    vec4 m = texelFetch(uDrops, ivec2(i, 1), 0);
    float far = length(p - b.xy) - b.w;
    round = min(round, far - m.w * .1);
    // Drops that cling draw a skirt of film along with them
    if (b.z > .5) film += b.w * .3 * exp(-(far + b.w) * (far + b.w) / 620.);
    under = min(under, length(p - b.xy - vec2(1.5, 5.)) - b.w - m.w * .3);
    if (near < NEAR && far < m.w * 1.1 + MELT) {
      ball[near] = vec4(b.xy, 0., b.w);
      pull[near] = m;
      side[near] = texelFetch(uDrops, ivec2(i, 2), 0);
      near++;
    }
  }
  film = min(film, 5.);
  if (film > .2) {
    // A film that runs out takes its light and shadow with it
    float thin = 16. * (1. - smoothstep(.2, 2.6, film));
    round = min(round, abs(box(p)) - film + thin);
    under = min(under, abs(box(p - vec2(1., 4.))) - film + thin);
  }

  vec4 c;
  if (uDark > .5) {
    float glow = 1. - clamp(round / 15., 0., 1.);
    c = vec4(pow(uSheen, vec3(1. / 2.2)), .4) * glow * glow * .12;
  }
  else {
    float fall = 1. - clamp((under + 3.) / 11., 0., 1.);
    c = vec4(vec3(.02, .025, .05) * .34, .34) * fall * fall;
  }
  if (near > 0 || round < 2. || film > .2) {
    float z = uTop, best = 1e3, at = 0.;
    for (int i = 0; i < 40; i++) {
      float d = map(vec3(p, z));
      if (d < best) { best = d; at = z; }
      if (d < .04 || z < 0.) break;
      z -= max(d * .82, .12);
    }
    float cover = clamp(.5 - (best - .25) * uDpr, 0., 1.);
    if (cover > 0.) {
      vec3 s = vec3(p, max(at, 0.));
      vec2 e = vec2(.35, -.35);
      vec3 n = normalize(e.xyy * map(s + e.xyy) + e.yyx * map(s + e.yyx) + e.yxy * map(s + e.yxy) + e.xxx * map(s + e.xxx) + vec3(0., 0., 1e-4));
      if (n.z < .03) n = normalize(vec3(n.xy, .03));
      float open = .3 + .7 * clamp(map(s + n * 5.) / 5., 0., 1.);
      c = mix(c, vec4(expose(wet(n, vec3(0., 0., 1.), open, .03)), 1.), cover);
    }
  }
  vec2 rim = min(px, uSize - px);
  color = c * outside * smoothstep(0., 14., min(rim.x, rim.y));
}`

interface Pulse { s: number, power: number, age: number }

/** A drop on the outline: it has a home there, and slides away from it when a pole pulls */
interface Bead { home: number, s: number, vs: number, r: number, vr: number, tall: number, vt: number, size: number, x: number, y: number, horns: number[], gone: boolean, wait: number }
/** A drop in the air */
interface Free { x: number, y: number, vx: number, vy: number, r: number, tall: number, age: number, wait: number, mode: 'in' | 'out' }

const PULSE = 1.6

const NONE = [0, 0, 0, 0]
/** Length of the side horns, and the angle they stand at */
function horns() {
  const a = rand(0.68, 0.95)
  return [rand(0.36, 0.66), Math.cos(a), Math.sin(a), rand(0.36, 0.66)]
}

class Beads implements Sim {
  private shape: Subject['shape'] | undefined
  private beads: Bead[] = []
  private free: Free[] = []
  private pulses: Pulse[] = []
  private data = new Float32Array(MAX * 3 * 4)
  private hold = 0
  private holdGoal = 0
  private inflow = 0
  private draining = 0
  private tube = 0
  private at: EdgePoint = { x: 0, y: 0, nx: 0, ny: 0 }

  constructor(private s: Subject, private glass: Glass) {}

  private fit() {
    const g = this.s.shape
    if (this.shape === g) return
    const old = this.shape
    this.shape = g
    const n = Math.round(clamp(g.perimeter / SPACE, 6, MAX_BEADS))
    if (old && this.beads.length === n) {
      const k = g.perimeter / old.perimeter
      for (const b of this.beads) {
        b.home *= k
        b.s *= k
      }
      return
    }
    this.beads = Array.from({ length: n }, (_, i) => {
      const home = (i + rand(0.3, 0.7)) / n * g.perimeter
      return { home, s: home, vs: 0, r: 0, vr: 0, tall: 0, vt: 0, size: rand(0.78, 1.16) * clamp(g.perimeter / n / SPACE, 0.8, 1.25), x: 0, y: 0, horns: horns(), gone: false, wait: 0 }
    })
  }

  private apart(a: number, b: number) {
    const p = this.s.shape.perimeter
    return ((a - b) % p + p * 1.5) % p - p / 2
  }

  private nearest(x: number, y: number) {
    const g = this.s.shape
    const k = Math.max(1, 1.02 / Math.max(Math.abs(x) / (g.w / 2), Math.abs(y) / (g.h / 2), 0.05))
    let best = 0
    let dist = Infinity
    for (let i = 0; i < 96; i++) {
      const s = i / 96 * g.perimeter
      const e = edgeAt(g, s, this.at)
      const d = (e.x - x * k) ** 2 + (e.y - y * k) ** 2
      if (d < dist) {
        dist = d
        best = s
      }
    }
    return best
  }

  fire({ preset, x, y, power }: Shot) {
    this.fit()
    const { shape: g, room } = this.s
    if (preset === 'spike') {
      if (this.pulses.length > 3) this.pulses.shift()
      for (const b of this.beads) b.gone = false
      this.pulses.push({ s: this.nearest(x, y), power, age: 0 })
      return
    }
    if (preset === 'attract') {
      this.holdGoal = 1
      this.draining = 0
      this.inflow = 1
      for (const b of this.beads) b.gone = false
      const n = Math.round(clamp(g.perimeter / 38, 6, 13))
      const turn = rand(0, 1)
      for (let i = 0; i < n && this.free.length < MAX_FREE; i++) {
        const e = edgeAt(g, (i + turn + rand(-0.3, 0.3)) / n * g.perimeter, this.at)
        const far = room * rand(0.6, 0.78)
        const side = rand(-24, 24)
        this.free.push({
          x: e.x + e.nx * far - e.ny * side, y: e.y + e.ny * far + e.nx * side, vx: e.ny * side * 1.8, vy: -e.nx * side * 1.8,
          r: rand(6.5, 10.5) * power ** 0.4, tall: 0, age: 0, wait: rand(0, 0.36), mode: 'in',
        })
      }
      return
    }
    // Nothing to let go of yet: swell the beads first, so the release still reads
    this.holdGoal = this.hold = 0
    this.draining = 2
    for (const b of this.beads) {
      b.gone = false
      if (b.r < 3) b.vr += 150
      b.wait = rand(0.04, 0.3) + (0.5 - edgeAt(g, b.s, this.at).y / g.h) * 0.12
    }
  }

  private spring(b: Bead, r: number, tall: number, dt: number) {
    const n = Math.ceil(dt / 0.006)
    const st = dt / n
    for (let i = 0; i < n; i++) {
      b.vr += ((r - b.r) * 230 - b.vr * 17) * st
      b.r = Math.max(0, b.r + b.vr * st)
      b.vt += ((tall - b.tall) * (tall > b.tall ? 420 : 210) - b.vt * 15) * st
      b.tall = Math.max(0, b.tall + b.vt * st)
    }
  }

  private cling(dt: number) {
    const { s } = this
    const g = s.shape
    const deep = Math.max(0, -distance(g, s.pole.x, s.pole.y))
    const poleS = s.pull > 0.01 ? this.nearest(s.pole.x, s.pole.y) : 0
    const most = Math.min(27, s.room * 0.37)
    let motion = 0
    for (const b of this.beads) {
      if (b.gone && !this.draining) b.gone = false
      const e = edgeAt(g, b.s, this.at)
      if (this.draining > 0) {
        this.slide(b, e, dt)
        motion = 9
        continue
      }
      let f = 0
      let goal = b.home
      if (s.pull > 0.01) {
        const far = Math.max(0, Math.hypot(b.x - s.pole.x, b.y - s.pole.y) - deep)
        f = s.pull ** 0.7 * 1.15 * Math.exp(-((far / (34 + 22 * s.pull)) ** 2))
        // Beads crowd together around the pole
        const u = this.apart(b.home, poleS)
        goal = poleS + u * (1 - 0.6 * s.pull ** 0.5 * Math.exp(-((u / 105) ** 2)))
      }
      for (const p of this.pulses) {
        const d = this.apart(b.home, p.s)
        const t = p.age - Math.abs(d) / 560
        if (t <= 0) continue
        const on = smooth(0, 0.07, t) * (1 - smooth(0.32, 1, t))
        f = Math.max(f, p.power * on * (0.42 + 0.72 * Math.exp(-((d / 58) ** 2))))
        goal -= d * 0.3 * on * Math.exp(-((d / 58) ** 2))
      }
      b.vs += (this.apart(goal, b.s) * 95 - b.vs * 12) * dt
      b.s += b.vs * dt
      const f2 = smooth(0.1, 0.5, f) * f
      const r = b.size * (this.hold * 10 + f2 * 15 * (1 - this.hold * 0.6))
      const tall = most * Math.max(0, f - 0.14) ** 0.8
      this.spring(b, r, tall, dt)
      this.sit(b, e)
      motion = Math.max(motion, Math.abs(b.vs) * 0.5, Math.abs(b.vr), Math.abs(b.vt) * 0.5)
    }
    return motion
  }

  private sit(b: Bead, e: EdgePoint) {
    b.x = e.x + e.nx * b.r * 0.5
    b.y = e.y + e.ny * b.r * 0.5
  }

  /** Without a field a bead runs down the outline, hangs underneath and lets go */
  private slide(b: Bead, e: EdgePoint, dt: number) {
    if (b.gone) return
    b.wait -= dt
    this.spring(b, b.wait > 0 ? Math.max(b.r, b.size * 9.5) : b.r, 0, dt)
    if (b.wait <= 0) {
      const down = e.nx || (e.ny < 0 ? Math.sign(e.x || 1) * 0.7 : 0)
      b.vs += (down * 1500 - b.vs * 3) * dt
      if (e.ny > 0.3) b.vs *= Math.exp(-dt * 9)
      b.s += b.vs * dt
      this.sit(b, e)
      if (e.ny > 0.6 && b.wait < -0.1) {
        // Beads that hang together leave as one drop
        const other = this.free.find(d => d.mode === 'out' && d.age < 0.18 && Math.abs(d.x - b.x) < 9)
        if (other) other.r = Math.min(14, Math.hypot(other.r, b.r * 0.8))
        else if (this.free.length < MAX_FREE) this.free.push({ x: b.x, y: b.y, vx: b.vs * -0.12 * e.ny, vy: 6, r: b.r, tall: b.tall, age: 0, wait: 0, mode: 'out' })
        b.gone = true
        b.r = b.vr = b.tall = b.vt = b.vs = 0
        b.s = b.home
      }
    }
    else this.sit(b, e)
  }

  private fly(dt: number) {
    const { s, free } = this
    const g = s.shape
    let n = 0
    for (const d of free) {
      if (d.wait > 0) {
        d.wait -= dt
        free[n++] = d
        continue
      }
      d.age += dt
      if (d.mode === 'in') {
        const away = distance(g, d.x, d.y)
        const dx = distance(g, d.x + 1, d.y) - away
        const dy = distance(g, d.x, d.y + 1) - away
        const pull = 760 + 16000 / (Math.max(away, 0) + 14)
        d.vx += (-dx * pull - d.vx * 3) * dt
        d.vy += (-dy * pull - d.vy * 3) * dt
        // It bristles towards the element as it comes closer
        d.tall = 13 * smooth(60, 12, away) * smooth(0, 0.2, d.age)
        if (away < 3 || d.age > 1.4) {
          this.land(d)
          continue
        }
      }
      else {
        d.vy += (d.age < 0.16 ? 160 : 720) * dt
        d.vx *= Math.exp(-dt * 3)
        d.tall *= Math.exp(-dt * 9)
        d.r -= dt * 1.4
        if (d.y > g.h / 2 + s.room + 8 || d.r < 0.6) continue
      }
      d.x += d.vx * dt
      d.y += d.vy * dt
      free[n++] = d
    }
    free.length = n
  }

  private land(d: Free) {
    const s = this.nearest(d.x, d.y)
    for (const b of this.beads) {
      const near = Math.exp(-((this.apart(b.s, s) / 24) ** 2))
      b.vr += near * d.r * 16
      b.vt += near * 210
      b.vs += Math.sign(this.apart(b.s, s) || 1) * near * 60
    }
  }

  step(dt: number) {
    this.fit()
    const { pulses } = this
    for (let i = pulses.length - 1; i >= 0; i--) {
      pulses[i]!.age += dt
      if (pulses[i]!.age > PULSE) pulses.splice(i, 1)
    }
    this.inflow = Math.max(0, this.inflow - dt)
    this.draining = Math.max(0, this.draining - dt)
    if (this.draining > 0 && this.beads.every(b => b.gone)) this.draining = 0
    if (this.inflow < 0.72) this.hold += (this.holdGoal - this.hold) * (1 - Math.exp(-dt * 4))
    if (Math.abs(this.holdGoal - this.hold) < 0.004) this.hold = this.holdGoal
    this.tube += (this.hold * 3.6 - this.tube) * (1 - Math.exp(-dt * (this.holdGoal ? 6 : 5)))
    if (this.tube < 0.05 && !this.holdGoal) this.tube = 0
    const motion = this.cling(dt)
    this.fly(dt)
    if (pulses.length || this.free.length || this.draining > 0 || this.hold !== this.holdGoal || motion > 0.35) return 'flow'
    if (Math.abs(this.hold * 3.6 - this.tube) > 0.01) return 'flow'
    return this.hold || this.beads.some(b => b.r > 0.4) ? 'rest' : 'gone'
  }

  private put(i: number, clings: number, x: number, y: number, r: number, tall: number, side: number[]) {
    const { data, s } = this
    const a = i * 4
    const b = (MAX + i) * 4
    data[a] = x
    data[a + 1] = y
    data[a + 2] = clings
    data[a + 3] = r
    // The field at this drop: towards a pole outside, otherwise away from the element, and a little up
    let mx = 0
    let my = 0
    const out = distance(s.shape, x, y)
    mx = distance(s.shape, x + 1, y) - out
    my = distance(s.shape, x, y + 1) - out
    if (s.pull > 0.02) {
      const dx = s.pole.x - x
      const dy = s.pole.y - y
      const far = Math.hypot(dx, dy) + 8
      const side = distance(s.shape, s.pole.x, s.pole.y) > 0 ? 1 : -1
      mx += dx / far * side * 1.4 * s.pull
      my += dy / far * side * 1.4 * s.pull
    }
    const n = 1 / Math.hypot(mx, my, 0.2)
    data[b] = mx * n
    data[b + 1] = my * n
    data[b + 2] = 0.2 * n
    data[b + 3] = tall
    data.set(side, (2 * MAX + i) * 4)
  }

  draw(f: Frame) {
    const { glass, data, s } = this
    if (!glass.ready) return false
    let n = 0
    let top = 6
    for (const b of this.beads) {
      if (b.r < 0.5) continue
      this.put(n++, 1, b.x, b.y, b.r, b.tall, b.horns)
      top = Math.max(top, b.r + b.tall * 1.1 + 2)
    }
    for (const d of this.free) {
      if (d.wait > 0) continue
      const r = d.r * (d.mode === 'in' ? smooth(0, 0.18, d.age) : 1)
      this.put(n++, 0, d.x, d.y, r, d.tall, NONE)
      top = Math.max(top, r + d.tall * 1.1 + 2)
    }
    glass.render(f, s, MAX_PIXELS, () => {
      glass.data('uDrops', 0, MAX, 3, data)
      glass.set('uTube', this.tube)
      glass.set('uTop', top)
      glass.gl!.uniform1i(glass.loc('uCount'), n)
    })
    return true
  }
}

let shared: Glass | undefined

function createBeads(): Engine {
  let own: Glass | undefined
  return {
    create(s) {
      if (!own) {
        if (!shared || (!shared.ready && !shared.users)) shared = new Glass(FRAGMENT)
        own = shared
        own.users++
      }
      return new Beads(s, own)
    },
    clear() {
      own?.leave()
      own = undefined
    },
  }
}

/** Ferrofluid as beads on a wire: heavy drops that slide along the outline, melt together and stretch into horns */
export function useFerrofluidOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FerrofluidOptions> = {},
) {
  return useFerrofluidField(canvas, target, options, createBeads())
}
