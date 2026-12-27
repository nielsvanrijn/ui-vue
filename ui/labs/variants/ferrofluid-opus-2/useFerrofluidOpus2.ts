import type { MaybeRefOrGetter, Ref } from 'vue'
import { clamp, distance, edgeAt, Glass, rand, smooth, STUDIO, useFerrofluidField, type EdgePoint, type Engine, type FerrofluidOptions, type Frame, type Shot, type Sim, type Subject } from './field'

export type { FerrofluidBurst, FerrofluidOptions, FerrofluidOrigin, FerrofluidPreset } from './field'

const CELL = 3.2
/** Distance between two peaks */
const PITCH = 14
const MAX_CELLS = 13_000
const MAX_PIXELS = 460_000

/*
 * The page is the floor and we look at it from the front, so a point at height z shows z * TILT higher up.
 * One ray per pixel walks down through the relief: a pool as wide as the wet cells, with a cone on every
 * peak of the lattice.
 */
const FRAGMENT = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 uSize, uCentre, uHalf, uGrid, uOrigin;
uniform vec3 uPole;
uniform float uDpr, uRadius, uCell, uTall, uPitch;
uniform sampler2D uWet;
uniform highp sampler2D uPeaks;
${STUDIO}
const float TILT = .8;
const float BASE = 5.;

