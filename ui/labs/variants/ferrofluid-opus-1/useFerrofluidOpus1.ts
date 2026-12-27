import type { MaybeRefOrGetter, Ref } from 'vue'
import { clamp, distance, edgeAt, Glass, rand, smooth, STUDIO, useFerrofluidField, type EdgePoint, type Engine, type FerrofluidOptions, type Frame, type Shot, type Sim, type Subject } from './field'

export type { FerrofluidBurst, FerrofluidOptions, FerrofluidOrigin, FerrofluidPreset } from './field'

/** Points of the film round the outline; also the width of the data texture, so the cap on needles */
const N = 128
const MAX_DROPS = 32
const ROWS = 5
const PITCH = 10.5
const MAX_PIXELS = 1_000_000

/*
 * Every body is a function Q(x, y) = z²: the squared height of a round surface over the page. A film is a
 * bead along the outline, a needle a tapering cone, a drop a ball with a tail. Joined with a soft maximum
 * they become one skin, and the slope of Q gives an exact normal without marching a ray.
 */
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 color;
uniform vec2 uSize, uCentre, uHalf;
uniform float uDpr, uRadius, uPerimeter, uPitch;
uniform int uNeedles, uDrops;
uniform sampler2D uData;
${STUDIO}
const float SOFT = 5.;

