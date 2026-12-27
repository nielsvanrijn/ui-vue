export const NODES = 120

export interface Stir { x: number, age: number, power: number }
export interface Ribbon {
  /** Across and depth per node, seen from above; depth 1 is close by */
  points: Float32Array
  step: (dt: number, time: number, stirs: Stir[]) => void
}

/** Softens the pull close by, which sets the size of the curls */
const SMOOTH = 0.03
/** Tension between neighbours, so the ribbon stays evenly spread */
const TENSION = 4.5
/** How firmly the ribbon is drawn back to its bed, per second */
const PULL = 0.42

/**
 * The ribbon seen from above: a line of charge in a magnetic field. Every piece makes the others drift
 * round it, which is how real auroral arcs wind up into curls. A gentle pull back to a slowly swaying bed
 * keeps it from tangling.
 */
export function createRibbon(seed: number): Ribbon {
  const points = new Float32Array(NODES * 2)
  const drift = new Float32Array(NODES * 2)
  const charge = new Float32Array(NODES)
  const mirror = seed % 2 < 1 ? 1 : -1

  function bed(i: number, time: number, out: [number, number]) {
    const s = i / (NODES - 1)
    // From the horizon in one long S, wider as it comes closer
    // Even steps on screen, which are uneven ones in depth
    const depth = 1 / (0.34 + 0.72 * s)
    const turn = 0.5 + s * 7 + 0.5 * Math.sin(time * 0.11 + seed)
    out[0] = mirror * (Math.sin(turn) * (0.86 + 0.1 * Math.sin(time * 0.09 + seed * 2)) + 0.1 * Math.sin(s * 15 - time * 0.21 + seed)) * (0.36 + 0.5 * depth)
    out[1] = depth + 0.16 * Math.cos(turn * 1.9 - time * 0.13 + seed) * s
  }

  const at: [number, number] = [0, 0]

  function step(dt: number, time: number, stirs: Stir[]) {
    for (let i = 0; i < NODES; i++) {
      // Patches of more and less charge, wandering along the ribbon
      const s = i / NODES
      charge[i] = (0.55 + 0.45 * Math.sin(s * 19 - time * 0.16 + seed * 3) + 0.4 * Math.sin(s * 43 + time * 0.23 + seed)) * Math.sin(Math.PI * Math.min(1, s * 1.1)) * 0.0058
    }
    drift.fill(0)
    for (let i = 0; i < NODES; i++) {
      const x = points[i * 2]!
      const y = points[i * 2 + 1]!
      for (let j = i + 1; j < NODES; j++) {
        const dx = x - points[j * 2]!
        const dy = y - points[j * 2 + 1]!
        const k = 1 / (dx * dx + dy * dy + SMOOTH)
        const a = charge[j]! * k
        const b = charge[i]! * k
        drift[i * 2]! -= dy * a
        drift[i * 2 + 1]! += dx * a
        drift[j * 2]! += dy * b
        drift[j * 2 + 1]! -= dx * b
      }
    }
    for (let i = 0; i < NODES; i++) {
      bed(i, time, at)
      const x = points[i * 2]!
      const y = points[i * 2 + 1]!
      let vx = drift[i * 2]! + (at[0] - x) * PULL
      let vy = drift[i * 2 + 1]! + (at[1] - y) * PULL
      if (i > 0 && i < NODES - 1) {
        vx += (points[i * 2 - 2]! + points[i * 2 + 2]! - 2 * x) * TENSION
        vy += (points[i * 2 - 1]! + points[i * 2 + 3]! - 2 * y) * TENSION
      }
      // A ripple leaves a swirl behind where it passes
      for (const o of stirs) {
        if (o.age <= 0) continue
        const off = (Math.abs(x / y - o.x) - o.age * 0.95) / 0.16
        const push = o.power * Math.exp(-off * off - o.age * 1.2) * 0.45
        vx += push * Math.cos(i * 0.35)
        vy += push * Math.sin(i * 0.35)
      }
      points[i * 2] = x + vx * dt
      points[i * 2 + 1] = Math.max(0.8, y + vy * dt)
    }
  }

  for (let i = 0; i < NODES; i++) {
    bed(i, 0, at)
    points.set(at, i * 2)
  }
  // Give it a past, so it starts out wound
  for (let i = 0; i < 90; i++) step(0.04, i * 0.04, [])
  return { points, step }
}
