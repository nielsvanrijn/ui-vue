import { createRoute, type Route } from './hikeRoute'

export interface TrailStop {
  name: string
  icon: string
  elevation: number
  /** Strength of its peak on the hike map, so the map's own figure reads `elevation` */
  power: number
  /** How far along the trail it lies, 0–1 */
  part: number
}

export interface Trail {
  id: string
  name: string
  note: string
  level: 'Easy' | 'Moderate' | 'Demanding'
  km: number
  minutes: number
  icon: string
  /** On the map of the valley */
  pin: { x: number, y: number, power: number }
  seed: number
  route: Route
  start: number
  /** The last one is where the trail ends */
  stops: TrailStop[]
  /** What to do on the way to each stop */
  cues: { icon: string, text: string }[]
}

export interface LoggedHike {
  id: string
  trail: string
  date: string
  km: number
  climb: number
  minutes: number
}

/** The valley map, and the taller map a hike moves across */
export const VALLEY = { w: 375, h: 812, seed: 7, density: 18, start: { x: 74, y: 384 } }
export const HIKE = { w: 375, h: 1400, density: 18 }
/** Where the title lies on the valley map; the contours bend round it */
export const TITLE = [{ x: 20, y: 60, w: 118, h: 32 }, { x: 20, y: 96, w: 176, h: 20 }]

const START = 1420

type Leg = [number, number][]
type Raw = Omit<Trail, 'route' | 'start' | 'stops'> & { from: [number, number], legs: Leg[], stops: Omit<TrailStop, 'part'>[] }

/** Each leg ends at its stop, and passes it sideways: clear of the name above and the height below */
function trail({ from, legs, stops, ...rest }: Raw): Trail {
  const route = createRoute([from, ...legs.flat()])
  let n = 0
  return {
    ...rest,
    route,
    start: START,
    stops: stops.map((stop, i) => ({ ...stop, part: route.parts[n += legs[i]!.length]! })),
  }
}

