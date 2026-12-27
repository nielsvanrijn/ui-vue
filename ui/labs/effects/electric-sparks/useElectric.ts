import { computed, ref, toValue, type MaybeRefOrGetter, type Ref, type VNodeRef } from 'vue'
import { useFilamentSparks } from './engine-filaments'
import { useForkedSparks } from './engine-forked'
import { useReturnStrokeSparks } from './engine-return-stroke'
import { useSparks, type SparksBurst, type SparksOptions, type SparksOrigin } from './useSparks'

/** The engines, each with the room around the element it was designed for */
const ENGINES = {
  'arcs': { use: useSparks, spread: 56 },
  'forked': { use: useForkedSparks, spread: 56 },
  'filaments': { use: useFilamentSparks, spread: 56 },
  'return-stroke': { use: useReturnStrokeSparks, spread: 64 },
}

export type SparksEngine = keyof typeof ENGINES
export const SPARKS_ENGINES = Object.keys(ENGINES) as SparksEngine[]

export interface ElectricSettings {
  /** A fixed engine, or `random` (default) to pick another one on every `next()` */
  engine?: SparksEngine | 'random'
  /** Room in px around the element for each canvas; defaults to each engine's own */
  spread?: number
}

type HoldOptions = Pick<SparksBurst, 'color' | 'target'>

/**
 * All electric engines on stacked canvases over one element, with one engine current at a time.
 * Render a canvas per name in `SPARKS_ENGINES` with `:ref="canvasRef(name)"` and `:style="room(name)"`.
 */
export function useElectric(
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SparksOptions> = {},
  settings: MaybeRefOrGetter<ElectricSettings> = {},
) {
  const canvases = Object.fromEntries(SPARKS_ENGINES.map(name => [name, ref<HTMLCanvasElement | null>(null)])) as Record<SparksEngine, Ref<HTMLCanvasElement | null>>
  const engines = Object.fromEntries(SPARKS_ENGINES.map(name => [name, ENGINES[name].use(canvases[name], target, options)])) as Record<SparksEngine, ReturnType<typeof useSparks>>

  let picked: SparksEngine | undefined

  function current(): SparksEngine {
    const pinned = toValue(settings).engine
    if (pinned && pinned !== 'random') return pinned
    return picked ?? next()
  }

  /** Starts a new interaction: picks another engine at random (never the same twice in a row) and lets go of the last one's charge */
  function next(): SparksEngine {
    const before = picked
    const pool = SPARKS_ENGINES.filter(name => name !== before)
    picked = pool[Math.floor(Math.random() * pool.length)]!
    if (before) {
      engines[before].setCharge(0)
      engines[before].setProgress(0)
    }
    const pinned = toValue(settings).engine
    return pinned && pinned !== 'random' ? pinned : picked
  }

  const canvasRef = (name: SparksEngine): VNodeRef => (el) => {
    canvases[name].value = el instanceof HTMLCanvasElement ? el : null
  }

  function room(name: SparksEngine) {
    const s = toValue(settings).spread ?? ENGINES[name].spread
    return { inset: `-${s}px`, width: `calc(100% + ${s * 2}px)`, height: `calc(100% + ${s * 2}px)` }
  }

  return {
    trigger: (origin?: SparksOrigin, burst?: SparksBurst) => engines[current()].trigger(origin, burst),
    setCharge: (level: number, opts?: HoldOptions) => engines[current()].setCharge(level, opts),
    setProgress: (level: number, opts?: HoldOptions) => engines[current()].setProgress(level, opts),
    next,
    current,
    canvasRef,
    room,
    active: computed(() => SPARKS_ENGINES.some(name => engines[name].active.value)),
  }
}