float box(vec2 p) {
  vec2 q = abs(p) - uHalf + uRadius;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
}
float tap(vec2 g) {
  return texture(uWet, clamp(g, vec2(.5), uGrid - .5) / uGrid).x;
}
// Cubic B-spline from four filtered taps: a mirror shows every kink of a linear one
float smoothTap(vec2 g) {
  vec2 i = floor(g - .5) + .5, f = g - i, e = 1. - f;
  vec2 w0 = e * e * e / 6., w1 = (4. - 3. * f * f * (2. - f)) / 6., w2 = (4. - 3. * e * e * (2. - e)) / 6., w3 = f * f * f / 6.;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 lo = i - 1. + w1 / a, hi = i + 1. + w3 / b;
  return (tap(lo) * a.x + tap(vec2(hi.x, lo.y)) * b.x) * a.y + (tap(vec2(lo.x, hi.y)) * a.x + tap(hi) * b.x) * b.y;
}
float peaks(vec2 p, float z) {
  vec2 q = p - uOrigin;
  int row = int(floor(q.y / (uPitch * .866)));
  float sum = 0.;
  for (int j = row; j < row + 2; j++) {
    int col = int(floor(q.x / uPitch - .5 * float(j & 1)));
    for (int i = col; i < col + 2; i++) {
      vec4 k = texelFetch(uPeaks, ivec2(i, j), 0);
      if (k.z < .1) continue;
      // Field lines fan out, so the outer peaks lean away from the pole
      vec2 c = k.xy + (k.xy - uPole.xy) * uPole.z * min(z, k.z);
      float r = sqrt(dot(p - c, p - c) + .7) - .8;
      float x = max(1. - r / k.w, 0.);
      sum += k.z * x * x * (.45 + .55 * x);
    }
  }
  return sum;
}
float relief(float full, vec2 p, float z) {
  float x = clamp((full - .5) * 2.3, 0., 1.);
  if (x <= 0.) return 0.;
  float lip = sqrt(1. - (1. - x) * (1. - x));
  float d = box(p);
  float h = lip * (BASE + 3.5 * exp(-max(d, 0.) / 4.)) + x * peaks(p, z);
  // In front of the element peaks stay low enough not to stand before it
  float front = p.y - uHalf.y;
  if (front > 0. && abs(p.x) < uHalf.x + 12.) {
    float cap = (front + 5.) / TILT;
    h = cap * (1. - exp(-h / cap));
  }
  return h;
}
float rough(vec2 p, float z) { return relief(tap((p - uOrigin) / uCell), p, z); }
float fine(vec2 p, float z) { return relief(smoothTap((p - uOrigin) / uCell), p, z); }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 p = px - uCentre;
  float outside = clamp(box(p) * uDpr + .5, 0., 1.);
  color = vec4(0.);
  if (outside <= 0.) return;

  float top = uTall * 1.2 + BASE + 2.;
  float z = top, dz = top / 26., gap = 9.;
  bool hit = false;
  for (int i = 0; i < 26; i++) {
    float h = rough(p + vec2(0., z * TILT), z);
    if (z <= h) { hit = true; break; }
    if (h > .6) gap = min(gap, z - h);
    z -= dz;
  }
  if (hit) {
    float a = z, b = z + dz;
    for (int i = 0; i < 6; i++) {
      float m = (a + b) * .5;
      if (m <= fine(p + vec2(0., m * TILT), m)) a = m; else b = m;
    }
    z = a;
  }

  vec4 floorTint = vec4(0.);
  if (uDark < .5) {
    float shade = tap((p + vec2(-2., -5.) - uOrigin) / uCell) + tap((p + vec2(-1., -2.) - uOrigin) / uCell);
    floorTint = vec4(vec3(.02, .025, .05) * .3, .3) * smoothstep(.1, 1.3, shade);
  }
  else {
    float spill = tap((p - uOrigin) / uCell);
    floorTint = vec4(pow(uSheen, vec3(1. / 2.2)), .4) * .1 * smoothstep(0., .5, spill);
  }

  float cover = hit ? 1. : clamp(1. - gap * uDpr * .3, 0., 1.);
  if (!hit) z = 0.;
  vec2 at = p + vec2(0., z * TILT);
  vec3 fluid = vec3(0.);
  if (cover > 0.) {
    float e = .45, h = fine(at, z);
    vec3 n = normalize(vec3(fine(at - vec2(e, 0.), z) - fine(at + vec2(e, 0.), z), fine(at - vec2(0., e), z) - fine(at + vec2(0., e), z), 2. * e));
    vec3 v = normalize(vec3(0., TILT, 1.));
    if (dot(n, v) < .05) n = normalize(n + v * (.05 - dot(n, v)));
    // Lamps lean back a little, so flat fluid stays black and only slopes catch them
    mat3 turn = mat3(1., 0., 0., 0., .985, -.17, 0., .17, .985);
    // Valleys between peaks see less of the room
    float around = (rough(at + vec2(6., 0.), z) + rough(at - vec2(6., 0.), z) + rough(at + vec2(0., 6.), z) + rough(at - vec2(0., 6.), z)) * .25;
    float open = mix(1., .3, smoothstep(0., 9., around - h));
    fluid = expose(wet(turn * n, turn * v, open, .04));
  }
  vec4 c = mix(floorTint, vec4(fluid, 1.), cover);
  vec2 rim = min(px, uSize - px);
  color = c * outside * smoothstep(0., 14., min(rim.x, rim.y));
}`

interface Pulse { x: number, y: number, depth: number, power: number, age: number }
/** A blob on its way over the page; it leaves fluid where it passes */
interface Runner { x: number, y: number, vx: number, vy: number, r: number, age: number, wait: number, mode: 'in' | 'out' }

const PULSE = 1.5
/** Growth and spread of the wet area, per second and in cells */
const GROW = 150
const SPREAD = 85

class Pool implements Sim {
  private w = 0
  private h = 0
  private cell = CELL
  private ox = 0
  private oy = 0
  private shape: Subject['shape'] | undefined
  private room = 0
  /** How far the pool reaches past the outline while it is held */
  private brim = 0
  /** Coverage: 1 is fluid, 0 is dry, with a front that keeps its own width */
  private wet = new Float32Array(0)
  private next = new Float32Array(0)
  private drive = new Float32Array(0)
  private dist = new Float32Array(0)
  /** The lattice: place and height of every peak, and the speed of that height */
  private cols = 0
  private rows = 0
  private peaks = new Float32Array(0)
  private speed = new Float32Array(0)
  private vary = new Float32Array(0)
  private pole = { x: 0, y: 0, fan: 0 }
  private deep = 0
  private pulses: Pulse[] = []
  private runners: Runner[] = []
  private hold = 0
  private holdGoal = 0
  private draining = 0
  private inflow = 0
  private calm = 0
  private at: EdgePoint = { x: 0, y: 0, nx: 0, ny: 0 }

  constructor(private s: Subject, private glass: Glass) {}

  private fit() {
    const { shape: g, room } = this.s
    if (this.shape === g && Math.abs(room - this.room) < 0.5) return
    this.shape = g
    this.room = room
    this.brim = clamp(9 + Math.min(g.w, g.h) * 0.2, 14, 32)
    const wide = g.w + room * 2
    const high = g.h + room * 2
    this.cell = Math.max(CELL, Math.sqrt(wide * high / MAX_CELLS))
    const w = this.w = Math.ceil(wide / this.cell) + 4
    const h = this.h = Math.ceil(high / this.cell) + 4
    this.ox = -w * this.cell / 2
    this.oy = -h * this.cell / 2
    for (const key of ['wet', 'next', 'drive', 'dist'] as const) this[key] = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = x + y * w
        this.dist[i] = distance(g, this.ox + (x + 0.5) * this.cell, this.oy + (y + 0.5) * this.cell)
        // A resize while the pool is there starts from a full coat instead of a dry page
        if (this.hold > 0.5 && this.dist[i]! < this.brim) this.wet[i] = 1
      }
    }
    this.cols = Math.ceil(w * this.cell / PITCH) + 2
    this.rows = Math.ceil(h * this.cell / (PITCH * 0.866)) + 2
    const n = this.cols * this.rows
    this.peaks = new Float32Array(n * 4)
    this.speed = new Float32Array(n)
    this.vary = Float32Array.from({ length: n }, () => Math.random())
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / this.cols)
      this.peaks[i * 4] = this.ox + (i % this.cols + (row & 1) / 2) * PITCH + rand(-1.6, 1.6)
      this.peaks[i * 4 + 1] = this.oy + row * PITCH * 0.866 + rand(-1.6, 1.6)
    }
  }

  fire({ preset, x, y, power }: Shot) {
    this.fit()
    const { shape: g, room } = this.s
    if (preset === 'spike') {
      if (this.pulses.length > 3) this.pulses.shift()
      const px = clamp(x, -g.w / 2, g.w / 2)
      const py = clamp(y, -g.h / 2, g.h / 2)
      this.pulses.push({ x: px, y: py, depth: Math.max(0, -distance(g, px, py)), power, age: 0 })
      return
    }
    if (preset === 'attract') {
      this.holdGoal = 1
      this.draining = 0
      this.inflow = 1.1
      const n = Math.round(clamp(g.perimeter / 40, 7, 18))
      const turn = rand(0, 1)
      for (let i = 0; i < n; i++) {
        const e = edgeAt(g, (i + turn + rand(-0.3, 0.3)) / n * g.perimeter, this.at)
        const far = room * rand(0.62, 0.84)
        this.runners.push({ x: e.x + e.nx * far + rand(-14, 14), y: e.y + e.ny * far + rand(-10, 10), vx: 0, vy: 0, r: rand(5, 8.5) * power ** 0.4, age: 0, wait: rand(0, 0.32), mode: 'in' })
      }
      return
    }
    // Nothing to let go of yet: flood the outline first, so the release still reads
    let total = 0
    for (let i = 0; i < this.wet.length; i++) if (this.dist[i]! > 0) total += this.wet[i]!
    if (total < 30) for (let i = 0; i < this.wet.length; i++) if (this.dist[i]! < this.brim) this.wet[i] = 1
    this.holdGoal = this.hold = 0
    this.draining = 1.7
    const n = Math.round(clamp(g.w / 21, 3, 14))
    for (let i = 0; i < n; i++) {
      this.runners.push({ x: ((i + 0.5 + rand(-0.16, 0.16)) / n - 0.5) * (g.w + 14), y: g.h / 2 + 2, vx: 0, vy: rand(0, 30), r: rand(4.6, 7.4), age: 0, wait: rand(0, 0.6), mode: 'out' })
    }
  }

  /** Strength of the field at a point of the page */
  private field(x: number, y: number, d: number) {
    const { s } = this
    const edge = this.brim + 3 * Math.sin(x * 0.055 + 1.3) * Math.cos(y * 0.07)
    let f = this.hold * 0.6 * smooth(edge + 9, edge - 9, d)
    if (s.pull > 0.01) {
      const far = Math.max(0, Math.hypot(x - s.pole.x, y - s.pole.y) - this.deep)
      f = Math.max(f, f * 0.4 + s.pull ** 0.7 * 1.2 * Math.exp(-((far / (30 + 26 * s.pull)) ** 2)))
    }
    for (const p of this.pulses) {
      const far = Math.max(0, Math.hypot(x - p.x, y - p.y) - p.depth)
      const t = p.age - far / 480
      if (t <= 0) continue
      const near = Math.exp(-((far / 38) ** 2)) + 0.55 * smooth(this.brim + 9, this.brim - 9, d)
      f = Math.max(f, p.power * near * smooth(0, 0.08, t) * (1 - smooth(0.3, 1, t)))
    }
    return f
  }

  /** The push the field gives the wet front, per cell */
  private magnetise() {
    const { w, h, s, drive, dist } = this
    this.deep = Math.max(0, -distance(s.shape, s.pole.x, s.pole.y))
    const bottom = s.shape.h / 2 + this.brim
    for (let y = 1; y < h - 1; y++) {
      const cy = this.oy + (y + 0.5) * this.cell
      for (let x = 1; x < w - 1; x++) {
        const i = x + y * w
        // A drained pool lets go from the top down
        if (this.draining > 0) drive[i] = (cy > s.shape.h / 2 + 7 ? -0.16 : 0.02) - 0.12 * smooth(bottom, -bottom, cy) - 0.3 * smooth(1.35, 0.5, this.draining)
        else drive[i] = clamp((this.field(this.ox + (x + 0.5) * this.cell, cy, dist[i]!) - 0.3) * 1.5, -0.4, 0.46)
      }
    }
  }

  /** Every peak hangs on a spring; past a critical field it stands up, as high as the field is strong */
  private rise(dt: number) {
    const { peaks, speed, vary, s, w, h } = this
    const g = s.shape
    const tall = this.tall()
    let motion = 0
    for (let k = 0; k < speed.length; k++) {
      const x = peaks[k * 4]!
      const y = peaks[k * 4 + 1]!
      const cx = clamp(Math.floor((x - this.ox) / this.cell), 0, w - 1)
      const cy = clamp(Math.floor((y - this.oy) / this.cell), 0, h - 1)
      const wet = this.wet[cx + cy * w]!
      let goal = 0
      if (wet > 0.5 && !this.draining) {
        const f = this.field(x, y, distance(g, x, y))
        goal = tall * Math.max(0, Math.min(1.15, f) - 0.26) ** 0.8 * (0.84 + 0.3 * vary[k]!) * 1.15
      }
      const z = peaks[k * 4 + 2]!
      if (!goal && z < 0.05 && Math.abs(speed[k]!) < 1) {
        peaks[k * 4 + 2] = speed[k] = 0
        continue
      }
      const n = Math.ceil(dt / 0.006)
      let v = speed[k]!
      let q = z
      for (let i = 0; i < n; i++) {
        v += ((goal - q) * (goal > q ? 480 : 230) - v * 15) * dt / n
        q = Math.max(0, q + v * dt / n)
      }
      speed[k] = v
      peaks[k * 4 + 2] = Math.min(q, tall * 1.2)
      peaks[k * 4 + 3] = PITCH * (0.72 + 0.2 * Math.min(1, q / tall))
      if (wet > 0.3) motion = Math.max(motion, Math.abs(v))
    }
    return motion
  }

  private tall() {
    return Math.min(30, this.s.room * 0.4)
  }

  /** One step of the wet front */
  private evolve(dt: number) {
    const { w, h, wet, next, drive, dist } = this
    let speed = 0
    for (let y = 1; y < h - 1; y++) {
      for (let i = y * w + 1, end = y * w + w - 1; i < end; i++) {
        const a = wet[i]!
        const curve = (4 * (wet[i - 1]! + wet[i + 1]! + wet[i - w]! + wet[i + w]!) + wet[i - w - 1]! + wet[i - w + 1]! + wet[i + w - 1]! + wet[i + w + 1]! - 20 * a) / 6
        let v = SPREAD * curve + GROW * a * (1 - a) * (a - 0.5 + drive[i]!)
        // Fluid wells up from under the element where the field calls for it
        if (dist[i]! < 1 && drive[i]! > 0.02) v += (1 - a) * 90 * drive[i]!
        next[i] = clamp(a + v * dt)
        if (dist[i]! > 0) speed = Math.max(speed, Math.abs(next[i]! - a) / dt)
      }
    }
    this.wet = next
    this.next = wet
    return speed
  }

  private stamp(x: number, y: number, r: number) {
    const { w, h, wet, cell } = this
    const cx = (x - this.ox) / cell
    const cy = (y - this.oy) / cell
    const reach = r / cell
    const x0 = Math.max(1, Math.floor(cx - reach - 1))
    const x1 = Math.min(w - 2, Math.ceil(cx + reach + 1))
    const y1 = Math.min(h - 2, Math.ceil(cy + reach + 1))
    for (let j = Math.max(1, Math.floor(cy - reach - 1)); j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const v = clamp(reach + 0.5 - Math.hypot(i + 0.5 - cx, j + 0.5 - cy))
        if (v > wet[i + j * w]!) wet[i + j * w] = v
      }
    }
  }

  private run(dt: number) {
    const { s, runners } = this
    const g = s.shape
    let n = 0
    for (const r of runners) {
      if (r.wait > 0) {
        r.wait -= dt
        runners[n++] = r
        continue
      }
      r.age += dt
      if (r.mode === 'in') {
        const d = distance(g, r.x, r.y)
        const dx = distance(g, r.x + 1, r.y) - d
        const dy = distance(g, r.x, r.y + 1) - d
        const pull = 620 + 9000 / (Math.max(d, 0) + 12)
        r.vx += (-dx * pull - r.vx * 2.6) * dt
        r.vy += (-dy * pull - r.vy * 2.6) * dt
        if (d < 3 || r.age > 1.5) continue
      }
      else {
        r.vy += (330 - r.vy * 1.5) * dt
        r.r -= dt * 4.2
        if (r.r < 1.5 || r.y > g.h / 2 + s.room) continue
      }
      r.x += r.vx * dt
      r.y += r.vy * dt
      this.stamp(r.x, r.y, r.r * smooth(0, 0.2, r.age))
      runners[n++] = r
    }
    runners.length = n
  }

  step(dt: number) {
    this.fit()
    const { pulses, s } = this
    for (let i = pulses.length - 1; i >= 0; i--) {
      pulses[i]!.age += dt
      if (pulses[i]!.age > PULSE) pulses.splice(i, 1)
    }
    this.draining = Math.max(0, this.draining - dt)
    this.inflow = Math.max(0, this.inflow - dt)
    // The pool closes around the element once the first blobs arrive
    if (this.inflow < 0.8) this.hold += (this.holdGoal - this.hold) * (1 - Math.exp(-dt * 5))
    if (Math.abs(this.holdGoal - this.hold) < 0.004) this.hold = this.holdGoal
    this.magnetise()
    const n = Math.max(1, Math.round(dt / 0.0028))
    let speed = 0
    for (let k = 0; k < n; k++) {
      this.run(dt / n)
      speed = this.evolve(dt / n)
    }
    const motion = this.rise(dt)
    // The strongest source decides which way the peaks fan out
    const last = pulses.at(-1)
    const from = s.pull > 0.05 || !last ? s.pole : last
    const fan = s.pull > 0.05 || last ? 0.006 : 0
    this.pole.x += (from.x - this.pole.x) * (this.pole.fan < 0.0005 ? 1 : Math.min(1, dt * 10))
    this.pole.y += (from.y - this.pole.y) * (this.pole.fan < 0.0005 ? 1 : Math.min(1, dt * 10))
    this.pole.fan += (fan - this.pole.fan) * Math.min(1, dt * 8)
    let most = 0
    for (let i = 0; i < this.wet.length; i++) if (this.dist[i]! > -2) most = Math.max(most, this.wet[i]!)
    if (pulses.length || this.runners.length || this.draining > 0 || this.hold !== this.holdGoal) this.calm = 0
    else this.calm = speed < 0.12 && motion < 0.3 && this.pole.fan < 0.0002 + fan ? this.calm + dt : 0
    if (most < 0.3 && !pulses.length && !this.runners.length && !this.holdGoal) return 'gone'
    return this.calm > 0.2 ? 'rest' : 'flow'
  }

  draw(f: Frame) {
    const { glass, pole, s, w, h } = this
    if (!glass.ready) return false
    glass.render(f, s, MAX_PIXELS, () => {
      glass.data('uWet', 0, w, h, this.wet, true)
      glass.data('uPeaks', 1, this.cols, this.rows, this.peaks)
      glass.set('uPole', pole.x, pole.y, pole.fan)
      glass.set('uPitch', PITCH)
      glass.set('uKick', s.ink.dark ? 0.62 : 0.42)
      glass.set('uGrid', w, h)
      glass.set('uOrigin', this.ox, this.oy)
      glass.set('uCell', this.cell)
      glass.set('uTall', this.tall())
    })
    return true
  }
}

let shared: Glass | undefined

function createPool(): Engine {
  let own: Glass | undefined
  return {
    create(s) {
      if (!own) {
        if (!shared || (!shared.ready && !shared.users)) shared = new Glass(FRAGMENT)
        own = shared
        own.users++
      }
      return new Pool(s, own)
    },
    clear() {
      own?.leave()
      own = undefined
    },
  }
}

/** Ferrofluid as a pool on the page, with a lattice of peaks that stand up along the field */
export function useFerrofluidOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FerrofluidOptions> = {},
) {
  return useFerrofluidField(canvas, target, options, createPool())
}
