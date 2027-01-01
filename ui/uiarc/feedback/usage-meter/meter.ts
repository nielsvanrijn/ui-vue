export interface UsageMeterSegment {
  /** Stable identity. Keep it while the value changes, so the segment moves instead of being replaced */
  id: string
  label: string
  value: number
}

export type UsageStatus = 'ok' | 'near' | 'over'

export type NumberPart = { key: string, digit: number } | { key: string, text: string }

const formats = new Map<number, Intl.NumberFormat>()

/** Splits a number into columns named by place, so from 9.8 to 10.4 the ones stay the ones and a new column joins */
export function partsFor(value: number, decimals: number): NumberPart[] {
  let format = formats.get(decimals)
  if (!format) {
    format = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    formats.set(decimals, format)
  }
  const parts = format.formatToParts(value)
  let place = parts.reduce((n, p) => n + (p.type === 'integer' ? p.value.length : 0), 0)
  let fraction = 0
  return parts.flatMap((p, i): NumberPart[] => {
    if (p.type === 'integer') return [...p.value].map(c => ({ key: `i${--place}`, digit: Number(c) }))
    if (p.type === 'fraction') return [...p.value].map(c => ({ key: `f${fraction++}`, digit: Number(c) }))
    return [{ key: p.type === 'group' ? `g${place}` : p.type === 'decimal' ? 'd' : `${p.type}${i}`, text: p.value }]
  })
}
