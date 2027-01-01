export interface SlopeItem {
  /** Stable identity: an item keeps its line across datasets */
  key: string
  label: string
  start: number
  end: number
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Moves labels apart just enough to stop overlaps: labels that touch form a group around the places they want */
export function spread(wanted: number[], gap: number, low: number, high: number): number[] {
  const place = (members: { y: number, i: number }[]) => {
    const middle = members.reduce((sum, m, k) => sum + m.y - k * gap, 0) / members.length
    return { members, top: clamp(middle, low, Math.max(low, high - (members.length - 1) * gap)) }
  }
  const groups: ReturnType<typeof place>[] = []
  for (const label of wanted.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y)) {
    let group = place([label])
    for (let prev = groups.at(-1); prev && prev.top + prev.members.length * gap > group.top; prev = groups.at(-1)) {
      groups.pop()
      group = place([...prev.members, ...group.members])
    }
    groups.push(group)
  }
  const out: number[] = []
  for (const { members, top } of groups) members.forEach((m, k) => (out[m.i] = top + k * gap))
  return out
}
