export interface CacheSource {
  id: string
  name: string
  /** Iconify name; the `logo` slot overrides it */
  logo?: string
  /** Requests a second – the band is as wide as its traffic */
  rate: number
  /** Share answered from the cache, 0–1 */
  hitRate: number
}

export interface CacheModel {
  id: string
  name: string
  /** Its share of the misses, 0–1 – evened out to add up to 1 */
  share: number
  /** Share of its calls that fail, 0–1 */
  errorRate?: number
}

export const FLOW_H = 240
const MAX_SOURCES = 6
const MAX_MODELS = 4
const TOP = 34
const BOTTOM = 232
const GAP = 10
/** A tag and the space to its bar */
const TAG = 32

const num = (n: number | undefined) => (Number.isFinite(n) && n! > 0 ? n! : 0)
const unit = (n: number | undefined) => Math.min(1, num(n))

/** Past six the smallest sources go together, so every node keeps room for its tag */
export function groupSources(all: CacheSource[]): CacheSource[] {
  const list = all.map(s => ({ ...s, rate: num(s.rate), hitRate: unit(s.hitRate) }))
  if (list.length <= MAX_SOURCES) return list
  const keep = new Set([...list].sort((a, b) => b.rate - a.rate).slice(0, MAX_SOURCES - 1))
  const rest = list.filter(s => !keep.has(s))
  const rate = rest.reduce((a, s) => a + s.rate, 0)
  return [...list.filter(s => keep.has(s)), {
    id: '__others',
    name: `${rest.length} others`,
    rate,
    hitRate: rate ? rest.reduce((a, s) => a + s.rate * s.hitRate, 0) / rate : 0,
  }]
}

/** Shares evened out to add up to 1; past four the smallest models go together */
export function groupModels(all: CacheModel[]): Required<CacheModel>[] {
  const sum = all.reduce((a, m) => a + num(m.share), 0)
  const list = all.map(m => ({ ...m, share: sum ? num(m.share) / sum : 1 / all.length, errorRate: unit(m.errorRate) }))
  if (list.length <= MAX_MODELS) return list
  const keep = new Set([...list].sort((a, b) => b.share - a.share).slice(0, MAX_MODELS - 1))
  const rest = list.filter(m => !keep.has(m))
  const share = rest.reduce((a, m) => a + m.share, 0)
  return [...list.filter(m => keep.has(m)), {
    id: '__others',
    name: `${rest.length} others`,
    share,
    errorRate: share ? rest.reduce((a, m) => a + m.share * m.errorRate, 0) / share : 0,
  }]
}

export type Stage = 'hit' | 'miss' | 'cached' | 'call' | 'answer' | 'error'
export interface FlowBand {
  key: string
  stage: Stage
  source: string
  model?: string
  rate: number
  h: number
  x0: number
  x1: number
  /** Middle of the band at both ends */
  y0: number
  y1: number
}
export interface FlowBar { key: string, kind: 'source' | 'hit' | 'miss' | 'model' | 'answered' | 'errors', id?: string, x: number, y: number, h: number }

const stackUp = (heights: number[], pitch: number) => {
  let bottom = -GAP
  let middle = -Infinity
  return heights.map((h) => {
    const y = Math.max(bottom + GAP, middle + pitch - h / 2)
    bottom = y + h
    middle = y + h / 2
    return y
  })
}

