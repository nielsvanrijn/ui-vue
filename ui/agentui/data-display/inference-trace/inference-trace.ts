export type TraceKind = 'load' | 'tokenize' | 'prefill' | 'cache' | 'decode' | 'stream' | 'other'

export interface TraceStep {
  id: string
  label: string
  /** Ms from the request */
  start: number
  /** Ms from the request – leave out while the step runs */
  end?: number
  detail?: string
  kind?: TraceKind
}

export interface TraceModel {
  name: string
  /** Quantization, machine */
  detail?: string
  /** Iconify name of the maker's logo */
  icon?: string
  /** CSS color for the logo */
  iconColor?: string
}

export const KIND_ICON: Record<TraceKind, string> = {
  load: 'i-lucide-cpu',
  tokenize: 'i-lucide-text-cursor',
  prefill: 'i-lucide-arrow-right-to-line',
  cache: 'i-lucide-database',
  decode: 'i-lucide-text',
  stream: 'i-lucide-audio-waveform',
  other: 'i-lucide-circle-dot',
}

/** 820 ms, 4.76 s, 2.5 min */
export function duration(ms: number) {
  const v = Math.max(0, ms)
  if (v < 1000) return `${Math.round(v)} ms`
  if (v < 60_000) return `${(v / 1000).toFixed(2)} s`
  return `${(Math.round(v / 6000) / 10).toString()} min`
}

/** An axis step of 1, 2 or 5 times a power of ten (or whole minutes) giving about three ticks */
export function axisStep(span: number) {
  const raw = span / 3
  const units = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 900_000, 1_800_000, 3_600_000]
  return units.find(u => u >= raw) ?? units[units.length - 1]!
}

export function tick(ms: number) {
  if (ms === 0) return '0'
  if (ms < 1000) return `${ms} ms`
  if (ms < 60_000) return `${ms / 1000} s`
  return `${ms / 60_000} min`
}
