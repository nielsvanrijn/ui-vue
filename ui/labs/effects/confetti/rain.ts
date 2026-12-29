import { between, clamp, type Random } from './math'
import { Flock, sheet, type Sheet } from './paper'
import { Picture, type Lens } from './render'
import type { ConfettiPreset, Engine } from './stage'

const COLORS = ['#eda9a4', '#f0cd8c', '#9fc2ac', '#94b4de', '#f8f1e4', '#de8468']
const LENS: Lens = { deep: 460, far: [-90, -210, 1.7], near: [70, 125, 7] }

/** Sheets per 1000 px of width, seconds it keeps coming, sheets that land, size, seconds in the air */
const SHOWERS: Record<ConfettiPreset, { count: number, over: number, lands: number, size: number, life: number }> = {
  burst: { count: 96, over: 2.6, lands: 9, size: 1.2, life: 10 },
  light: { count: 30, over: 1, lands: 4, size: 1, life: 10 },
  grand: { count: 190, over: 3, lands: 15, size: 1.25, life: 7.6 },
}

/** Tissue paper: bigger, thinner and rounder than printed confetti */
function cut(rnd: Random, size: number): Partial<Sheet> {
  const k = size * between(rnd, 0.85, 1.2)
  const kind = rnd()
  if (kind < 0.42) return { foil: -0.85, disc: true, wide: 5.6 * k, long: 5.6 * k, slow: between(rnd, 66, 88), roll: 0, nimble: between(rnd, 0.007, 0.012) }
  if (kind < 0.62) return { foil: -0.85, wide: 2.3 * k, long: 9 * k, slow: between(rnd, 74, 100), curl: between(rnd, 0.9, 1.7) }
  return { foil: -0.85, wide: 4.6 * k, long: 5.8 * k, slow: between(rnd, 66, 92) }
}

/** Paper that drifts down through the depth of the scene, past the element and onto it */
export function createRain(): Engine {
  const flock = new Flock()
  const pic = new Picture()

  return {
    colors: COLORS,
    room: Infinity,
    start(b, view) {
      const { rnd, box } = b
      const { count, over, lands, size, life } = SHOWERS[b.preset]
      const wide = view.r - view.l
      const n = Math.max(1, Math.round(count * b.power * clamp(wide / 1000, 0.4, 1.4) * (b.lite ? 0.65 : 1)))
      const landing = Math.round(Math.min(lands * b.power, box.w / 16))
      // Only the sideways part of the direction counts: rain always falls
      const drift = b.angle === undefined ? 0 : Math.cos(b.angle) * 60
      for (let i = 0; i < n + landing; i++) {
        const lander = i >= n
        const roll = rnd()
        const z = lander ? between(rnd, 0, 26) : roll < 0.56 ? between(rnd, -300, -60) : roll < 0.9 ? between(rnd, -60, 50) : b.lite ? between(rnd, 50, 80) : between(rnd, 80, 165)
        const k = 1 / (1 - z / LENS.deep)
        const aim = lander ? ((i - n + between(rnd, 0.15, 0.85)) / landing - 0.5) * (box.w - 36) : undefined
        // Spread evenly as seen, wherever it hangs in depth, and entering just above the view
        const seen = lander ? box.x + aim! + between(rnd, -50, 50) - drift : view.l + between(rnd, -0.04, 1.04) * wide - drift * 2.4
        const y = view.t - between(rnd, 14, 60)
        const paper = cut(rnd, b.lite ? size * 1.15 : size)
        // Far away it falls a little faster, or the last sheets would hang there for long
        paper.slow! *= 1 + Math.max(-z, 0) / 600
        const s = sheet(b, b.tints[i % b.tints.length]!, {
          ...paper,
          x: box.x + (seen - box.x) / k, y: box.y + (y - box.y) / k, z,
          vx: drift, vy: 90, puff: [drift, 0, 0], calm: 0, stir: 22,
          spin: [between(rnd, -3, 3), between(rnd, -3, 3), between(rnd, -1, 1)],
          // The first ones are there at once, the last ones trickle in
          wait: (lander ? between(rnd, 0, 0.7) : rnd() ** 1.7) * over, life: life * between(rnd, 0.9, 1.1), lands: lander, aim,
        })
        flock.add(s)
      }
    },
    pose: b => flock.pose(b, Math.round((b.preset === 'light' ? 5 : 10) * b.power), () => cut(b.rnd, 1)),
    step: h => flock.step(h),
    sweep: view => flock.sweep(view, LENS.deep),
    draw(painter, f, ahead) {
      pic.reset()
      flock.draw(pic, ahead, LENS.deep)
      painter.draw(f, pic, LENS)
    },
    clear: () => flock.sheets = [],
  }
}