/** Works out every bar and band from the rates */
export function layoutFlow(sources: CacheSource[], models: Required<CacheModel>[], w: number, narrow: boolean) {
  const total = sources.reduce((a, s) => a + s.rate, 0)
  const hits = sources.reduce((a, s) => a + s.rate * s.hitRate, 0)
  // The more models, the less height the flow takes, so their tags fit above their bars
  let flow = [112, 112, 112, 84, 64][models.length] ?? 64
  const fit = () => stackUp(sources.map(s => (total ? (s.rate / total) * flow : 0)), 27)
  let ys = fit()
  const tall = () => (ys.length ? ys.at(-1)! + (total ? (sources.at(-1)!.rate / total) * flow : 0) : 0)
  while (tall() > 214 && flow > 20) { flow *= 0.92; ys = fit() }
  const k = total ? flow / total : 0

  const left = narrow ? 40 : 110
  const right = narrow ? 40 : 112
  const cols = [0, 1, 2, 3].map(i => left + ((w - left - right) * i) / 3)
  const [xs, xc, xm, xe] = cols as [number, number, number, number]

  const bars: FlowBar[] = []
  const shift = (FLOW_H - tall()) / 2
  const srcY = new Map(sources.map((s, i) => [s.id, ys[i]! + shift]))
  for (const s of sources) bars.push({ key: `s:${s.id}`, kind: 'source', id: s.id, x: xs, y: srcY.get(s.id)!, h: s.rate * k })

  const hitH = hits * k
  const missH = (total - hits) * k
  const missY = Math.min(BOTTOM - missH, Math.max(TOP + hitH + 52, 0))
  bars.push({ key: 'hit', kind: 'hit', x: xc, y: TOP, h: hitH }, { key: 'miss', kind: 'miss', x: xc, y: missY, h: missH })

  const gap = models.length > 2 ? TAG : TAG + 6
  const modelsH = missH + gap * Math.max(0, models.length - 1)
  let my = models.length > 1 ? BOTTOM - modelsH : missY
  const modelY = new Map<string, number>()
  for (const m of models) {
    modelY.set(m.id, my)
    bars.push({ key: `m:${m.id}`, kind: 'model', id: m.id, x: xm, y: my, h: missH * m.share })
    my += missH * m.share + gap
  }

  const failed = models.reduce((a, m) => a + (total - hits) * m.share * m.errorRate, 0)
  const errY = 212 - (failed * k) / 2
  bars.push({ key: 'answered', kind: 'answered', x: xe, y: TOP, h: (total - failed) * k })
  bars.push({ key: 'errors', kind: 'errors', x: xe, y: errY, h: failed * k })

  const bands: FlowBand[] = []
  const add = (b: Omit<FlowBand, 'key' | 'h'>) => {
    if (b.rate > 0) bands.push({ ...b, key: `${b.stage}:${b.source}:${b.model ?? ''}`, h: b.rate * k })
  }
  let hitAt = TOP
  let missAt = missY
  for (const s of sources) {
    const y = srcY.get(s.id)!
    const hit = s.rate * s.hitRate
    const miss = s.rate - hit
    add({ stage: 'hit', source: s.id, rate: hit, x0: xs, x1: xc, y0: y + (hit * k) / 2, y1: hitAt + (hit * k) / 2 })
    add({ stage: 'cached', source: s.id, rate: hit, x0: xc, x1: xe, y0: hitAt + (hit * k) / 2, y1: hitAt + (hit * k) / 2 })
    add({ stage: 'miss', source: s.id, rate: miss, x0: xs, x1: xc, y0: y + (hit + miss / 2) * k, y1: missAt + (miss * k) / 2 })
    hitAt += hit * k
    missAt += miss * k
  }
  let from = missY
  let done = hitAt
  let lost = errY
  for (const m of models) {
    let into = modelY.get(m.id)!
    let out = into
    let bad = into + missH * m.share * (1 - m.errorRate)
    for (const s of sources) {
      const call = s.rate * (1 - s.hitRate) * m.share
      const fail = call * m.errorRate
      const ok = call - fail
      add({ stage: 'call', source: s.id, model: m.id, rate: call, x0: xc, x1: xm, y0: from + (call * k) / 2, y1: into + (call * k) / 2 })
      add({ stage: 'answer', source: s.id, model: m.id, rate: ok, x0: xm, x1: xe, y0: out + (ok * k) / 2, y1: done + (ok * k) / 2 })
      add({ stage: 'error', source: s.id, model: m.id, rate: fail, x0: xm, x1: xe, y0: bad + (fail * k) / 2, y1: lost + (fail * k) / 2 })
      from += call * k
      into += call * k
      out += ok * k
      done += ok * k
      bad += fail * k
      lost += fail * k
    }
  }
  return { bars, bands, total, hits, misses: total - hits, failed }
}

/** Totals of one source, or of all of them */
export function totalsOf(sources: CacheSource[], models: Required<CacheModel>[], only?: string | null) {
  const list = only ? sources.filter(s => s.id === only) : sources
  const rate = list.reduce((a, s) => a + s.rate, 0)
  const hits = list.reduce((a, s) => a + s.rate * s.hitRate, 0)
  const misses = models.length ? rate - hits : 0
  const failed = misses * models.reduce((a, m) => a + m.share * m.errorRate, 0)
  return { rate, hits, misses, failed }
}
