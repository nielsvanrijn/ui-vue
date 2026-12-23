// The ways items derive a 3×3 PixelMark pattern (nine cells, row by row) from an id.
// Each item keeps the one it was built with, so its marks stay the same.

/** FNV-1a hash of a string */
export function hashId(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function mirror(bits: number) {
  return [0, 1, 2].flatMap((r) => {
    const a = !!((bits >> (r * 2)) & 1)
    const b = !!((bits >> (r * 2 + 1)) & 1)
    return [a, b, a]
  })
}

/** Mirrored left to right; with fewer than three cells the diagonal fills in */
export function sparsePattern(id: string) {
  const cells = mirror(hashId(id))
  if (cells.filter(Boolean).length < 3) cells[4] = cells[0] = cells[8] = true
  return cells
}

/** Mirrored left to right, re-rolled until it has five or more cells (and fewer than nine unless `allowFull`) */
export function rolledPattern(seed: string, allowFull = false) {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  for (let k = 0; k < 64; k++) {
    const cells = mirror((h >> (k % 26)) & 63)
    const n = cells.filter(Boolean).length
    if (n >= 5 && (allowFull || n < 9)) return cells
    h = (h * 1103515245 + 12345) >>> 0
  }
  return [true, false, true, false, true, false, true, false, true]
}

/** Mirrored left to right, filled up to five cells in a fixed order */
export function filledPattern(id: string) {
  const cells = mirror(hashId(`${id}:mark`))
  for (const [a, b] of [[4, 4], [3, 5], [1, 1], [6, 8], [0, 2], [7, 7]] as const) {
    if (cells.filter(Boolean).length >= 5) break
    cells[a] = cells[b] = true
  }
  return cells
}

/** Mirrored left to right, from a window sliding over the hash until it has five or more cells */
export function slidingPattern(id: string) {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  for (let k = 0; k < 32; k++) {
    const cells = mirror((h >>> k) & 63)
    if (cells.filter(Boolean).length >= 5) return cells
  }
  return [true, false, true, false, true, false, true, false, true]
}

/** Not mirrored: two hash bits per cell; with fewer than four cells the diagonal fills in */
export function scatterPattern(id: string) {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  const cells = Array.from({ length: 9 }, (_, i) => ((h >>> (i * 2)) & 3) !== 0)
  if (cells.filter(Boolean).length < 4) [0, 4, 8].forEach(i => (cells[i] = true))
  return cells
}

/** Cells from a list of lit indices (0–8, row by row) */
export function indexPattern(indices: number[]) {
  return Array.from({ length: 9 }, (_, i) => indices.includes(i))
}
