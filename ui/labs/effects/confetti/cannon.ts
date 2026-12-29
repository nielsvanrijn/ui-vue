import type { Rgb } from './colour'
import { between, clamp, near, type Random } from './math'
import { Flock, sheet, type Sheet } from './paper'
import { Picture, type Lens } from './render'
import { rangeOf, type Burst, type ConfettiPreset, type Engine, type View } from './stage'

const COLORS = ['#f0604d', '#f6b93f', '#f7a9b8', '#3f72e0', '#4fb795', '#f8eedb']
const LENS: Lens = { deep: 720, far: [-150, -260, 2], near: [95, 160, 5] }

/** Sheets, how high they get in px, half the angle of the cone, share that lands on the element, size */
const CHARGES: Record<ConfettiPreset, { count: number, reach: number, cone: number, lands: number, size: number }> = {
  burst: { count: 76, reach: 250, cone: 0.95, lands: 0.22, size: 1.14 },
  light: { count: 18, reach: 120, cone: 0.75, lands: 0.12, size: 1 },
  grand: { count: 165, reach: 340, cone: 1.2, lands: 0.2, size: 1.16 },
}

function cut(rnd: Random, size: number): Partial<Sheet> {
  const disc = rnd() < 0.16
  const k = size * between(rnd, 0.85, 1.18)
  return disc
    ? { disc, wide: 3.1 * k, long: 3.1 * k, roll: 0, slow: between(rnd, 62, 86) }
    : { wide: between(rnd, 2.5, 3.5) * k, long: between(rnd, 4.6, 6.4) * k }
}

/** A charge of paper: the puff of air that carries it dies within a few tenths, then every sheet flutters down on its own */
export function createCannon(): Engine {
  const flock = new Flock()
  const pic = new Picture()

  function shoot(b: Burst, view: View, count: number, reach: number, cone: number, wait: number) {
    const { rnd, box } = b
    const { size, lands } = CHARGES[b.preset]
    const way = b.angle ?? -Math.PI / 2
    const far = rangeOf(b, view, way, reach, b.preset === 'light' ? 1.25 : 1.6)
    for (let i = 0; i < count; i++) {
      const a = way + near(rnd) * cone
      const tilt = near(rnd) * 0.5
      // The middle of the charge flies furthest
      const d = far * (0.42 + 0.58 * Math.sqrt(rnd())) * (1 - 0.3 * Math.abs(a - way) / cone)
      const calm = between(rnd, 5, 8)
      const speed = d * calm
      const [x, y, z] = [Math.cos(a) * Math.cos(tilt), Math.sin(a) * Math.cos(tilt), Math.sin(tilt)]
      const s = sheet(b, b.tints[Math.floor(rnd() * b.tints.length)]!, {
        ...cut(rnd, b.lite ? size * 1.18 : size),
        puff: [x * speed, y * speed, z * speed * 0.8], calm,
        vx: x * speed, vy: y * speed, vz: z * speed * 0.8,
        z: between(rnd, 3, 12), wait: wait + rnd() * 0.05, enter: 0.03,
        life: b.preset === 'light' ? between(rnd, 2.2, 3.2) : between(rnd, 4.4, 6.6),
        lands: rnd() < lands, lane: rnd() < 0.68 ? -between(rnd, 12, 110) : between(rnd, 20, 90),
      })
      // Those bound for the edge come down along it
      if (s.lands) s.aim = clamp(b.at.x + Math.cos(a) * d - box.x, -box.w / 2 + 16, box.w / 2 - 16)
      flock.add(s)
    }
  }

  return {
    colors: COLORS,
    room: 360,
    start(b, view) {
      const { count, reach, cone } = CHARGES[b.preset]
      const n = Math.max(1, Math.round(count * b.power * (b.lite ? 0.62 : 1)))
      const far = reach * (0.85 + 0.15 * b.power)
      if (b.preset !== 'grand') return shoot(b, view, n, far, cone, 0)
      shoot(b, view, Math.round(n * 0.55), far * 0.8, cone, 0)
      shoot(b, view, Math.round(n * 0.45), far, cone * 0.6, 0.16)
    },
    pose: b => flock.pose(b, Math.round((b.preset === 'light' ? 6 : 13) * b.power), (_: Rgb) => cut(b.rnd, 1)),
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