float along(vec2 p, out vec2 n) {
  vec2 c = uHalf - uRadius;
  float arc = 1.5707963 * uRadius;
  vec2 q = clamp(p, -c, c), o = p - q;
  if (dot(o, o) < 1e-6) {
    vec2 left = c - abs(p);
    o = left.y < left.x ? vec2(0., p.y < 0. ? -1. : 1.) : vec2(p.x < 0. ? -1. : 1., 0.);
    q = o.x == 0. ? vec2(p.x, c.y * o.y) : vec2(c.x * o.x, p.y);
  }
  n = normalize(o);
  float turned = 0.;
  if (o.x < 0. || (o.x == 0. && o.y > 0.)) { o = -o; q = -q; turned = uPerimeter * .5; }
  if (o.y <= 0.) return turned + q.x + c.x + uRadius * atan(o.x, max(-o.y, 1e-6)) + (o.x > 0. ? q.y + c.y : 0.);
  return turned + 2. * c.x + arc + 2. * c.y + uRadius * atan(o.y, o.x) + c.x - q.x;
}
float box(vec2 p) {
  vec2 q = abs(p) - uHalf + uRadius;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
}
// Thickness of the film and its slope along the outline
vec2 film(float s) {
  float x = s / uPerimeter * float(${N}) - .5;
  float i = floor(x), f = x - i;
  float g = 1. - f;
  vec4 w = vec4(g * g * g, 4. - 3. * f * f * (2. - f), 4. - 3. * g * g * (2. - g), f * f * f) / 6.;
  vec4 d = vec4(-g * g, f * (3. * f - 4.), g * (4. - 3. * g), f * f) * .5;
  vec4 v;
  for (int k = 0; k < 4; k++) v[k] = texelFetch(uData, ivec2((int(i) + k - 1 + ${N}) % ${N}, 0), 0).x;
  return vec2(dot(v, w), dot(v, d) * float(${N}) / uPerimeter);
}
// 'size' is the thickness of a body: a thin one fades away instead of leaving an edge
void join(inout vec4 sum, float q, vec2 g, float size) {
  float w = smoothstep(.02, 1.2, size) * exp(clamp(q / SOFT, -60., 40.));
  sum += vec4(g, 1., size) * w;
}
// xy: slope of Q, z: Q, w: thickness of what is nearest
vec4 body(vec2 p) {
  vec4 sum = vec4(0., 0., 1e-28, 0.);
  vec2 n;
  float s = along(p, n);
  vec2 t = vec2(-n.y, n.x);
  vec2 h = film(s);
  float lap = min(h.x, 1.7);
  float off = box(p) - (h.x - lap);
  if (h.x > .02) join(sum, h.x * h.x - off * off, 2. * h.x * h.y * t - 2. * off * (n - t * h.y * step(1.7, h.x)), h.x);
  int at = int(floor(s / uPitch));
  for (int k = -6; k <= 6; k++) {
    int j = (at + k + uNeedles * 2) % uNeedles;
    vec4 e = texelFetch(uData, ivec2(j, 1), 0);
    vec4 r = texelFetch(uData, ivec2(j, 2), 0);
    if (r.x < .05) continue;
    vec2 ab = e.zw - e.xy, d = p - e.xy;
    float ll = max(dot(ab, ab), .01);
    float u = clamp(dot(d, ab) / ll, 0., 1.);
    vec2 q = d - ab * u;
    float left = 1. - u;
    float w = r.x * pow(left, r.z) + r.y;
    vec2 g = -2. * q;
    if (u > 0. && u < 1.) g -= 2. * w * r.x * r.z * pow(left, r.z - 1.) * ab / ll;
    join(sum, w * w - dot(q, q), g, r.x);
  }
  for (int j = 0; j < uDrops; j++) {
    vec4 e = texelFetch(uData, ivec2(j, 3), 0);
    vec4 r = texelFetch(uData, ivec2(j, 4), 0);
    vec2 ab = e.zw - e.xy, d = p - e.xy;
    float ll = max(dot(ab, ab), .01);
    float u = clamp(dot(d, ab) / ll, 0., 1.);
    vec2 q = d - ab * u;
    float end = r.y * .62;
    float w = r.x + (end - r.x) * u * u;
    vec2 g = -2. * q;
    if (u > 0. && u < 1.) g += 4. * w * (end - r.x) * u * ab / ll;
    join(sum, w * w - dot(q, q), g, r.y);
    d = p - e.zw;
    join(sum, r.y * r.y - dot(d, d), -2. * d, r.y);
  }
  return vec4(sum.xy / sum.z, log(sum.z) * SOFT, sum.w / sum.z);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 p = px - uCentre;
  vec4 b = body(p);
  float slope = length(b.xy) + .4;
  float d = b.z / slope;
  float cover = clamp(d * uDpr + .5, 0., 1.);
  vec4 c = vec4(0.);
  // What the fluid does to the page: a contact shadow on light, spilled sheen on dark
  if (uDark > .5) {
    float near = 1. - min(sqrt(max(-b.z, 0.)) / 17., 1.);
    float glow = near * near * .16 * smoothstep(.3, 3.5, b.w);
    c = vec4(pow(uSheen, vec3(1. / 2.2)) * glow, glow * .4);
  }
  else {
    vec4 below = body(p - vec2(1.5, 5.));
    float near = 1. - min(sqrt(max(-below.z, 0.)) / 12., 1.);
    c = vec4(vec3(.02, .025, .05) * .34, .34) * near * near * smoothstep(.3, 3.5, below.w);
  }
  if (cover > 0.) {
    float z = sqrt(max(b.z, 0.) + .15);
    vec3 n = normalize(vec3(-b.xy * .5, z));
    float open = mix(.72, 1., smoothstep(0., 9., b.z));
    vec3 fluid = expose(wet(n, vec3(0., 0., 1.), open, .55 / (z + .8)));
    c = mix(c, vec4(fluid, 1.), cover);
  }
  vec2 rim = min(px, uSize - px);
  color = c * smoothstep(0., 14., min(rim.x, rim.y));
}`

interface Pulse { s: number, power: number, age: number }
interface Drop {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  /** Where its tail ends */
  tx: number
  ty: number
  tail: number
  age: number
  /** Seconds before it shows */
  wait: number
  /** In: pulled towards the outline; hang: gathering underneath; out: falling away */
  mode: 'in' | 'hang' | 'out'
  site: number
}

const PULSE = 1.5

class Crown implements Sim {
  private h = new Float32Array(N)
  private v = new Float32Array(N)
  private next = new Float32Array(N)
  private edge: EdgePoint[] = Array.from({ length: N }, () => ({ x: 0, y: 0, nx: 0, ny: 0 }))
  /** Strength of the field per point, and how far it leans along the outline */
  private field = new Float32Array(N)
  private pulses: Pulse[] = []
  private drops: Drop[] = []
  private count = 0
  private pitch = PITCH
  private len = new Float32Array(N)
  private lenV = new Float32Array(N)
  private lean = new Float32Array(N)
  private leanV = new Float32Array(N)
  private vary = Float32Array.from({ length: N }, () => Math.random())
  private data = new Float32Array(N * ROWS * 4)
  private shape: Subject['shape'] | undefined
  private sites: { s: number, mass: number, dry: number }[] = []
  private coat = 0
  private coatGoal = 0
  private draining = 0
  private power = 1
  private at: EdgePoint = { x: 0, y: 0, nx: 0, ny: 0 }

  constructor(private s: Subject, private glass: Glass) {}

  private fit() {
    const g = this.s.shape
    if (this.shape === g) return
    this.shape = g
    for (let i = 0; i < N; i++) edgeAt(g, (i + 0.5) / N * g.perimeter, this.edge[i]!)
    this.count = Math.min(N, Math.max(13, Math.round(g.perimeter / PITCH)))
    this.pitch = g.perimeter / this.count
    const bottom = g.perimeter / 2
    const wide = g.w - 2 * g.r
    const n = Math.max(2, Math.round(g.w / 28))
    this.sites = Array.from({ length: n }, (_, i) => ({ s: bottom + wide * (i + 0.5 + rand(-0.22, 0.22)) / n, mass: 0, dry: 0 }))
  }

  private nearest(x: number, y: number) {
    // A point inside is first pushed out along the ray from the centre
    const g = this.s.shape
    const k = Math.max(1, 1.02 / Math.max(Math.abs(x) / (g.w / 2), Math.abs(y) / (g.h / 2), 0.05))
    let best = 0
    let dist = Infinity
    for (let i = 0; i < N; i++) {
      const e = this.edge[i]!
      const d = (e.x - x * k) ** 2 + (e.y - y * k) ** 2
      if (d < dist) {
        dist = d
        best = i
      }
    }
    return best / N * g.perimeter
  }

  private apart(a: number, b: number) {
    const p = this.s.shape.perimeter
    const d = ((a - b) % p + p * 1.5) % p - p / 2
    return d
  }

  fire({ preset, x, y, power }: Shot) {
    this.fit()
    const { shape: g, room } = this.s
    this.power = power
    if (preset === 'spike') {
      if (this.pulses.length > 3) this.pulses.shift()
      this.pulses.push({ s: this.nearest(x, y), power, age: 0 })
      return
    }
    if (preset === 'attract') {
      this.draining = 0
      this.coatGoal = 1
      const n = Math.round(clamp(g.perimeter / 34, 7, 20))
      const turn = rand(0, 1)
      for (let i = 0; i < n; i++) {
        const e = edgeAt(g, (i + turn + rand(-0.25, 0.25)) / n * g.perimeter, this.at)
        const far = room * rand(0.6, 0.86)
        const side = rand(-26, 26)
        const px = e.x + e.nx * far - e.ny * side
        const py = e.y + e.ny * far + e.nx * side
        this.add({ x: px, y: py, vx: e.ny * side * 1.6, vy: -e.nx * side * 1.6, r: rand(4, 7.4) * power ** 0.4, wait: rand(0, 0.34), mode: 'in' })
      }
      return
    }
    // Nothing to let go of yet: give it a coat first, so the release still reads
    let total = 0
    for (let i = 0; i < N; i++) total += this.h[i]!
    if (total / N < 1.5) for (let i = 0; i < N; i++) this.v[i]! += 60
    this.coatGoal = 0
    this.draining = 2.6
  }

  private add(d: Partial<Drop> & { x: number, y: number, mode: Drop['mode'] }) {
    if (this.drops.length >= MAX_DROPS) return
    this.drops.push({ vx: 0, vy: 0, r: 4, tx: d.x, ty: d.y, tail: 0, age: 0, wait: 0, site: -1, ...d })
  }

  /** The field along the outline: the magnet, and the fronts of the pulses */
  private magnetise() {
    const { field, edge, s } = this
    const g = s.shape
    const inside = Math.max(0, -distance(g, s.pole.x, s.pole.y))
    const reach = 30 + 16 * s.pull
    const ds = g.perimeter / N
    for (let i = 0; i < N; i++) {
      const e = edge[i]!
      let f = 0
      if (s.pull > 0.01) {
        const d = Math.max(0, Math.hypot(e.x - s.pole.x, e.y - s.pole.y) - inside)
        f = s.pull * 1.15 * Math.exp(-((d / reach) ** 2))
      }
      for (const p of this.pulses) {
        const d = Math.abs(this.apart((i + 0.5) * ds, p.s))
        const t = p.age - d / 620
        if (t <= 0) continue
        f = Math.max(f, p.power * smooth(0, 0.09, t) * (1 - smooth(0.22, 0.95, t)) * (0.24 + 0.92 * Math.exp(-((d / 62) ** 2))))
      }
      field[i] = f
    }
  }

  private flow(dt: number) {
    const { h, v, next, field, edge, s } = this
    const g = s.shape
    const ds = g.perimeter / N
    const spread = Math.min(900 / (ds * ds), 60)
    if (this.draining > 0) {
      // Thick film runs faster, down the sides and along the bottom to the nearest drip
      next.set(h)
      for (let i = 0; i < N; i++) {
        const e = edge[i]!
        let u: number
        if (e.ny > 0.75) {
          let near = Infinity
          for (const site of this.sites) {
            const d = this.apart(site.s, (i + 0.5) * ds)
            if (Math.abs(d) < Math.abs(near)) near = d
          }
          u = clamp(near / 6, -1, 1) * 0.6
        }
        else u = e.nx * (1 - Math.abs(e.ny)) + (e.ny < -0.3 ? Math.sign(e.x) * 0.55 : Math.sign(e.x) * Math.max(0, e.ny))
        const q = Math.min(0.45, Math.abs(u) * (46 + 46 * h[i]!) * dt / ds) * h[i]!
        next[i]! -= q
        next[(i + (u > 0 ? 1 : N - 1)) % N]! += q
      }
      const k = Math.min(0.24, dt * spread * 0.35)
      for (let i = 0; i < N; i++) {
        h[i] = Math.max(0, next[i]! + (next[(i + 1) % N]! + next[(i + N - 1) % N]! - 2 * next[i]!) * k - dt * 0.9)
        v[i]! *= Math.exp(-dt * 6)
        h[i]! += v[i]! * dt
      }
      this.drip(dt)
      return
    }
    for (let i = 0; i < N; i++) {
      const goal = this.coat * 4.6 + field[i]! * 10
      const lap = h[(i + 1) % N]! + h[(i + N - 1) % N]! - 2 * h[i]!
      v[i]! += ((goal - h[i]!) * (goal > h[i]! ? 150 : 90) + lap * spread * 16 - v[i]! * 15) * dt
    }
    for (let i = 0; i < N; i++) h[i] = clamp(h[i]! + v[i]! * dt, 0, 13)
  }

  private drip(dt: number) {
    const { h, s } = this
    const g = s.shape
    const ds = g.perimeter / N
    for (let k = 0; k < this.sites.length; k++) {
      const site = this.sites[k]!
      let got = 0
      for (let i = 0; i < N; i++) {
        const d = Math.abs(this.apart((i + 0.5) * ds, site.s))
        if (d > 9) continue
        const q = Math.max(0, h[i]! - 7, (h[i]! - 1.2) * Math.min(1, dt * 9))
        h[i]! -= q
        got += q * ds
      }
      site.mass += got
      site.dry = got > dt * 3 ? 0 : site.dry + dt
      let hang = this.drops.find(d => d.mode === 'hang' && d.site === k)
      if (!hang && site.mass > 5 && this.drops.length < MAX_DROPS) {
        const e = edgeAt(g, site.s, this.at)
        this.add({ x: e.x, y: e.y, mode: 'hang', site: k, r: 1 })
        hang = this.drops.at(-1)
      }
      if (hang && site.dry < 0.12) hang.r += (Math.min(7, Math.sqrt(site.mass) * 0.68) - hang.r) * Math.min(1, dt * 14)
    }
  }

  /** Lands a drop: its volume thickens the film there and rocks it */
  private land(d: Drop) {
    const g = this.s.shape
    const s = this.nearest(d.x, d.y)
    const ds = g.perimeter / N
    const wide = 9
    const lift = d.r * d.r * Math.PI / (wide * 1.8) * 0.3
    for (let i = 0; i < N; i++) {
      const w = Math.exp(-((this.apart((i + 0.5) * ds, s) / wide) ** 2))
      this.h[i]! += lift * w * 0.6
      this.v[i]! += lift * w * 26
    }
    const j = Math.floor(s / this.pitch) % this.count
    for (let k = -2; k <= 2; k++) this.lenV[(j + k + this.count) % this.count]! += 190 / (1 + Math.abs(k))
  }

  private fall(dt: number) {
    const { drops, s } = this
    const g = s.shape
    let n = 0
    for (const d of drops) {
      if (d.wait > 0) {
        d.wait -= dt
        drops[n++] = d
        continue
      }
      d.age += dt
      if (d.mode === 'in') {
        const e = edgeAt(g, this.nearest(d.x, d.y), this.at)
        const dx = e.x - d.x
        const dy = e.y - d.y
        const far = Math.hypot(dx, dy) + 0.01
        const pull = 900 + 26000 / (far + 14)
        d.vx += (dx / far * pull - d.vx * 3.2) * dt
        d.vy += (dy / far * pull - d.vy * 3.2) * dt
        d.x += d.vx * dt
        d.y += d.vy * dt
        if (distance(g, d.x, d.y) < 2.5 || d.age > 1.4) {
          this.land(d)
          continue
        }
        const v = Math.hypot(d.vx, d.vy) + 0.01
        const tail = Math.min(26, v * 0.05)
        d.tx = d.x - d.vx / v * tail
        d.ty = d.y - d.vy / v * tail
        d.tail = 0.22
      }
      else if (d.mode === 'hang') {
        const site = this.sites[d.site]
        // The last bit is too little to fall and is drawn back up
        if (this.draining <= 0 || (site && site.dry > 0.12)) d.r -= dt * (this.draining <= 0 ? 12 : 7)
        if (d.r < 0.4 && d.age > 0.3) {
          if (site) site.mass = 0
          continue
        }
        const e = edgeAt(g, site?.s ?? g.perimeter / 2, this.at)
        d.tx = e.x
        d.ty = e.y - 1
        d.tail = 0.9
        d.x = e.x
        d.y += (e.y + d.r * 1.5 + (d.r > 4 ? (d.r - 4) * 3 : 0) - d.y) * Math.min(1, dt * 12)
        if (d.r > 5.1 + this.vary[d.site]! * 1.3) {
          d.mode = 'out'
          d.age = 0
          d.vy = 20
          if (site) site.mass = 0
        }
      }
      else {
        d.vy += 620 * dt
        d.y += d.vy * dt
        d.x += d.vx * dt
        // The thread stretches, thins and snaps back into the drop
        const snap = smooth(0.1, 0.3, d.age)
        d.tail = 0.42 * (1 - snap) ** 2
        d.ty += (d.y - d.r * 1.1 - d.ty) * snap * Math.min(1, dt * 30)
        if (d.y > g.h / 2 + s.room + 6) continue
      }
      drops[n++] = d
    }
    drops.length = n
  }

  private bristle(dt: number, time: number) {
    const { s, count, pitch, field, len, lenV, lean, leanV, vary } = this
    const g = s.shape
    let motion = 0
    const holding = this.coat * (this.draining > 0 ? 0 : 1)
    for (let j = 0; j < count; j++) {
      const at = ((j + 0.5) * pitch / g.perimeter * N - 0.5 + N) % N
      const i = Math.floor(at)
      const t = at - i
      const f = field[i]! * (1 - t) + field[(i + 1) % N]! * t
      const film = this.h[i]! * (1 - t) + this.h[(i + 1) % N]! * t
      // Below a critical field the surface stays smooth; past it needles stand up at once
      const past = Math.max(0, f - 0.13)
      const tall = Math.min(s.room - 14, 40)
      let goal = tall * past ** 0.72 * (0.74 + 0.5 * vary[j]!) * (j % 2 ? 1 : 0.72)
      goal = Math.max(goal, holding * (7 + 6 * vary[j]!) * (j % 2 ? 1 : 0.7))
      goal *= smooth(0.6, 2.4, film)
      const n = Math.max(1, Math.ceil(dt / 0.006))
      const e = edgeAt(g, (j + 0.5) * pitch, this.at)
      let to = 0
      if (s.pull > 0.02) {
        const dx = s.pole.x - e.x
        const dy = s.pole.y - e.y
        const far = Math.hypot(dx, dy) + 6
        // Along the field line: towards a pole outside, away from one inside
        const side = (dx * -e.ny + dy * e.nx) / far
        const out = distance(g, s.pole.x, s.pole.y) > 0 ? 1 : -0.6
        to += side * out * clamp(field[i]! * 1.4)
      }
      for (const p of this.pulses) {
        const d = this.apart((j + 0.5) * pitch, p.s)
        to += clamp(d / 70, -1, 1) * 0.55 * Math.exp(-p.age * 2)
      }
      to = clamp(to, -0.85, 0.85)
      for (let k = 0; k < n; k++) {
        const st = dt / n
        lenV[j]! += ((goal - len[j]!) * (goal > len[j]! ? 420 : 190) - lenV[j]! * 17) * st
        len[j] = Math.max(0, len[j]! + lenV[j]! * st)
        leanV[j]! += ((to - lean[j]!) * 260 - leanV[j]! * 13) * st
        lean[j]! += leanV[j]! * st
      }
      motion = Math.max(motion, Math.abs(lenV[j]!), Math.abs(leanV[j]!) * 10)
      this.place(j, e, film, len[j]!, lean[j]!, time)
    }
    return motion
  }

  /** Writes needle `j` into the texture */
  private place(j: number, e: EdgePoint, film: number, len: number, lean: number, time: number) {
    const { data } = this
    const a = (N + j) * 4
    const b = (2 * N + j) * 4
    if (len < 0.4) {
      data[b] = 0
      return
    }
    const shiver = Math.sin(time * 31 + j * 2.4) * Math.min(1, Math.abs(this.lenV[j]!) / 260) * 0.06
    const w = lean + shiver
    const wide = Math.min(1, len / 5) * Math.min(this.pitch * 0.78, 2.6 + len * 0.2)
    // Rooted deep enough in the film, without bulging over the element
    const root = Math.max(film - 2.6, wide - 1.2)
    const norm = Math.hypot(1, w)
    const nx = (e.nx - e.ny * w) / norm
    const ny = (e.ny + e.nx * w) / norm
    data[a] = e.x + e.nx * root
    data[a + 1] = e.y + e.ny * root
    data[a + 2] = e.x + e.nx * root + nx * (len + 1.5)
    data[a + 3] = e.y + e.ny * root + ny * (len + 1.5)
    data[b] = wide
    data[b + 1] = 0.8
    data[b + 2] = 1.7
  }

  step(dt: number, time: number) {
    this.fit()
    const { pulses, h, v } = this
    for (let i = pulses.length - 1; i >= 0; i--) {
      pulses[i]!.age += dt
      if (pulses[i]!.age > PULSE) pulses.splice(i, 1)
    }
    // The coat closes once the first drops have landed
    this.coat += (this.coatGoal - this.coat) * (1 - Math.exp(-dt * (this.coatGoal ? 2.6 : 9)))
    if (Math.abs(this.coat - this.coatGoal) < 0.004) this.coat = this.coatGoal
    this.draining = Math.max(0, this.draining - dt)
    this.magnetise()
    const n = Math.ceil(dt / 0.005)
    for (let k = 0; k < n; k++) this.flow(dt / n)
    this.fall(dt)
    const motion = this.bristle(dt, time)
    let speed = 0
    let most = 0
    for (let i = 0; i < N; i++) {
      this.data[i * 4] = h[i]!
      speed = Math.max(speed, Math.abs(v[i]!))
      most = Math.max(most, h[i]!)
    }
    if (pulses.length || this.drops.length || this.draining > 0) return 'flow'
    if (this.coat !== this.coatGoal || motion > 0.6 || speed > 0.25) return 'flow'
    return most > 0.05 ? 'rest' : 'gone'
  }

  draw(f: Frame) {
    const { glass, data, drops, s } = this
    if (!glass.ready) return false
    let n = 0
    for (const d of drops) {
      if (d.wait > 0) continue
      const a = (3 * N + n) * 4
      const b = (4 * N + n) * 4
      const grow = d.mode === 'in' ? smooth(0, 0.16, d.age) : 1
      data[a] = d.tx
      data[a + 1] = d.ty
      data[a + 2] = d.x
      data[a + 3] = d.y
      data[b] = Math.max(0.3, d.r * d.tail) * grow
      data[b + 1] = d.r * grow
      n++
    }
    glass.render(f, s, MAX_PIXELS, () => {
      glass.data('uData', 0, N, ROWS, data)
      glass.set('uPerimeter', s.shape.perimeter)
      glass.set('uPitch', this.pitch)
      glass.gl!.uniform1i(glass.loc('uNeedles'), this.count)
      glass.gl!.uniform1i(glass.loc('uDrops'), n)
    })
    return true
  }
}

let shared: Glass | undefined

function createCrown(): Engine {
  let own: Glass | undefined
  return {
    create(s) {
      if (!own) {
        if (!shared || (!shared.ready && !shared.users)) shared = new Glass(FRAGMENT)
        own = shared
        own.users++
      }
      return new Crown(s, own)
    },
    clear() {
      own?.leave()
      own = undefined
    },
  }
}

/** Ferrofluid as a skin: a bead of black fluid along the outline that grows needles along the field lines */
export function useFerrofluidOpus1(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FerrofluidOptions> = {},
) {
  return useFerrofluidField(canvas, target, options, createCrown())
}