export const trails: Trail[] = [
  trail({
    id: 'corno-alto',
    name: 'Corno Alto',
    note: 'Switchbacks to a wide view east',
    level: 'Demanding',
    km: 5.8,
    minutes: 134,
    icon: 'i-lucide-mountain',
    pin: { x: 256, y: 186, power: 1.924 },
    seed: 11,
    from: [112, 1050],
    legs: [
      [[168, 1012], [238, 968], [214, 912], [150, 884], [52, 868], [40, 838], [96, 826]],
      [[158, 818], [228, 786], [250, 730], [206, 684], [146, 660], [150, 612], [204, 598], [262, 592]],
      [[326, 584], [338, 540], [262, 520], [146, 520], [96, 480], [148, 438], [262, 436], [308, 398], [264, 356], [136, 346], [104, 312], [140, 296], [196, 296]],
    ],
    stops: [
      { name: 'Larch bridge', icon: 'i-lucide-trees', elevation: 1556, power: 0.449 },
      { name: 'Stone hut', icon: 'i-lucide-tent-tree', elevation: 1700, power: 1.278 },
      { name: 'Corno Alto', icon: 'i-lucide-flag', elevation: 1836, power: 1.943 },
    ],
    cues: [
      { icon: 'i-lucide-arrow-up', text: 'Follow the stream up' },
      { icon: 'i-lucide-corner-up-right', text: 'Keep right at the fork' },
      { icon: 'i-lucide-mountain', text: 'Switchbacks to the cross' },
    ],
  }),
  trail({
    id: 'passo-lupo',
    name: 'Passo Lupo',
    note: 'Old mule track over open meadows',
    level: 'Moderate',
    km: 3.9,
    minutes: 82,
    icon: 'i-lucide-signpost',
    pin: { x: 112, y: 226, power: 1.413 },
    seed: 16,
    from: [262, 1050],
    legs: [
      [[226, 1002], [142, 978], [84, 936], [62, 884], [96, 856], [150, 850]],
      [[216, 846], [274, 810], [286, 748], [232, 706], [120, 688], [50, 650], [56, 602], [122, 588]],
      [[192, 580], [262, 552], [292, 496], [254, 440], [160, 410], [74, 374], [70, 320], [114, 302], [168, 300]],
    ],
    stops: [
      { name: 'Old mill', icon: 'i-lucide-droplets', elevation: 1550, power: 0.424 },
      { name: 'Shepherd’s hut', icon: 'i-lucide-tent-tree', elevation: 1640, power: 0.912 },
      { name: 'Passo Lupo', icon: 'i-lucide-flag', elevation: 1716, power: 1.327 },
    ],
    cues: [
      { icon: 'i-lucide-arrow-up', text: 'Along the wall to the mill' },
      { icon: 'i-lucide-corner-up-left', text: 'Left through the gate' },
      { icon: 'i-lucide-arrow-up', text: 'Straight on over the meadow' },
    ],
  }),
  trail({
    id: 'cima-bianca',
    name: 'Cima Bianca',
    note: 'A long ridge in the sun, no water',
    level: 'Demanding',
    km: 7.4,
    minutes: 156,
    icon: 'i-lucide-mountain',
    pin: { x: 314, y: 308, power: 1.773 },
    seed: 28,
    from: [96, 1050],
    legs: [
      [[88, 986], [150, 952], [146, 896], [150, 858], [196, 844], [247, 842]],
      [[312, 838], [330, 790], [262, 756], [146, 740], [58, 696], [44, 622], [92, 592], [156, 588]],
      [[222, 584], [304, 556], [316, 506], [246, 470], [130, 456], [70, 410], [110, 366], [96, 316], [136, 296], [184, 296]],
    ],
    stops: [
      { name: 'Chapel', icon: 'i-lucide-church', elevation: 1560, power: 0.512 },
      { name: 'White scree', icon: 'i-lucide-triangle', elevation: 1680, power: 1.137 },
      { name: 'Cima Bianca', icon: 'i-lucide-flag', elevation: 1790, power: 1.742 },
    ],
    cues: [
      { icon: 'i-lucide-arrow-up', text: 'Up the lane to the chapel' },
      { icon: 'i-lucide-corner-up-left', text: 'Left onto the ridge' },
      { icon: 'i-lucide-mountain', text: 'Stay on the crest' },
    ],
  }),
  trail({
    id: 'lago-nero',
    name: 'Lago Nero',
    note: 'Through the larches to a cold swim',
    level: 'Easy',
    km: 3.1,
    minutes: 58,
    icon: 'i-lucide-waves',
    pin: { x: 204, y: 340, power: 1.013 },
    seed: 41,
    from: [186, 1050],
    legs: [
      [[238, 996], [226, 936], [130, 916], [110, 878], [152, 864], [204, 862]],
      [[272, 858], [318, 818], [286, 756], [180, 728], [128, 676], [150, 616], [196, 602], [246, 600]],
      [[312, 594], [322, 530], [236, 480], [122, 442], [78, 376], [92, 320], [130, 306], [178, 304]],
    ],
    stops: [
      { name: 'Boardwalk', icon: 'i-lucide-footprints', elevation: 1540, power: 0.371 },
      { name: 'Big larch', icon: 'i-lucide-tree-pine', elevation: 1600, power: 0.686 },
      { name: 'Lago Nero', icon: 'i-lucide-waves', elevation: 1660, power: 1.033 },
    ],
    cues: [
      { icon: 'i-lucide-arrow-up', text: 'Follow the wooden signs' },
      { icon: 'i-lucide-corner-up-right', text: 'Right at the big larch' },
      { icon: 'i-lucide-arrow-up', text: 'Last steps to the shore' },
    ],
  }),
]

export const trailOf = (id: string) => trails.find(t => t.id === id) ?? trails[0]!
export const topOf = (t: Trail) => t.stops.at(-1)!.elevation
export const climbOf = (t: Trail) => topOf(t) - t.start

/** Height at `part` of the trail: up from stop to stop, a little uneven in between */
export function elevationAt(t: Trail, part: number) {
  const knots = [{ part: 0, elevation: t.start }, ...t.stops]
  const i = Math.min(knots.length - 2, Math.max(0, knots.findIndex(k => k.part >= part) - 1))
  const [a, b] = [knots[i]!, knots[i + 1]!]
  const f = Math.max(0, Math.min(1, (part - a.part) / (b.part - a.part)))
  const eased = f * 0.6 + f * f * (3 - 2 * f) * 0.4
  return a.elevation + (b.elevation - a.elevation) * (eased + 0.13 * Math.sin(f * Math.PI) * Math.sin(f * 11 + t.seed))
}

const SAMPLES = 49
export const profileOf = (t: Trail) => Array.from({ length: SAMPLES }, (_, i) => elevationAt(t, i / (SAMPLES - 1)))

export const metres = (n: number) => Math.round(n).toLocaleString('en-US')
export const kilometres = (n: number) => n.toFixed(1)
export function duration(minutes: number) {
  const m = Math.round(minutes)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}
/** Clock time, `minutes` after setting out at 8:12 */
export function clock(minutes: number) {
  const m = 8 * 60 + 12 + Math.floor(minutes)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

export const logged: LoggedHike[] = [
  { id: 'l1', trail: 'Passo Lupo', date: '7 June', km: 3.9, climb: 296, minutes: 88 },
  { id: 'l2', trail: 'Lago Nero', date: '31 May', km: 3.1, climb: 240, minutes: 61 },
  { id: 'l3', trail: 'Cima Bianca', date: '18 May', km: 7.4, climb: 370, minutes: 171 },
]
