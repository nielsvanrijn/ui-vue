/** Counts values into equal bars between `min` and `max`. The last bar keeps `max` itself */
export function histogram(data: number[], min: number, max: number, bins: number) {
  const counts = Array.from({ length: bins }, () => 0)
  const width = (max - min) / bins || 1
  for (const v of data) {
    if (v >= min && v <= max) counts[Math.min(bins - 1, Math.floor((v - min) / width))]!++
  }
  return counts
}
