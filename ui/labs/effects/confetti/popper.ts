import { between, near, type Random } from './math'
import { Flock, sheet, type Sheet } from './paper'
import { Picture, type Lens } from './render'
import { rangeOf, type ConfettiPreset, type Engine } from './stage'
import { gone, streamer, unroll, wound, type Lane, type Streamer } from './streamer'

const COLORS = ['#e8503f', '#f0b73e', '#2f5fd0', '#f8efdf', '#f08fa8']
const LENS: Lens = { deep: 760, far: [-190, -300, 2], near: [120, 190, 5] }
const STEP = 1 / 120
const MOST = 24

/** Most streamers come down behind the element, some over its edge */
const LANES: Lane[] = ['over', 'behind', 'front', 'behind', 'over', 'behind']
/** A big pop keeps the front clear, so the text stays readable */
const CLEAR: Lane[] = ['over', 'behind', 'behind', 'behind']

/** Streamers and their length in px, loose sheets, how far it carries in px and half the angle of the cone */
const POPS: Record<ConfettiPreset, { streamers: number, length: number, sheets: number, reach: number, cone: number }> = {
  burst: { streamers: 5, length: 350, sheets: 34, reach: 330, cone: 0.42 },
  light: { streamers: 2, length: 210, sheets: 10, reach: 210, cone: 0.36 },
  grand: { streamers: 7, length: 420, sheets: 70, reach: 440, cone: 0.62 },
}

function cut(rnd: Random, size = 1): Partial<Sheet> {
  const k = size * between(rnd, 0.85, 1.15)
  if (rnd() < 0.36) return { foil: 1, wide: between(rnd, 2.1, 3) * k, long: between(rnd, 5, 6.8) * k, curl: between(rnd, -0.5, 0.5), slow: between(rnd, 78, 104) }
  return { disc: rnd() < 0.3, wide: 3.1 * k, long: 3.1 * k, slow: between(rnd, 72, 98) }
}

/** A directed pop: streamers run out and curl up, with a little paper and foil between them */
export function createPopper(): Engine {
  const flock = new Flock()
  const pic = new Picture()
  let streamers: Streamer[] = []

  return {
    colors: COLORS,
    room: 380,
    start(b, view) {
      const { rnd, box } = b
      const pop = POPS[b.preset]
      // Without a direction it points up and towards the middle of the element, as far as the view is wide enough
      const side = b.at.x > box.x + 8 ? -1 : 1
      const beside = side > 0 ? view.r - b.at.x : b.at.x - view.l
      const way = b.angle ?? -Math.PI / 2 + side * Math.min(0.42, beside / pop.reach * 0.3)
      const reach = rangeOf(b, view, way, pop.reach, b.preset === 'light' ? 1.2 : 1.5)
      const n = Math.max(1, Math.round(pop.streamers * b.power * (b.lite ? 0.6 : 1)))
      const lanes = b.preset === 'grand' ? CLEAR : LANES
      const first = Math.floor(rnd() * b.tints.length)
      for (let i = 0; i < n && streamers.length < MOST; i++) {
        const f = n > 1 ? i / (n - 1) * 2 - 1 : 0
        const a = way + (f + between(rnd, -0.2, 0.2)) * pop.cone
        streamers.push(streamer(b, b.tints[(first + i) % b.tints.length]!, a, near(rnd) * 0.3, reach * between(rnd, 0.76, 1) * (1 - 0.12 * f * f), pop.length * between(rnd, 0.75, 1.15), rnd() * 0.06, lanes[(first + i) % lanes.length]!))
      }
      const m = Math.round(pop.sheets * b.power * (b.lite ? 0.62 : 1))
      for (let i = 0; i < m; i++) {
        const a = way + near(rnd) * pop.cone * 1.8
        const tilt = near(rnd) * 0.5
        const calm = between(rnd, 5.4, 8)
        const speed = reach * (0.3 + 0.7 * Math.sqrt(rnd())) * calm
        const [vx, vy, vz] = [Math.cos(a) * Math.cos(tilt) * speed, Math.sin(a) * Math.cos(tilt) * speed, Math.sin(tilt) * speed * 0.8]
        flock.add(sheet(b, b.tints[Math.floor(rnd() * b.tints.length)]!, {
          ...cut(rnd, b.lite ? 1.18 : 1), vx, vy, vz, puff: [vx, vy, vz], calm, z: between(rnd, 3, 12), wait: rnd() * 0.05, enter: 0.03, life: between(rnd, 3.8, 5.6), lands: rnd() < 0.14, lane: rnd() < 0.68 ? -between(rnd, 12, 110) : between(rnd, 20, 90),
        }))
      }
    },
    pose: b => flock.pose(b, Math.round((b.preset === 'light' ? 5 : 11) * b.power), () => cut(b.rnd)),
    step(h) {
      flock.step(h)
      for (const s of streamers) unroll(s, h)
    },
    sweep(view) {
      streamers = streamers.filter(s => !gone(s, view))
      return flock.sweep(view, LENS.deep) || streamers.length > 0
    },
    draw(painter, f, ahead) {
      pic.reset()
      flock.draw(pic, ahead, LENS.deep)
      for (const s of streamers) wound(s, pic, ahead / STEP)
      painter.draw(f, pic, LENS)
    },
    clear() {
      flock.sheets = []
      streamers = []
    },
  }
}
