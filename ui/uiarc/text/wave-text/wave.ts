export type WaveTextVariant = 'wave' | 'bounce' | 'scatter'

/** Offsets in em, turn in degrees, squash as a fraction, each with its speed per second */
export interface Body { y: number, vy: number, x: number, vx: number, r: number, vr: number, s: number, vs: number, active: boolean }
export interface Kick { at: number, i: number, strength: number, dir: number }

export const body = (): Body => ({ y: 0, vy: 0, x: 0, vx: 0, r: 0, vr: 0, s: 0, vs: 0, active: false })

const GRAVITY = 70

/** Random, but the same for a letter every time */
function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Sets a speed rather than adding one, so a pointer that lingers cannot push a letter ever higher */
export function hit(b: Body, kick: Kick, variant: WaveTextVariant, amplitude: number, count: number) {
  const k = kick.strength
  b.active = true
  if (variant === 'wave') {
    b.vy = Math.min(b.vy, -amplitude * 19 * k)
    const turn = kick.dir * 90 * k
    if (Math.abs(b.vr) <= Math.abs(turn)) b.vr = turn
  }
  else if (variant === 'bounce') {
    if (b.y > -0.04 && b.vy > -1) {
      b.vy = -Math.sqrt(2 * GRAVITY * amplitude * 1.5) * Math.max(0.45, k)
      b.vs -= 4 * k
    }
  }
  else {
    const angle = (hash(kick.i + (count % 7) * 13) - 0.5) * Math.PI * 0.9 - Math.PI / 2
    const force = amplitude * 15 * k
    b.vx = Math.cos(angle) * force
    b.vy = Math.min(b.vy, Math.sin(angle) * force)
    b.vr = (hash(kick.i * 3.1 + count + 1) - 0.5) * 520 * k
  }
}

/** Moves a letter `dt` seconds on; at rest it goes back to exactly nothing */
export function move(b: Body, variant: WaveTextVariant, dt: number) {
  // Small steps, so that the height does not depend on the frame rate
  const steps = Math.max(1, Math.round(dt * 360))
  const h = dt / steps
  for (let n = 0; n < steps; n++) {
    if (variant === 'bounce') {
      // A letter that has landed stays down, so it can come to rest
      if (b.y || b.vy) {
        b.vy += GRAVITY * h
        b.y += b.vy * h
      }
      if (b.y > 0) {
        b.vs = b.vy * 0.35
        b.y = b.vy = 0
      }
      b.vs += (-640 * b.s - 50 * b.vs) * h
      b.s += b.vs * h
      b.x = b.r = b.vx = b.vr = 0
    }
    else {
      const k = variant === 'wave' ? 520 : 440
      const c = 2 * Math.sqrt(k)
      b.vy += (-k * b.y - c * b.vy) * h
      b.y += b.vy * h
      b.vx += (-k * b.x - c * b.vx) * h
      b.x += b.vx * h
      b.vr += (-k * b.r - c * b.vr) * h
      b.r += b.vr * h
      b.s = b.vs = 0
    }
  }
  const small = (at: number, speed: number, a: number, v: number) => Math.abs(at) < a && Math.abs(speed) < v
  if (small(b.y, b.vy, 0.0008, 0.01) && small(b.x, b.vx, 0.0008, 0.01) && small(b.r, b.vr, 0.02, 0.5) && small(b.s, b.vs, 0.0008, 0.01)) Object.assign(b, body())
}

export function poseOf(b: Body, variant: WaveTextVariant) {
  // Stretched in flight, squashed on landing
  const stretch = variant === 'bounce' ? Math.min(0.18, Math.abs(b.vy) * 0.012) : 0
  const sx = 1 + b.s * 0.55 - stretch * 0.5
  const sy = 1 - b.s + stretch
  return `translate3d(${b.x.toFixed(4)}em, ${b.y.toFixed(4)}em, 0) rotate(${b.r.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`
}

/** How much of the lift colour a letter takes: more the farther it is from home */
export function liftOf(b: Body, amplitude: number) {
  const lift = Math.min(1, Math.hypot(b.x, b.y) / Math.max(0.05, amplitude * 0.7))
  return lift < 0.01 ? '0' : lift.toFixed(3)
}

function graphemes(text: string) {
  return 'Segmenter' in Intl ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), part => part.segment) : Array.from(text)
}

/** Words keep their letters together, so that a line only breaks between them */
export function wordsOf(text: string) {
  let index = 0
  return text.split(/(\s+)/).filter(Boolean).map(part => /^\s+$/.test(part)
    ? { space: part, letters: [] }
    : { space: '', letters: graphemes(part).map(char => ({ char, index: index++ })) })
}
